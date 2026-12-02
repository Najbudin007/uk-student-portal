<?php

namespace App\Ai;

use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Internal calls to services/ai (docs/spec/13 §2). The AI service writes only its own tables (transcripts, evaluations,
 * feedback, usage logs); core-api never writes them and the AI service never writes core tables (rule 1).
 */
class AiClient
{
    private function http(int $timeout): PendingRequest
    {
        $token = (string) config('services.ai.token');
        if ($token === '') {
            throw new RuntimeException('AI_SERVICE_TOKEN is not configured.');
        }

        return Http::baseUrl(config('services.ai.url').'/v1')->withToken($token)->acceptJson()->asJson()
            ->timeout($timeout)->connectTimeout(5);
    }

    /**
     * Transcribe every listed answer that has no transcript yet. Idempotent: done answers are skipped.
     *
     * @param  list<array{answer_id: int, url: string, mime: string, duration_ms: int}>  $answers
     * @return array{results: list<array{answer_id: int, status: string, confidence?: float|null, low_confidence?: bool, error?: string}>}
     */
    public function transcribe(int $sessionId, array $answers): array
    {
        return $this->http((int) config('interview.pipeline.http_timeout_seconds'))
            ->post("sessions/{$sessionId}/transcribe", ['answers' => $answers])->throw()->json();
    }

    /**
     * Evaluate every graded answer of the session separately, validate, then compute the final score in code.
     * Resumes an unfinished evaluation; answers already evaluated are not re-sent to the model.
     *
     * @return array{evaluation_id: int, status: string, overall_score?: int, readiness?: string, needs_review?: bool, review_reasons?: list<string>, error?: string}
     */
    public function evaluate(int $sessionId): array
    {
        return $this->http((int) config('interview.pipeline.http_timeout_seconds'))->post("sessions/{$sessionId}/evaluate")->throw()->json();
    }

    /**
     * Live formats: transcribe this answer now and decide whether a follow-up is needed (12 §7.2).
     *
     * @param  array{answer_id: int, url: string, mime: string, duration_ms: int}  $answer
     * @return array{follow_up: ?string, reason?: string}
     */
    public function turn(int $sessionId, int $sessionQuestionId, array $answer): array
    {
        return $this->http(25)->post("sessions/{$sessionId}/turn", ['session_question_id' => $sessionQuestionId, 'answer' => $answer])->throw()->json();
    }

    /**
     * Stateless evaluation of one answer, for calibration and the golden set. Nothing is written by the AI service.
     *
     * @param  array<string, mixed>  $item
     * @return array<string, mixed>
     */
    public function evaluateItem(array $item): array
    {
        return $this->http(120)->post('evaluate/answer', $item)->throw()->json();
    }

    /** @return array<string, mixed> */
    public function status(): array
    {
        return $this->http(5)->get('status')->throw()->json();
    }
}
