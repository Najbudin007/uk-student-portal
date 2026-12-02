<?php

namespace App\Http\Controllers\Partner;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Interview\RecordingStore;
use App\Interview\ReportBuilder;
use App\Partner\Visibility;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Dashboard, students, shared interviews and counsellor notes for the active consultancy (11 §8). Everything is
 * built through App\Partner\Visibility, so consent, assignment and role rules apply in one place.
 */
class PartnerStudentController extends Controller
{
    public function __construct(private Visibility $vis, private ReportBuilder $reports, private RecordingStore $store) {}

    public function dashboard(Request $request): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $cid = (int) $m->consultancy_id;
        $assigned = $m->role === 'consultancy_counsellor';
        $evaluated = fn () => $this->vis->sessions($m)->join('interview_evaluations as e', fn ($j) => $j->on('e.session_id', '=', 's.id')->where('e.is_current', true));
        // Latest evaluation per student, for averages and readiness.
        $latest = $evaluated()->selectRaw('DISTINCT ON (s.user_id) s.user_id, e.overall_score, e.readiness')->orderBy('s.user_id')->orderByDesc('e.completed_at');
        $latestRows = DB::query()->fromSub($latest, 'x')->get();
        $studentsEvaluated = $latestRows->count();
        // Red-flag hotspots: share of evaluated students with at least one flag of each type.
        $flags = $evaluated()->crossJoin(DB::raw("LATERAL jsonb_array_elements(COALESCE(e.red_flags, '[]'::jsonb)) AS f(flag)"))
            ->selectRaw("f.flag->>'type' AS type, count(DISTINCT s.user_id) AS students")->groupByRaw("f.flag->>'type'")->orderByDesc('students')->limit(5)->get();

        return response()->json(['data' => [
            'scope' => $assigned ? 'assigned' : 'all',
            'students' => [
                'active' => $this->vis->links($m)->count(),
                'joined_30d' => $this->vis->links($m)->where('l.started_at', '>=', now()->subDays(30))->count(),
                'left_30d' => $assigned ? null : DB::table('student_consultancy_links')->where(['consultancy_id' => $cid, 'status' => 'ended'])->where('ended_at', '>=', now()->subDays(30))->count(),
                'evaluated' => $studentsEvaluated,
            ],
            'interviews' => ['taken' => $this->vis->sessions($m)->count(), 'evaluated' => $evaluated()->count(),
                'last_30d' => $this->vis->sessions($m)->where('s.first_question_shown_at', '>=', now()->subDays(30))->count()],
            'average_score' => $studentsEvaluated ? (int) round($latestRows->avg('overall_score')) : null,
            'readiness' => ['ready' => $latestRows->where('readiness', 'ready')->count(), 'borderline' => $latestRows->where('readiness', 'borderline')->count(),
                'not_ready' => $latestRows->where('readiness', 'not_ready')->count()],
            'red_flag_hotspots' => $flags->map(fn ($f) => ['type' => $f->type, 'label' => $this->flagLabel((string) $f->type), 'students' => (int) $f->students,
                'share' => $studentsEvaluated ? round($f->students / $studentsEvaluated, 3) : 0])->values(),
            'recent' => $m->role === 'consultancy_viewer' ? [] : $evaluated()->join('users as u', 'u.id', '=', 's.user_id')->orderByDesc('e.completed_at')->limit(8)
                ->get(['u.public_id as student_id', 'u.first_name', 'u.last_name', 's.public_id as session_id', 'e.overall_score', 'e.readiness', 'e.completed_at']),
        ]]);
    }

    public function index(Request $request): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $this->vis->denyViewer($m);
        $d = $request->validate(['q' => ['nullable', 'string', 'max:100'], 'readiness' => ['nullable', 'in:ready,borderline,not_ready,none'],
            'assigned' => ['nullable', 'string', 'max:26'], 'university' => ['nullable', 'string', 'max:200']]);
        $latest = fn (string $col, string $as) => DB::raw("(SELECT {$col} FROM interview_sessions s JOIN interview_evaluations e ON e.session_id = s.id AND e.is_current
            WHERE s.user_id = l.student_id AND s.deleted_at IS NULL AND (l.share_history OR s.created_at >= l.started_at) ORDER BY e.completed_at DESC LIMIT 1) AS {$as}");
        $q = $this->vis->links($m)->join('users as u', 'u.id', '=', 'l.student_id')->whereNull('u.deleted_at')
            ->leftJoin('consultancy_members as cm', 'cm.id', '=', 'l.assigned_member_id')->leftJoin('users as cu', 'cu.id', '=', 'cm.user_id')
            ->select(['u.public_id as id', 'u.first_name', 'u.last_name', 'l.started_at as joined_at', 'l.share_history', 'l.share_recordings',
                'cm.public_id as assigned_member_id', DB::raw("NULLIF(concat_ws(' ', cu.first_name, cu.last_name), '') AS assigned_to")])
            ->selectSub(fn ($s) => $s->from('interview_sessions as s')->whereColumn('s.user_id', 'l.student_id')->whereNull('s.deleted_at')->whereNotNull('s.first_question_shown_at')
                ->where(fn ($w) => $w->where('l.share_history', true)->orWhereColumn('s.created_at', '>=', 'l.started_at'))->selectRaw('count(*)'), 'interviews')
            ->addSelect([$latest('e.overall_score', 'latest_score'), $latest('e.readiness::text', 'readiness'),
                $latest("s.context_snapshot->'profile'->>'university_name'", 'university'), $latest('e.completed_at', 'last_interview_at')]);
        $outer = DB::query()->fromSub($q, 'x')
            ->when(trim((string) ($d['q'] ?? '')), fn ($w, $s) => $w->whereRaw("concat_ws(' ', first_name, last_name) ILIKE ?", ['%'.addcslashes($s, '%_\\').'%']))
            ->when($d['readiness'] ?? null, fn ($w, $r) => $r === 'none' ? $w->whereNull('readiness') : $w->where('readiness', $r))
            ->when($d['university'] ?? null, fn ($w, $u) => $w->where('university', $u))
            ->when($d['assigned'] ?? null, fn ($w, $a) => $a === 'none' ? $w->whereNull('assigned_member_id') : $w->where('assigned_member_id', $a))
            ->orderByRaw('last_interview_at DESC NULLS LAST')->orderByDesc('joined_at')->limit(500)->get();

        return response()->json(['data' => $outer, 'universities' => $outer->pluck('university')->filter()->unique()->sort()->values()]);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $link = $this->vis->link($m, $id);
        $sessions = DB::table('interview_sessions as s')->join('interview_types as t', 't.id', '=', 's.interview_type_id')
            ->leftJoin('interview_evaluations as e', fn ($j) => $j->on('e.session_id', '=', 's.id')->where('e.is_current', true))
            ->where('s.user_id', $link->student_id)->whereNull('s.deleted_at')->whereNotNull('s.first_question_shown_at')
            ->when(! $link->share_history, fn ($q) => $q->where('s.created_at', '>=', $link->started_at))
            ->orderByDesc('s.first_question_shown_at')
            ->get(['s.public_id as id', 's.status', 's.pipeline_state', 't.code as interview_type', 't.name as interview_type_name', 's.first_question_shown_at as started_at',
                DB::raw("s.template_snapshot->>'name' AS template"), DB::raw("s.template_snapshot->>'university' AS university"),
                'e.overall_score', 'e.readiness', 'e.completed_at as evaluated_at']);
        Audit::log('partner.student_viewed', $request->user()->id, 'partner', 'user', (int) $link->student_id, null, null, ['consultancy_id' => (int) $m->consultancy_id]);

        return response()->json(['data' => [
            'id' => $link->student_public_id, 'first_name' => $link->first_name, 'last_name' => $link->last_name,
            'joined_at' => $link->started_at, 'share_history' => (bool) $link->share_history, 'share_recordings' => (bool) $link->share_recordings,
            'assigned_member_id' => $link->assigned_member_id ? DB::table('consultancy_members')->where('id', $link->assigned_member_id)->value('public_id') : null,
            'interviews' => $sessions,
            'notes' => $this->notes((int) $m->consultancy_id, (int) $link->student_id),
            'can' => ['assign' => $m->role === 'consultancy_owner', 'note' => in_array($m->role, ['consultancy_owner', 'consultancy_counsellor'], true)],
        ]]);
    }

    /** The student's report as the student sees it, minus anything not shared (recordings unless opted in). */
    public function interview(Request $request, string $id, string $session): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $link = $this->vis->link($m, $id);
        $s = $this->vis->session($m, $link, $session);
        $report = $this->reports->build($s, false);
        foreach ($report['questions'] as &$q) {
            if ($q['answer']) {
                $q['answer']['recording_available'] = (bool) $link->share_recordings && $q['answer']['recording_status'] === 'uploaded';
                unset($q['answer']['recording_expires_at']);
            }
        }
        unset($q);
        Audit::log('partner.report_viewed', $request->user()->id, 'partner', 'interview_session', (int) $s->id, null, null, ['consultancy_id' => (int) $m->consultancy_id]);

        return response()->json(['data' => $report + ['student' => ['id' => $link->student_public_id, 'first_name' => $link->first_name, 'last_name' => $link->last_name],
            'notes' => $this->notes((int) $m->consultancy_id, (int) $link->student_id, (int) $s->id)]]);
    }

    /** Signed playback URL (≤ 5 minutes), only when the student opted in to sharing recordings (D-2, rule 16). */
    public function recording(Request $request, string $id, string $session, string $answer): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $link = $this->vis->link($m, $id);
        $s = $this->vis->session($m, $link, $session);
        if (! $link->share_recordings) {
            throw new ApiException(403, 'not_shared', 'This student hasn\'t chosen to share recordings with your consultancy.');
        }
        $a = DB::table('interview_answers as a')->join('interview_session_questions as q', 'q.id', '=', 'a.session_question_id')
            ->where(['q.session_id' => $s->id, 'a.public_id' => $answer, 'a.is_submitted' => true])->first(['a.public_id', 'a.recording_key', 'a.recording_status', 'a.recording_mime', 'a.id'])
            ?? throw new ApiException(404, 'not_found', 'Not found.');
        if ($a->recording_status !== 'uploaded' || ! $a->recording_key) {
            throw new ApiException(410, 'recording_unavailable', 'This recording is no longer available.');
        }
        Audit::log('partner.recording_viewed', $request->user()->id, 'partner', 'interview_answer', (int) $a->id, null, null, ['consultancy_id' => (int) $m->consultancy_id]);

        return response()->json(['data' => $this->store->readUrl($a->public_id, $a->recording_key) + ['mime' => $a->recording_mime]]);
    }

    /** Owner assigns a student to a counsellor (or clears it). */
    public function assign(Request $request, string $id): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $d = $request->validate(['member_id' => ['present', 'nullable', 'string', 'size:26']]);
        $link = $this->vis->link($m, $id);
        $target = null;
        if ($d['member_id']) {
            $target = DB::table('consultancy_members')->where(['consultancy_id' => $m->consultancy_id, 'public_id' => $d['member_id'], 'status' => 'active'])
                ->whereIn('role', ['consultancy_counsellor', 'consultancy_owner'])->first() ?? throw new ApiException(422, 'validation_failed', 'Choose a counsellor on your team.');
        }
        DB::table('student_consultancy_links')->where('id', $link->id)->update(['assigned_member_id' => $target?->id]);
        Audit::log('partner.student_assigned', $request->user()->id, 'partner', 'user', (int) $link->student_id, null,
            ['member_id' => $link->assigned_member_id], ['member_id' => $target?->id]);

        return $this->show($request, $id);
    }

    public function addNote(Request $request, string $id): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $d = $request->validate(['body' => ['required', 'string', 'min:1', 'max:4000'], 'session_id' => ['nullable', 'string', 'size:26']]);
        $link = $this->vis->link($m, $id);
        $sid = ! empty($d['session_id']) ? (int) $this->vis->session($m, $link, $d['session_id'])->id : null;
        DB::table('counsellor_notes')->insert(['public_id' => (string) Str::ulid(), 'consultancy_id' => $m->consultancy_id, 'student_id' => $link->student_id,
            'session_id' => $sid, 'author_id' => $request->user()->id, 'body' => trim($d['body']), 'created_by' => $request->user()->id, 'updated_by' => $request->user()->id]);

        return response()->json(['data' => $this->notes((int) $m->consultancy_id, (int) $link->student_id, $sid)], 201);
    }

    /** Authors delete their own notes; owners can delete any note in their consultancy. */
    public function deleteNote(Request $request, string $note): Response
    {
        $m = $request->attributes->get('partner');
        $n = DB::table('counsellor_notes')->where(['consultancy_id' => $m->consultancy_id, 'public_id' => $note])->whereNull('deleted_at')->first()
            ?? throw new ApiException(404, 'not_found', 'Not found.');
        // A counsellor who lost the student (reassigned, or the student left) can't touch the note either.
        $this->vis->link($m, (string) DB::table('users')->where('id', $n->student_id)->value('public_id'));
        if ((int) $n->author_id !== (int) $request->user()->id && $m->role !== 'consultancy_owner') {
            throw new ApiException(403, 'forbidden', 'Only the author or an owner can delete this note.');
        }
        DB::table('counsellor_notes')->where('id', $n->id)->update(['deleted_at' => now(), 'updated_by' => $request->user()->id]);

        return response()->noContent();
    }

    private function notes(int $cid, int $studentId, ?int $sessionId = null): array
    {
        return DB::table('counsellor_notes as n')->join('users as a', 'a.id', '=', 'n.author_id')->leftJoin('interview_sessions as s', 's.id', '=', 'n.session_id')
            ->where(['n.consultancy_id' => $cid, 'n.student_id' => $studentId])->whereNull('n.deleted_at')
            ->when($sessionId, fn ($q, $sid) => $q->where('n.session_id', $sid))
            ->orderByDesc('n.created_at')->limit(200)
            ->get(['n.public_id as id', 'n.body', 'n.created_at', 's.public_id as session_id', 'a.public_id as author_id',
                DB::raw("concat_ws(' ', a.first_name, a.last_name) AS author")])->all();
    }

    /** Plain names for the evaluator's red-flag types (services/ai app/evaluation/schema.py RedFlagType). */
    private const FLAG_LABELS = [
        'tuition_mismatch' => 'Tuition fee stated wrongly', 'funding_inconsistency' => 'Funding story inconsistent',
        'sponsor_inconsistency' => 'Sponsor details inconsistent', 'settlement_intent' => 'Sounds like intending to settle',
        'work_intent' => 'Work sounds like the main goal', 'agent_choice' => 'Choice of university left to the agent',
        'course_knowledge_gap' => 'Doesn\'t know the course', 'university_knowledge_gap' => 'Doesn\'t know the university',
        'visa_rule_error' => 'Visa rules stated wrongly', 'contradicts_earlier_answer' => 'Contradicts an earlier answer',
        'study_gap_unexplained' => 'Study gap not explained', 'other' => 'Other concern',
    ];

    private function flagLabel(string $type): string
    {
        return self::FLAG_LABELS[$type] ?? Str::headline($type);
    }
}
