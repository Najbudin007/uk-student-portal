<?php

use Illuminate\Support\Facades\DB;

it('allows one recording attempt per question in real-conditions mode', function () {
    $sq = makeSessionQuestion(makeSession(makeStudent(), 'real_conditions'));
    makeAnswer($sq, 1);
    expectDbRejects(fn () => makeAnswer($sq, 2), 'not allowed in real-conditions mode');
});

it('allows up to two re-records in practice mode', function () {
    $sq = makeSessionQuestion(makeSession(makeStudent(), 'practice'));
    makeAnswer($sq, 1);
    makeAnswer($sq, 2);
    makeAnswer($sq, 3);
    expectDbRejects(fn () => makeAnswer($sq, 4), 'interview_answers_attempt_no_check');
});

it('submits only one answer per question', function () {
    $sq = makeSessionQuestion(makeSession(makeStudent(), 'practice'));
    makeAnswer($sq, 1, ['is_submitted' => true]);
    expectDbRejects(fn () => makeAnswer($sq, 2, ['is_submitted' => true]), 'interview_answers_one_submitted');
});

it('stores an object key, never a URL, for recordings (rule 16)', function () {
    $sq = makeSessionQuestion(makeSession(makeStudent()));
    expectDbRejects(fn () => makeAnswer($sq, 1, ['recording_key' => 'https://bucket.example/rec.webm']), 'interview_answers_recording_key_check');
});

it('needs an object, upload time and expiry before a recording counts as uploaded', function () {
    $sq = makeSessionQuestion(makeSession(makeStudent()));
    expectDbRejects(fn () => makeAnswer($sq, 1, ['recording_status' => 'uploaded']), 'uploaded_has_object');
    $id = makeAnswer($sq, 1, ['recording_status' => 'uploaded', 'recording_key' => 'sessions/x/q1-a1.webm',
        'uploaded_at' => now(), 'recording_expires_at' => now()->addDays(90), 'recording_bytes' => 1000, 'recording_mime' => 'video/webm']);

    // Deleting must clear the key and record when.
    expectDbRejects(fn () => DB::table('interview_answers')->where('id', $id)->update(['recording_status' => 'deleted', 'recording_deleted_at' => now()]), 'removed_has_no_object');
    DB::table('interview_answers')->where('id', $id)->update(['recording_status' => 'deleted', 'recording_key' => null, 'recording_deleted_at' => now()]);
    expect(DB::table('interview_answers')->where('id', $id)->value('recording_key'))->toBeNull();
});

it('caps recordings at 60 MB', function () {
    $sq = makeSessionQuestion(makeSession(makeStudent()));
    expectDbRejects(fn () => makeAnswer($sq, 1, ['recording_bytes' => 62_914_561]), 'interview_answers_recording_bytes_check');
});

it('allows one active interview per student', function () {
    $u = makeStudent();
    makeSession($u);
    expectDbRejects(fn () => makeSession($u), 'interview_sessions_one_active');
});

it('has no column for a full model answer (rule 13)', function () {
    $cols = collect(DB::select("SELECT column_name FROM information_schema.columns WHERE table_name = 'interview_answer_feedback'"))->pluck('column_name');
    expect($cols)->toContain('should_cover', 'keep_phrases')->not->toContain('better_answer', 'model_answer');
});

it('keeps only one current evaluation per session, and only a completed one', function () {
    $s = makeSession(makeStudent());
    $rubric = DB::table('evaluation_rubrics')->where('is_active', true)->value('id');
    $base = ['session_id' => $s, 'rubric_id' => $rubric, 'engine' => 'ai', 'model' => 'm', 'prompt_version' => 'v1'];
    expectDbRejects(fn () => DB::table('interview_evaluations')->insert($base + ['public_id' => str_repeat('E', 26), 'is_current' => true]), 'current_is_completed');
    $done = ['status' => 'completed', 'overall_score' => 70, 'readiness' => 'borderline', 'completed_at' => now(), 'is_current' => true,
        'rubric_code' => 'uk_credibility', 'rubric_version' => 2, 'scoring_snapshot' => json_encode(['weights' => []])];
    DB::table('interview_evaluations')->insert($base + $done + ['public_id' => str_repeat('F', 26)]);
    expectDbRejects(fn () => DB::table('interview_evaluations')->insert($base + $done + ['public_id' => str_repeat('G', 26)]), 'interview_evaluations_one_current');
});
