<?php

namespace App\Jobs;

use App\Ai\AiClient;
use App\Billing\Credits;
use App\Interview\RecordingStore;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

/**
 * The evaluation pipeline for one submitted interview (docs/spec/12 §8.4; decisions 2026-12-02):
 *
 *   1. transcribe   every graded answer from its recording (server-side; AI service writes transcripts)
 *   2. evaluate     each answer separately against the rubric, validate the structured output, then compute the final
 *                   score in code from the approved weights (AI service writes evaluation + per-answer feedback)
 *   3. publish      mark the session evaluated; low-confidence results are already flagged for staff review
 *
 * Every stage is idempotent, so a retry resumes where the last attempt stopped. After the last try the session is
 * marked failed and the credit is refunded automatically (12 §10.3: our failure, not the student's).
 */
class ProcessInterviewEvaluation implements ShouldBeUnique, ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $timeout = 900;

    public function __construct(public int $sessionId)
    {
        $this->tries = (int) config('interview.pipeline.tries');
    }

    public function uniqueId(): string
    {
        return "evaluate-session:{$this->sessionId}";
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return config('interview.pipeline.backoff_seconds');
    }

    public function handle(AiClient $ai, RecordingStore $store): void
    {
        $session = DB::table('interview_sessions')->find($this->sessionId);
        if (! $session || $session->deleted_at || $session->pipeline_state === 'completed') {
            return;
        }
        DB::table('interview_sessions')->where('id', $session->id)->update(['status' => 'evaluating', 'pipeline_state' => 'transcribing',
            'pipeline_attempts' => DB::raw('pipeline_attempts + 1'), 'pipeline_error' => null]);

        // 1. Transcribe graded answers that have a recording and no transcript yet.
        $pending = DB::table('interview_answers as a')->join('interview_session_questions as sq', 'sq.id', '=', 'a.session_question_id')
            ->leftJoin('interview_answer_transcripts as t', 't.answer_id', '=', 'a.id')
            ->where(['sq.session_id' => $session->id, 'a.is_submitted' => true, 'a.recording_status' => 'uploaded'])->whereNull('t.id')
            ->get(['a.id', 'a.public_id', 'a.recording_key', 'a.recording_mime', 'a.duration_ms']);
        if ($pending->isNotEmpty()) {
            $answers = $pending->map(fn ($a) => ['answer_id' => (int) $a->id, 'url' => $store->internalReadUrl($a->public_id, (string) $a->recording_key),
                'mime' => (string) $a->recording_mime, 'duration_ms' => (int) $a->duration_ms])->values()->all();
            $result = $ai->transcribe($session->id, $answers);
            $failed = collect($result['results'] ?? [])->where('status', 'failed');
            if ($failed->isNotEmpty()) {
                throw new RuntimeException('Transcription failed for '.$failed->count().' answer(s): '.Str::limit((string) ($failed->first()['error'] ?? ''), 120));
            }
        }

        // 2. Evaluate answer by answer, then score in code.
        DB::table('interview_sessions')->where('id', $session->id)->update(['pipeline_state' => 'evaluating']);
        $evaluation = $ai->evaluate($session->id);
        if (($evaluation['status'] ?? null) !== 'completed') {
            throw new RuntimeException('Evaluation did not complete: '.Str::limit((string) ($evaluation['error'] ?? 'unknown'), 200));
        }

        // 3. Publish.
        DB::table('interview_sessions')->where('id', $session->id)->update(['status' => 'evaluated', 'pipeline_state' => 'completed',
            'pipeline_finished_at' => now(), 'pipeline_error' => null]);
        Log::info('interview.evaluated', ['session' => $session->public_id, 'overall' => $evaluation['overall_score'] ?? null,
            'needs_review' => $evaluation['needs_review'] ?? false]);
    }

    /** Out of retries: our failure, so the student gets the credit back (exactly once). */
    public function failed(Throwable $e): void
    {
        DB::table('interview_sessions')->where('id', $this->sessionId)->update(['status' => 'failed', 'pipeline_state' => 'failed',
            'pipeline_finished_at' => now(), 'pipeline_error' => Str::limit($e->getMessage(), 290)]);
        app(Credits::class)->refundSession($this->sessionId, 'Automatic refund: the evaluation could not be completed.');
        Log::error('interview.evaluation_failed', ['session_id' => $this->sessionId, 'error' => $e->getMessage()]);
    }
}
