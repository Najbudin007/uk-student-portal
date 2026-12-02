<?php

use App\Jobs\ProcessInterviewEvaluation;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;

const WEBM = "\x1A\x45\xDF\xA3\x9F\x42\x86\x81\x01\x42\xF7\x81\x01\x42\xF2\x81\x04fake-webm-body";

beforeEach(function () {
    Storage::fake('local');
    config(['interview.recordings_disk' => 'local']);
    approveContent();
    $this->student = makeStudent();
    $this->token = tokenFor($this->student);
    $this->profile = DB::table('application_profiles')->where('id', makeProfile($this->student))->value('public_id');
});

function api(string $method, string $uri, array $data = [], ?string $token = null)
{
    app('auth')->forgetGuards();   // don't let the guard remember the previous request's user

    return test()->withToken($token ?? test()->token)->json($method, "/api/v1/{$uri}", $data);
}

function createSession(string $template = 'demo-ukvi', string $mode = 'real_conditions')
{
    return api('POST', 'interviews', ['template' => $template, 'application_profile_id' => test()->profile, 'mode' => $mode, 'recording_consent' => true]);
}

/** Answer question $position: begin, upload through the signed URL, complete. Returns the complete response. */
function answer(string $sessionId, int $position, string $bytes = WEBM, int $ms = 40_000)
{
    api('POST', "interviews/{$sessionId}/questions/{$position}/show")->assertOk();
    $begin = api('POST', "interviews/{$sessionId}/questions/{$position}/answers", ['mime' => 'video/webm;codecs=vp8,opus'])->assertCreated()->json('data');
    test()->call('PUT', $begin['upload']['url'], [], [], [], ['CONTENT_TYPE' => 'video/webm'], $bytes)->assertNoContent();

    return api('POST', "interviews/{$sessionId}/answers/{$begin['answer_id']}/complete", ['duration_ms' => $ms]);
}

it('needs recording consent and a credit, then selects approved questions for that interview only', function () {
    api('POST', 'interviews', ['template' => 'demo-pre-cas', 'application_profile_id' => $this->profile, 'mode' => 'real_conditions', 'recording_consent' => false])
        ->assertStatus(422);
    createSession()->assertStatus(402)->assertJsonPath('error.code', 'payment_required');

    grantFreeDemo($this->student);
    $s = createSession()->assertCreated()->json('data');
    expect($s['questions'])->toHaveCount(4)->and($s['status'])->toBe('scheduled');

    $ids = DB::table('interview_session_questions as sq')->join('interview_sessions as s', 's.id', '=', 'sq.session_id')->where('s.public_id', $s['id'])->pluck('sq.question_id');
    $ukvi = DB::table('interview_types')->where('code', 'uk_ukvi')->value('id');
    foreach ($ids as $qid) {
        expect(DB::table('interview_questions')->where('id', $qid)->value('status'))->toBe('approved')
            ->and(DB::table('interview_question_types')->where(['question_id' => $qid, 'interview_type_id' => $ukvi])->exists())->toBeTrue();
    }
    expect(DB::table('consents')->where(['user_id' => $this->student, 'type' => 'recording'])->count())->toBe(1);
    // One interview at a time.
    createSession()->assertStatus(409)->assertJsonPath('error.code', 'session_active');
});

it('consumes the credit once, when the first question is shown', function () {
    grantFreeDemo($this->student);
    $s = createSession()->json('data');
    expect(balance($this->student, 'demo'))->toBe(1);
    api('POST', "interviews/{$s['id']}/start")->assertOk()->assertJsonPath('data.status', 'in_progress');
    api('POST', "interviews/{$s['id']}/start")->assertOk();
    expect(balance($this->student, 'demo'))->toBe(0)
        ->and(DB::table('credit_ledger')->where(['user_id' => $this->student, 'reason' => 'session_start'])->count())->toBe(1);
});

it('records, uploads and checks each answer, then queues the evaluation', function () {
    Queue::fake();
    grantFreeDemo($this->student);
    $s = createSession()->json('data');
    api('POST', "interviews/{$s['id']}/start");
    foreach ([1, 2, 3, 4] as $p) {
        answer($s['id'], $p)->assertOk()->assertJsonPath('data.timed_out', false);
    }
    $answers = DB::table('interview_answers')->where(['is_submitted' => true, 'recording_status' => 'uploaded'])->get();
    expect($answers)->toHaveCount(4);
    foreach ($answers as $a) {
        Storage::disk('local')->assertExists($a->recording_key);
        expect($a->recording_expires_at)->not->toBeNull()->and($a->recording_key)->not->toContain('://');
    }
    api('POST', "interviews/{$s['id']}/finish")->assertOk()->assertJsonPath('data.status', 'completed')->assertJsonPath('data.pipeline_state', 'queued');
    Queue::assertPushed(ProcessInterviewEvaluation::class, 1);
});

it('refuses to re-record in real-conditions mode and rejects uploads that are not video', function () {
    grantFreeDemo($this->student);
    $s = createSession()->json('data');
    api('POST', "interviews/{$s['id']}/start");
    answer($s['id'], 1)->assertOk();
    api('POST', "interviews/{$s['id']}/questions/1/answers", ['mime' => 'video/webm'])->assertStatus(409);

    answer($s['id'], 2, 'definitely not a video file')->assertStatus(422)->assertJsonPath('error.code', 'upload_invalid');
});

it('does not let a student skip ahead and cuts late answers at the limit', function () {
    grantFreeDemo($this->student);
    $s = createSession()->json('data');
    api('POST', "interviews/{$s['id']}/start");
    api('POST', "interviews/{$s['id']}/questions/3/show")->assertStatus(409)->assertJsonPath('error.code', 'out_of_order');

    api('POST', "interviews/{$s['id']}/questions/1/show");
    $begin = api('POST', "interviews/{$s['id']}/questions/1/answers", ['mime' => 'video/webm'])->json('data');
    $this->call('PUT', $begin['upload']['url'], [], [], [], ['CONTENT_TYPE' => 'video/webm'], WEBM);
    $this->travel(5)->minutes();   // the UKVI demo allows 180 s per answer
    api('POST', "interviews/{$s['id']}/answers/{$begin['answer_id']}/complete", ['duration_ms' => 300_000])->assertOk()->assertJsonPath('data.timed_out', true);
    expect((int) DB::table('interview_answers')->where('public_id', $begin['answer_id'])->value('duration_ms'))->toBe(180_000);
});

it('ends without a report (and without a refund) when fewer than 3 questions were answered', function () {
    Queue::fake();
    grantFreeDemo($this->student);
    $s = createSession()->json('data');
    api('POST', "interviews/{$s['id']}/start");
    answer($s['id'], 1);
    api('POST', "interviews/{$s['id']}/finish", ['ended_early' => true])->assertOk()->assertJsonPath('data.status', 'abandoned');
    Queue::assertNothingPushed();
    expect(DB::table('credit_ledger')->where(['user_id' => $this->student, 'reason' => 'session_refund'])->exists())->toBeFalse();
});

it('asks for payment after the free demo is used', function () {
    grantFreeDemo($this->student);
    $s = createSession()->json('data');
    api('POST', "interviews/{$s['id']}/start");
    api('POST', "interviews/{$s['id']}/finish", ['ended_early' => true]);
    createSession()->assertStatus(402)->assertJsonPath('error.details.credit_type', 'interview');
});

it("hides another student's interview and recordings, and expires playback links after 5 minutes", function () {
    grantFreeDemo($this->student);
    $s = createSession()->json('data');
    api('POST', "interviews/{$s['id']}/start");
    answer($s['id'], 1);
    $answerId = DB::table('interview_answers')->value('public_id');

    $other = makeStudent('+9779800000002');
    $otherToken = tokenFor($other);
    api('GET', "interviews/{$s['id']}", [], $otherToken)->assertNotFound();
    api('GET', "interviews/{$s['id']}/answers/{$answerId}/recording", [], $otherToken)->assertNotFound();

    $url = api('GET', "interviews/{$s['id']}/answers/{$answerId}/recording")->assertOk()->json('data.url');
    $this->get($url)->assertOk();
    $this->travel(6)->minutes();
    $this->get($url)->assertForbidden();
});

it('deletes a recording immediately and keeps the rest of the session', function () {
    grantFreeDemo($this->student);
    $s = createSession()->json('data');
    api('POST', "interviews/{$s['id']}/start");
    answer($s['id'], 1);
    $a = DB::table('interview_answers')->first();
    api('DELETE', "interviews/{$s['id']}/answers/{$a->public_id}/recording")->assertNoContent();
    Storage::disk('local')->assertMissing($a->recording_key);
    $after = DB::table('interview_answers')->find($a->id);
    expect($after->recording_status)->toBe('deleted')->and($after->recording_key)->toBeNull()->and($after->recording_deleted_at)->not->toBeNull();
});

it('lets practice mode re-record up to 3 times and grade the chosen attempt', function () {
    grantFreeDemo($this->student);
    $s = createSession('demo-ukvi', 'practice')->json('data');
    api('POST', "interviews/{$s['id']}/start");
    api('POST', "interviews/{$s['id']}/questions/1/show");
    $ids = [];
    foreach ([1, 2, 3] as $n) {
        $b = api('POST', "interviews/{$s['id']}/questions/1/answers", ['mime' => 'video/webm'])->assertCreated()->json('data');
        $this->call('PUT', $b['upload']['url'], [], [], [], ['CONTENT_TYPE' => 'video/webm'], WEBM);
        api('POST', "interviews/{$s['id']}/answers/{$b['answer_id']}/complete", ['duration_ms' => 10_000, 'submit' => false])->assertOk();
        $ids[] = $b['answer_id'];
    }
    api('POST', "interviews/{$s['id']}/questions/1/answers", ['mime' => 'video/webm'])->assertStatus(409)->assertJsonPath('error.code', 'rerecord_limit');
    api('POST', "interviews/{$s['id']}/answers/{$ids[1]}/submit")->assertOk();
    expect(DB::table('interview_answers')->where('is_submitted', true)->value('public_id'))->toBe($ids[1]);
});

it('lets the next question start while the last answer uploads, but not finish until uploads land', function () {
    Queue::fake();
    grantFreeDemo($this->student);
    $s = createSession()->json('data');
    api('POST', "interviews/{$s['id']}/start");
    foreach ([1, 2, 3] as $p) {
        answer($s['id'], $p);
    }
    api('POST', "interviews/{$s['id']}/questions/4/show")->assertOk();
    $b = api('POST', "interviews/{$s['id']}/questions/4/answers", ['mime' => 'video/webm'])->json('data');
    api('POST', "interviews/{$s['id']}/answers/{$b['answer_id']}/stop", ['duration_ms' => 20_000])->assertOk();
    // Timing is stamped by the server at stop, before the upload.
    expect(DB::table('interview_session_questions')->where('position', 4)->value('answer_ended_at'))->not->toBeNull();

    api('POST', "interviews/{$s['id']}/finish")->assertStatus(409)->assertJsonPath('error.code', 'uploads_pending');
    $this->call('PUT', $b['upload']['url'], [], [], [], ['CONTENT_TYPE' => 'video/webm'], WEBM)->assertNoContent();
    api('POST', "interviews/{$s['id']}/answers/{$b['answer_id']}/complete")->assertOk();
    api('POST', "interviews/{$s['id']}/finish")->assertOk()->assertJsonPath('data.pipeline_state', 'queued');
});
