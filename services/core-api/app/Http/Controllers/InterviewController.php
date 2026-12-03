<?php

namespace App\Http\Controllers;

use App\Billing\Credits;
use App\Exceptions\ApiException;
use App\Interview\RecordingStore;
use App\Interview\ReportBuilder;
use App\Interview\SessionService;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * A student's own interviews (docs/spec/12 §7–9). Another student's session is always 404 (rule 10).
 */
class InterviewController extends Controller
{
    public function __construct(private SessionService $sessions, private RecordingStore $store, private ReportBuilder $reports, private Credits $credits) {}

    /** Published interview formats the student can start, with what each costs. */
    public function templates(Request $request): JsonResponse
    {
        $balances = $this->credits->balances($request->user()->id);
        // Published patterns only (rule 18): the chosen university's own, then general ones. Without a university, general only.
        $uni = $request->query('university') ? DB::table('universities')->where('public_id', $request->query('university'))->value('id') : null;
        $rows = DB::table('interview_templates as t')->join('interview_types as it', 'it.id', '=', 't.interview_type_id')
            ->leftJoin('universities as u', 'u.id', '=', 't.university_id')
            ->where('t.status', 'published')->whereNull('t.deleted_at')->where('it.is_active', true)
            ->where(fn ($w) => $w->whereNull('t.university_id')->when($uni, fn ($w2) => $w2->orWhere('t.university_id', $uni)))
            ->orderByRaw('t.university_id IS NULL')->orderBy('t.purpose')->orderBy('it.display_order')->orderBy('t.name')
            ->get(['t.public_id', 't.key', 't.name', 't.format', 't.purpose', 't.question_count', 't.prep_seconds', 't.answer_seconds', 't.max_follow_ups',
                't.id_check', 't.expected_minutes', 't.interaction_style', 't.guidance_summary', 't.version', 'it.code as interview_type', 'it.name as interview_type_name',
                'it.run_by', 'it.description', 'u.name as university', 'u.public_id as university_id']);

        return response()->json(['data' => $rows->map(fn ($t) => (array) $t + [
            'credit_type' => Credits::typeFor($t->purpose),
            'can_start' => $balances[Credits::typeFor($t->purpose)] > 0,
        ])->values(), 'credits' => $balances, 'retention_days' => (int) config('interview.recording_retention_days'),
            'free_demo_used' => DB::table('credit_ledger')->where(['user_id' => $request->user()->id, 'credit_type' => 'demo', 'reason' => 'session_start'])->exists()]);
    }

    /** Universities with at least one published interview pattern (docs/spec/15). Students pick one before starting. */
    public function universities(): JsonResponse
    {
        $rows = DB::table('universities as u')->where('u.is_active', true)->whereNull('u.deleted_at')
            ->whereExists(fn ($q) => $q->from('interview_templates as t')->whereColumn('t.university_id', 'u.id')->where('t.status', 'published')->whereNull('t.deleted_at'))
            ->orderBy('u.name')->get(['u.public_id as id', 'u.name', 'u.short_name', 'u.city', 'u.former_names']);

        // former_names is a Postgres TEXT[] ("{a,\"b c\"}"); always return a JSON list.
        return response()->json(['data' => $rows->map(fn ($u) => ['former_names' => array_values(array_filter(str_getcsv(trim((string) $u->former_names, '{}'), ',', '"', '')))] + (array) $u)]);
    }

    /** "My university isn't listed": the request goes to staff, who verify and configure its pattern. */
    public function requestUniversity(Request $request): JsonResponse
    {
        $d = $request->validate(['university_name' => ['required', 'string', 'min:3', 'max:200'], 'interview_kind' => ['required', 'in:ai_recorded,live_human,not_sure'],
            'notes' => ['nullable', 'string', 'max:1000']]);
        $uid = $request->user()->id;
        if (DB::table('university_pattern_requests')->where(['user_id' => $uid, 'status' => 'open'])->whereRaw('lower(university_name) = lower(?)', [$d['university_name']])->exists()) {
            throw new ApiException(409, 'already_requested', 'You have already asked for this university. We will let you know when it is ready.');
        }
        $match = DB::table('universities')->whereRaw('lower(name) = lower(?)', [trim($d['university_name'])])->value('id');
        DB::table('university_pattern_requests')->insert(['public_id' => (string) Str::ulid(), 'user_id' => $uid, 'university_id' => $match,
            'university_name' => trim($d['university_name']), 'interview_kind' => $d['interview_kind'], 'notes' => $d['notes'] ?? null]);

        return $this->myRequests($request)->setStatusCode(201);
    }

    public function myRequests(Request $request): JsonResponse
    {
        return response()->json(['data' => DB::table('university_pattern_requests')->where('user_id', $request->user()->id)->orderByDesc('created_at')
            ->get(['public_id as id', 'university_name', 'interview_kind', 'status', 'response_note', 'created_at'])]);
    }

    /** History, newest first, cursor-paginated (12 §9). */
    public function index(Request $request): JsonResponse
    {
        $limit = min(50, max(1, (int) $request->query('limit', 20)));
        $q = DB::table('interview_sessions as s')->join('interview_types as it', 'it.id', '=', 's.interview_type_id')
            ->leftJoin('interview_evaluations as e', fn ($j) => $j->on('e.session_id', '=', 's.id')->where('e.is_current', true))
            ->where('s.user_id', $request->user()->id)->whereNull('s.deleted_at')->whereNotNull('s.first_question_shown_at')
            ->orderByDesc('s.id')->limit($limit + 1);
        if ($cursor = $request->query('cursor')) {
            $q->where('s.id', '<', (int) DB::table('interview_sessions')->where('public_id', $cursor)->value('id'));
        }
        $rows = $q->get(['s.id', 's.public_id', 's.status', 's.format', 's.mode', 's.pipeline_state', 's.template_snapshot', 's.context_snapshot', 's.first_question_shown_at',
            's.ended_at', 'it.code as interview_type', 'it.name as interview_type_name', 'e.id as evaluation_id', 'e.overall_score', 'e.readiness']);
        $reviews = DB::table('evaluation_reviews')->whereIn('evaluation_id', $rows->pluck('evaluation_id')->filter())->where('visible_to_student', true)
            ->whereNotNull('overall_score_override')->orderBy('created_at')->get()->keyBy('evaluation_id');
        $more = $rows->count() > $limit;
        $rows = $rows->take($limit);

        return response()->json(['data' => $rows->map(function ($r) use ($reviews) {
            $t = json_decode($r->template_snapshot, true);
            $p = json_decode($r->context_snapshot, true)['profile'] ?? [];
            $review = $r->evaluation_id ? ($reviews[$r->evaluation_id] ?? null) : null;
            $score = $review ? (int) $review->overall_score_override : ($r->overall_score !== null ? (int) $r->overall_score : null);

            return ['id' => $r->public_id, 'status' => $r->status, 'pipeline_state' => $r->pipeline_state, 'interview_type' => $r->interview_type,
                'interview_type_name' => $r->interview_type_name, 'template' => $t['name'] ?? null, 'purpose' => $t['purpose'] ?? 'full',
                'format' => $r->format, 'mode' => $r->mode, 'university' => $p['university_name'] ?? null, 'course' => $p['course_name'] ?? null,
                'started_at' => $r->first_question_shown_at, 'ended_at' => $r->ended_at,
                'overall_score' => $score, 'readiness' => $review ? ReportBuilder::band($score, []) : $r->readiness];
        })->values(), 'next_cursor' => $more ? $rows->last()->public_id : null]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'template' => ['required', 'string', 'max:100'],
            'application_profile_id' => ['required', 'string', 'size:26'],
            'mode' => ['required', 'in:real_conditions,practice'],
            'recording_consent' => ['required', 'accepted'],
        ]);
        $s = $this->sessions->create($request->user(), $data['template'], $data['application_profile_id'], $data['mode'], (bool) $data['recording_consent'], $request->ip());

        return response()->json(['data' => $this->state($s)], 201);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        return response()->json(['data' => $this->state($this->find($request, $id))]);
    }

    public function start(Request $request, string $id): JsonResponse
    {
        $s = $this->find($request, $id);
        $this->sessions->start($s);

        return response()->json(['data' => $this->state($this->find($request, $id))]);
    }

    public function showQuestion(Request $request, string $id, int $position): JsonResponse
    {
        $this->sessions->show($this->find($request, $id), $position);

        return response()->json(['data' => $this->state($this->find($request, $id))]);
    }

    public function beginAnswer(Request $request, string $id, int $position): JsonResponse
    {
        $data = $request->validate(['mime' => ['required', 'string', 'max:60']]);
        $mime = strtolower(trim(explode(';', $data['mime'])[0]));

        return response()->json(['data' => $this->sessions->beginAnswer($this->find($request, $id), $position, $mime)], 201);
    }

    public function stopAnswer(Request $request, string $id, string $answer): JsonResponse
    {
        $data = $request->validate(['duration_ms' => ['required', 'integer', 'min:0', 'max:3600000'], 'submit' => ['sometimes', 'boolean']]);

        return response()->json(['data' => $this->sessions->stopAnswer($this->find($request, $id), $answer, (int) $data['duration_ms'], (bool) ($data['submit'] ?? true))]);
    }

    public function completeAnswer(Request $request, string $id, string $answer): JsonResponse
    {
        $data = $request->validate([
            'duration_ms' => ['sometimes', 'integer', 'min:0', 'max:3600000'],
            'submit' => ['sometimes', 'boolean'],
            'without_recording' => ['sometimes', 'boolean'],
        ]);

        return response()->json(['data' => $this->sessions->completeAnswer($this->find($request, $id), $answer,
            isset($data['duration_ms']) ? (int) $data['duration_ms'] : null, (bool) ($data['submit'] ?? true), (bool) ($data['without_recording'] ?? false))]);
    }

    /** A fresh upload link for an attempt still waiting for its recording (e.g. after the student reloaded the page). */
    public function uploadUrl(Request $request, string $id, string $answer): JsonResponse
    {
        $s = $this->find($request, $id);
        $a = $this->answer($s, $answer);
        if ($a->recording_status !== 'pending_upload' || ! $a->recording_key || ! in_array($s->status, ['in_progress'], true)) {
            throw new ApiException(409, 'conflict', 'This answer is not waiting for a recording.');
        }

        return response()->json(['data' => ['upload' => $this->store->uploadTarget($a->public_id, $a->recording_key, (string) $a->recording_mime)]]);
    }

    public function submitAttempt(Request $request, string $id, string $answer): JsonResponse
    {
        $s = $this->find($request, $id);
        $this->sessions->submitAttempt($s, $answer);

        return response()->json(['data' => $this->state($s)]);
    }

    public function tabLeave(Request $request, string $id): Response
    {
        $this->sessions->tabLeave($this->find($request, $id));

        return response()->noContent();
    }

    public function finish(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['ended_early' => ['sometimes', 'boolean']]);
        $s = $this->sessions->finish($this->find($request, $id), (bool) ($data['ended_early'] ?? false));

        return response()->json(['data' => $this->state($s)]);
    }

    public function retryEvaluation(Request $request, string $id): JsonResponse
    {
        $this->sessions->retryEvaluation($this->find($request, $id));

        return response()->json(['data' => $this->state($this->find($request, $id))]);
    }

    public function report(Request $request, string $id): JsonResponse
    {
        $s = $this->find($request, $id);
        if (! $s->first_question_shown_at) {
            throw new ApiException(404, 'not_found', 'Not found.');
        }

        return response()->json(['data' => $this->reports->build($s)]);
    }

    /** Signed playback URL, ≤ 5 minutes, only after the ownership check (rule 16). */
    public function recording(Request $request, string $id, string $answer): JsonResponse
    {
        $a = $this->answer($this->find($request, $id), $answer);
        if ($a->recording_status !== 'uploaded' || ! $a->recording_key) {
            throw new ApiException(404, 'not_found', 'This recording is no longer available.');
        }

        return response()->json(['data' => $this->store->readUrl($a->public_id, $a->recording_key) + ['mime' => $a->recording_mime]]);
    }

    /** Delete one recording now (rule 16: object removed immediately, key cleared). Transcript and feedback stay. */
    public function deleteRecording(Request $request, string $id, string $answer): Response
    {
        $s = $this->find($request, $id);
        $this->purgeRecordings($s, $this->answer($s, $answer)->id);

        return response()->noContent();
    }

    public function deleteRecordings(Request $request, string $id): Response
    {
        $this->purgeRecordings($this->find($request, $id));

        return response()->noContent();
    }

    /** Delete the whole session: recordings at once, the session hidden; transcripts and feedback go with it. */
    public function destroy(Request $request, string $id): Response
    {
        $s = $this->find($request, $id);
        if (in_array($s->status, ['in_progress', 'scheduled'], true)) {
            throw new ApiException(409, 'conflict', 'End the interview before deleting it.');
        }
        $this->purgeRecordings($s);
        DB::table('interview_sessions')->where('id', $s->id)->update(['deleted_at' => now()]);
        Audit::log('interview.deleted', $request->user()->id, 'student', 'interview_session', $s->id);

        return response()->noContent();
    }

    /** "This feedback is wrong" / "please review": goes to the staff queue and lets staff see this session's recordings. */
    public function flag(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:5', 'max:'.config('interview.flag_reason_max')]]);
        $s = $this->find($request, $id);
        if (! $s->ended_at) {
            throw new ApiException(409, 'conflict', 'You can ask for a review once the interview has finished.');
        }
        DB::transaction(function () use ($s, $data, $request) {
            DB::table('interview_sessions')->where('id', $s->id)->update(['flagged_for_review_at' => now(), 'flag_reason' => trim($data['reason'])]);
            DB::table('consents')->insert(['user_id' => $request->user()->id, 'type' => 'session_review', 'version' => config('legal.session_review_version'),
                'granted' => true, 'subject_type' => 'interview_session', 'subject_id' => $s->id, 'ip' => $request->ip()]);
        });

        return response()->json(['data' => ['flagged_for_review_at' => now()->toIso8601String()]]);
    }

    public function flagTranscript(Request $request, string $id, string $answer): Response
    {
        $a = $this->answer($this->find($request, $id), $answer);
        DB::table('interview_answers')->where('id', $a->id)->update(['transcript_flagged_at' => now()]);

        return response()->noContent();
    }

    /** Dashboard summary (12 §9): latest and best per category, per-criterion trend, credits, next step. */
    public function progress(Request $request): JsonResponse
    {
        $uid = $request->user()->id;
        $evals = DB::table('interview_evaluations as e')->join('interview_sessions as s', 's.id', '=', 'e.session_id')
            ->join('interview_types as it', 'it.id', '=', 's.interview_type_id')
            ->where(['s.user_id' => $uid, 'e.is_current' => true])->whereNull('s.deleted_at')
            ->orderBy('e.completed_at')->get(['e.id', 's.public_id', 'it.code as type', 'e.overall_score', 'e.readiness', 'e.criteria_scores', 'e.completed_at', 's.template_snapshot']);
        $overrides = DB::table('evaluation_reviews')->whereIn('evaluation_id', $evals->pluck('id'))->where('visible_to_student', true)
            ->whereNotNull('overall_score_override')->orderBy('created_at')->get()->keyBy('evaluation_id');
        $points = $evals->map(fn ($e) => [
            'session_id' => $e->public_id, 'type' => $e->type, 'completed_at' => $e->completed_at,
            'purpose' => json_decode($e->template_snapshot, true)['purpose'] ?? 'full',
            'overall_score' => isset($overrides[$e->id]) ? (int) $overrides[$e->id]->overall_score_override : (int) $e->overall_score,
            'criteria' => collect(json_decode($e->criteria_scores, true) ?: [])->mapWithKeys(fn ($c) => [$c['key'] => (int) $c['score']])->all(),
        ])->values();
        $byType = $points->groupBy('type')->map(fn ($ps) => ['latest' => $ps->last()['overall_score'], 'best' => $ps->max('overall_score'), 'count' => $ps->count()]);
        $topicAvg = DB::table('interview_answer_feedback as f')->join('interview_evaluations as e', 'e.id', '=', 'f.evaluation_id')
            ->join('interview_sessions as s', 's.id', '=', 'e.session_id')->join('interview_session_questions as sq', 'sq.id', '=', 'f.session_question_id')
            ->join('interview_topics as t', 't.id', '=', 'sq.topic_id')
            ->where(['s.user_id' => $uid, 'e.is_current' => true])->whereNull('s.deleted_at')
            ->groupBy('t.code', 't.label')->selectRaw('t.code, t.label, round(avg(f.score))::int as average, count(*) as answers')
            ->orderBy('average')->get();
        $sessions = DB::table('interview_sessions')->where('user_id', $uid)->whereNull('deleted_at')->whereNotNull('first_question_shown_at');

        return response()->json(['data' => [
            'credits' => $this->credits->balances($uid),
            'free_demo_used' => DB::table('credit_ledger')->where(['user_id' => $uid, 'credit_type' => 'demo', 'reason' => 'session_start'])->exists(),
            'total_sessions' => (clone $sessions)->count(),
            'in_progress' => (clone $sessions)->whereIn('status', ['scheduled', 'in_progress'])->value('public_id'),
            'evaluating' => (clone $sessions)->whereIn('pipeline_state', ['queued', 'transcribing', 'evaluating'])->count(),
            'by_type' => $byType, 'points' => $points, 'topics' => $topicAvg,
        ]]);
    }

    /** The live state the interview room needs: questions, timers from the template, what has been answered. */
    private function state(object $s): array
    {
        $t = json_decode($s->template_snapshot, true);
        $p = json_decode($s->context_snapshot, true)['profile'] ?? [];

        return ['id' => $s->public_id, 'status' => $s->status, 'format' => $s->format, 'mode' => $s->mode, 'pipeline_state' => $s->pipeline_state,
            'template' => $t, 'university' => $p['university_name'] ?? null, 'course' => $p['course_name'] ?? null,
            'started_at' => $s->first_question_shown_at, 'ended_at' => $s->ended_at, 'tab_leave_count' => (int) $s->tab_leave_count,
            'questions' => $this->sessions->questionList($s), 'answered' => $this->sessions->answeredCount($s->id),
            'min_answers_for_report' => SessionService::MIN_ANSWERS_FOR_REPORT,
            'retention_days' => (int) config('interview.recording_retention_days')];
    }

    private function find(Request $request, string $id): object
    {
        return DB::table('interview_sessions')->where(['public_id' => $id, 'user_id' => $request->user()->id])->whereNull('deleted_at')->first()
            ?? throw new ApiException(404, 'not_found', 'Not found.');
    }

    private function answer(object $s, string $answerId): object
    {
        return DB::table('interview_answers as a')->join('interview_session_questions as sq', 'sq.id', '=', 'a.session_question_id')
            ->where('sq.session_id', $s->id)->where('a.public_id', $answerId)->select('a.*')->first()
            ?? throw new ApiException(404, 'not_found', 'Not found.');
    }

    private function purgeRecordings(object $s, ?int $answerId = null): void
    {
        $rows = DB::table('interview_answers as a')->join('interview_session_questions as sq', 'sq.id', '=', 'a.session_question_id')
            ->where('sq.session_id', $s->id)->whereNotNull('a.recording_key')->when($answerId, fn ($q) => $q->where('a.id', $answerId))
            ->get(['a.id', 'a.recording_key', 'a.recording_status']);
        foreach ($rows as $r) {
            $this->store->delete($r->recording_key);
            DB::table('interview_answers')->where('id', $r->id)->update(['recording_key' => null, 'recording_status' => 'deleted', 'recording_deleted_at' => now()]);
        }
    }
}
