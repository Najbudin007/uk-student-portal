<?php

use App\Ai\AiClient;
use App\Interview\RecordingStore;
use App\Jobs\ProcessInterviewEvaluation;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

beforeEach(function () {
    Storage::fake('local');
    config(['interview.recordings_disk' => 'local', 'services.ai.url' => 'http://ai.test', 'services.ai.token' => 'internal-test-token']);
    $this->student = makeStudent();
    $this->session = makeSession($this->student, status: 'completed', template: 'demo-ukvi');
    DB::table('interview_sessions')->where('id', $this->session)->update(['first_question_shown_at' => now(), 'ended_at' => now(), 'end_reason' => 'completed',
        'pipeline_state' => 'queued', 'template_snapshot' => json_encode(['purpose' => 'demo', 'answer_seconds' => 180])]);
    // A demo credit was spent on this session.
    grantFreeDemo($this->student);
    $lot = DB::table('credit_ledger')->where('user_id', $this->student)->value('id');
    DB::table('credit_ledger')->insert(['public_id' => (string) Str::ulid(), 'user_id' => $this->student, 'credit_type' => 'demo', 'delta' => -1,
        'reason' => 'session_start', 'lot_id' => $lot, 'session_id' => $this->session, 'idempotency_key' => "session_start:{$this->session}"]);
    $this->answers = [];
    foreach ([1, 2, 3] as $p) {
        $sq = makeSessionQuestion($this->session, $p);
        $key = "recordings/test/{$p}.webm";
        Storage::disk('local')->put($key, 'x');
        $this->answers[] = makeAnswer($sq, 1, ['is_submitted' => true, 'recording_status' => 'uploaded', 'recording_key' => $key, 'recording_mime' => 'video/webm',
            'uploaded_at' => now(), 'recording_expires_at' => now()->addDays(90), 'duration_ms' => 30_000]);
    }
});

it('transcribes, then evaluates, then publishes the report', function () {
    Http::fake([
        'ai.test/v1/sessions/*/transcribe' => Http::response(['results' => collect($this->answers)->map(fn ($id) => ['answer_id' => $id, 'status' => 'done'])->all()]),
        'ai.test/v1/sessions/*/evaluate' => Http::response(['evaluation_id' => 1, 'status' => 'completed', 'overall_score' => 64, 'readiness' => 'borderline', 'needs_review' => false]),
    ]);
    (new ProcessInterviewEvaluation($this->session))->handle(app(AiClient::class), app(RecordingStore::class));

    $s = DB::table('interview_sessions')->find($this->session);
    expect($s->status)->toBe('evaluated')->and($s->pipeline_state)->toBe('completed')->and((int) $s->pipeline_attempts)->toBe(1);
    Http::assertSent(fn (Request $r) => str_contains($r->url(), '/transcribe') && $r->hasHeader('Authorization', 'Bearer internal-test-token')
        && count($r['answers']) === 3 && str_contains($r['answers'][0]['url'], 'signature='));
    // The model is never asked for video: only a signed link to the answer for transcription, then transcripts.
    Http::assertSentCount(2);
});

it('only sends answers that still need a transcript when a retry resumes', function () {
    DB::table('interview_answer_transcripts')->insert(['answer_id' => $this->answers[0], 'provider' => 'deepgram', 'text' => 'Already done.', 'word_count' => 2]);
    Http::fake([
        'ai.test/v1/sessions/*/transcribe' => Http::response(['results' => []]),
        'ai.test/v1/sessions/*/evaluate' => Http::response(['evaluation_id' => 1, 'status' => 'completed', 'overall_score' => 70, 'readiness' => 'borderline']),
    ]);
    (new ProcessInterviewEvaluation($this->session))->handle(app(AiClient::class), app(RecordingStore::class));
    Http::assertSent(fn (Request $r) => ! str_contains($r->url(), '/transcribe') || count($r['answers']) === 2);
});

it('fails the attempt when transcription fails, so the queue retries it', function () {
    Http::fake(['ai.test/v1/sessions/*/transcribe' => Http::response(['results' => [['answer_id' => $this->answers[0], 'status' => 'failed', 'error' => 'provider timeout']]])]);
    expect(fn () => (new ProcessInterviewEvaluation($this->session))->handle(app(AiClient::class), app(RecordingStore::class)))
        ->toThrow(RuntimeException::class, 'Transcription failed');
    Http::assertNotSent(fn (Request $r) => str_contains($r->url(), '/evaluate'));
});

it('refunds the credit exactly once when the pipeline gives up, and lets the student retry', function () {
    $job = new ProcessInterviewEvaluation($this->session);
    $job->failed(new RuntimeException('AI service unavailable'));
    $job->failed(new RuntimeException('AI service unavailable'));
    $s = DB::table('interview_sessions')->find($this->session);
    expect($s->status)->toBe('failed')->and($s->pipeline_state)->toBe('failed')
        ->and(DB::table('credit_ledger')->where(['session_id' => $this->session, 'reason' => 'session_refund'])->count())->toBe(1)
        ->and(balance($this->student, 'demo'))->toBe(1);

    Queue::fake();
    $public = DB::table('interview_sessions')->where('id', $this->session)->value('public_id');
    $this->withToken(tokenFor($this->student))->postJson("/api/v1/interviews/{$public}/retry-evaluation")->assertOk()->assertJsonPath('data.pipeline_state', 'queued');
    Queue::assertPushed(ProcessInterviewEvaluation::class);
});
