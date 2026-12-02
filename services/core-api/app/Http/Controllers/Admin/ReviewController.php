<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Interview\RecordingStore;
use App\Interview\ReportBuilder;
use App\Interview\SessionService;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Evaluation review queue (docs/spec/12 §8.4, §11): low-confidence and guardrail-retried evaluations, sessions the
 * student flagged, transcripts the student said are wrong, and evaluations that failed. Staff correct scores with a
 * mandatory reason; the AI's original stays untouched and the student sees "Reviewed by our team".
 *
 * Recordings are visible to staff ONLY for sessions the student flagged for review (that request is their consent).
 */
class ReviewController extends Controller
{
    public function __construct(private ReportBuilder $reports, private RecordingStore $store, private SessionService $sessions) {}

    public function index(Request $request): JsonResponse
    {
        $open = $request->query('status', 'open') === 'open';
        $q = DB::table('interview_sessions as s')
            ->join('users as u', 'u.id', '=', 's.user_id')->join('interview_types as it', 'it.id', '=', 's.interview_type_id')
            ->leftJoin('interview_evaluations as e', fn ($j) => $j->on('e.session_id', '=', 's.id')->where('e.is_current', true))
            ->whereNull('s.deleted_at')
            ->selectRaw('s.id, s.public_id, s.status, s.pipeline_state, s.pipeline_error, s.flagged_for_review_at, s.flag_reason, s.ended_at,
                u.first_name, it.name as interview_type, e.overall_score, e.readiness, e.needs_review, e.review_reasons, e.model, e.prompt_version,
                (SELECT count(*) FROM interview_answers a JOIN interview_session_questions sq ON sq.id = a.session_question_id
                  WHERE sq.session_id = s.id AND a.transcript_flagged_at IS NOT NULL) AS transcripts_flagged,
                (SELECT max(r.created_at) FROM evaluation_reviews r WHERE r.evaluation_id = e.id AND r.resolves_review) AS resolved_at')
            ->where(fn ($w) => $w->where('e.needs_review', true)->orWhereNotNull('s.flagged_for_review_at')->orWhere('s.pipeline_state', 'failed')
                ->orWhereExists(fn ($x) => $x->from('interview_answers as a')->join('interview_session_questions as sq', 'sq.id', '=', 'a.session_question_id')
                    ->whereColumn('sq.session_id', 's.id')->whereNotNull('a.transcript_flagged_at')))
            ->orderByRaw('s.flagged_for_review_at DESC NULLS LAST')->orderByDesc('s.ended_at')->limit(200);
        $rows = collect($q->get())->filter(fn ($r) => ! $open || ! $r->resolved_at || ($r->flagged_for_review_at && $r->flagged_for_review_at > $r->resolved_at) || $r->pipeline_state === 'failed');

        return response()->json(['data' => $rows->map(fn ($r) => [
            'session_id' => $r->public_id, 'student_first_name' => $r->first_name, 'interview_type' => $r->interview_type, 'status' => $r->status,
            'pipeline_state' => $r->pipeline_state, 'pipeline_error' => $r->pipeline_error, 'overall_score' => $r->overall_score, 'readiness' => $r->readiness,
            'needs_review' => (bool) $r->needs_review, 'review_reasons' => $r->review_reasons ? str_getcsv(trim($r->review_reasons, '{}')) : [],
            'flagged_for_review_at' => $r->flagged_for_review_at, 'flag_reason' => $r->flag_reason, 'transcripts_flagged' => (int) $r->transcripts_flagged,
            'ended_at' => $r->ended_at, 'resolved_at' => $r->resolved_at, 'model' => $r->model, 'prompt_version' => $r->prompt_version,
        ])->values()]);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $s = $this->session($id);
        $report = $this->reports->build($s, forStaff: true);
        $report['student'] = DB::table('users')->where('id', $s->user_id)->first(['public_id', 'first_name', 'last_name']);
        $report['flag_reason'] = $s->flag_reason;
        $report['recordings_visible'] = (bool) $s->flagged_for_review_at && $request->user()->hasPermissionTo('recordings.view_flagged', 'admin');
        Audit::log('evaluation.viewed', $request->user()->id, 'staff', 'interview_session', $s->id);

        return response()->json(['data' => $report]);
    }

    public function recording(Request $request, string $id, string $answer): JsonResponse
    {
        $s = $this->session($id);
        if (! $s->flagged_for_review_at || ! $request->user()->hasPermissionTo('recordings.view_flagged', 'admin')) {
            throw new ApiException(403, 'forbidden', 'Recordings are only visible for sessions the student asked us to review.');
        }
        $a = DB::table('interview_answers as a')->join('interview_session_questions as sq', 'sq.id', '=', 'a.session_question_id')
            ->where('sq.session_id', $s->id)->where('a.public_id', $answer)->where('a.recording_status', 'uploaded')->select('a.*')->first()
            ?? throw new ApiException(404, 'not_found', 'This recording is no longer available.');
        Audit::log('recording.viewed', $request->user()->id, 'staff', 'interview_answer', $a->id, 'Student-flagged session review');

        return response()->json(['data' => $this->store->readUrl($a->public_id, (string) $a->recording_key) + ['mime' => $a->recording_mime]]);
    }

    /** Correct the AI: whole-interview score, per-criterion scores and/or per-answer scores, always with a reason. */
    public function review(Request $request, string $id): JsonResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:2000'],
            'comment' => ['nullable', 'string', 'max:2000'],
            'overall_score_override' => ['nullable', 'integer', 'min:0', 'max:100'],
            'criteria_overrides' => ['nullable', 'array'],
            'criteria_overrides.*' => ['integer', 'min:0', 'max:100'],
            'answer_overrides' => ['nullable', 'array', 'max:40'],
            'answer_overrides.*.session_question_id' => ['required', 'integer'],
            'answer_overrides.*.score' => ['required', 'integer', 'min:0', 'max:100'],
            'answer_overrides.*.comment' => ['nullable', 'string', 'max:1000'],
            'visible_to_student' => ['sometimes', 'boolean'],
            'resolves_review' => ['sometimes', 'boolean'],
        ]);
        $s = $this->session($id);
        $eval = DB::table('interview_evaluations')->where(['session_id' => $s->id, 'is_current' => true])->first()
            ?? throw new ApiException(409, 'no_evaluation', 'There is no completed evaluation to review.');
        $keys = collect(json_decode($eval->criteria_scores, true) ?: [])->pluck('key')->all();
        foreach (array_keys($data['criteria_overrides'] ?? []) as $k) {
            if (! in_array($k, $keys, true)) {
                throw new ApiException(422, 'validation_failed', "Unknown criterion {$k}.");
            }
        }
        $sqIds = DB::table('interview_session_questions')->where('session_id', $s->id)->pluck('id')->map(fn ($v) => (int) $v)->all();
        foreach ($data['answer_overrides'] ?? [] as $o) {
            if (! in_array((int) $o['session_question_id'], $sqIds, true)) {
                throw new ApiException(422, 'validation_failed', 'That answer is not part of this interview.');
            }
        }
        DB::table('evaluation_reviews')->insert([
            'evaluation_id' => $eval->id, 'reviewer_id' => $request->user()->id, 'reason' => trim($data['reason']), 'comment' => $data['comment'] ?? null,
            'overall_score_override' => $data['overall_score_override'] ?? null,
            'criteria_overrides' => isset($data['criteria_overrides']) ? json_encode($data['criteria_overrides']) : null,
            'answer_overrides' => isset($data['answer_overrides']) ? json_encode(array_values($data['answer_overrides'])) : null,
            'visible_to_student' => $data['visible_to_student'] ?? true, 'resolves_review' => $data['resolves_review'] ?? true,
        ]);
        Audit::log('evaluation.reviewed', $request->user()->id, 'staff', 'interview_evaluation', $eval->id, $data['reason'],
            ['overall_score' => $eval->overall_score], ['overall_score_override' => $data['overall_score_override'] ?? null]);

        return $this->show($request, $id);
    }

    public function retry(Request $request, string $id): JsonResponse
    {
        $s = $this->session($id);
        $this->sessions->retryEvaluation($s);
        Audit::log('evaluation.retried', $request->user()->id, 'staff', 'interview_session', $s->id);

        return response()->json(['data' => ['pipeline_state' => 'queued']]);
    }

    private function session(string $id): object
    {
        return DB::table('interview_sessions')->where('public_id', $id)->whereNull('deleted_at')->first()
            ?? throw new ApiException(404, 'not_found', 'Not found.');
    }
}
