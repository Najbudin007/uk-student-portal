<?php

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/** Writes what the AI service would write for a finished session: transcripts, evaluation, per-answer feedback. */
function evaluatedSession(int $student, string $template = 'general-ukvi-live', bool $lowConfidence = false, bool $needsReview = false): array
{
    $sid = makeSession($student, status: 'evaluated', template: $template);
    $purpose = DB::table('interview_templates')->where('key', $template)->value('purpose');
    DB::table('interview_sessions')->where('id', $sid)->update(['first_question_shown_at' => now(), 'ended_at' => now(), 'end_reason' => 'completed',
        'pipeline_state' => 'completed', 'template_snapshot' => json_encode(['name' => 'T', 'purpose' => $purpose, 'answer_seconds' => 120]),
        'context_snapshot' => json_encode(['profile' => ['university_name' => 'University of Lincoln', 'course_name' => 'MSc Data Science', 'study_level' => 'postgraduate']])]);
    $sq = makeSessionQuestion($sid);
    $a = makeAnswer($sq, 1, ['is_submitted' => true, 'recording_status' => 'deleted', 'recording_deleted_at' => now(), 'duration_ms' => 40_000]);
    DB::table('interview_answer_transcripts')->insert(['answer_id' => $a, 'provider' => 'deepgram', 'model' => 'nova-3',
        'text' => 'I chose data science because I worked as a junior analyst at a bank in Kathmandu.', 'confidence' => $lowConfidence ? 0.61 : 0.94,
        'low_confidence' => $lowConfidence, 'word_count' => 16, 'words_per_minute' => 24]);
    $rubric = DB::table('evaluation_rubrics')->where('is_active', true)->first();
    $eid = DB::table('interview_evaluations')->insertGetId(['public_id' => (string) Str::ulid(), 'session_id' => $sid, 'rubric_id' => $rubric->id,
        'engine' => 'ai', 'model' => 'claude-opus-5-5', 'prompt_version' => 'answer-eval-v1', 'status' => 'completed', 'is_current' => true,
        'overall_score' => 62, 'readiness' => 'borderline', 'completed_at' => now(), 'rubric_code' => 'uk_credibility', 'rubric_version' => 2,
        'scoring_snapshot' => json_encode(['weights' => ['relevance' => 0.15], 'bands' => ['ready' => 75, 'borderline' => 55]]),
        'criteria_scores' => json_encode([['key' => 'relevance', 'label' => 'Relevance', 'weight' => 0.15, 'score' => 75, 'reason' => 'On topic.']]),
        'strengths' => json_encode(['Names a real job', 'Clear reason', 'Third', 'Fourth']), 'improvements' => json_encode(['Name modules', 'Give fee', 'Third']),
        'red_flags' => json_encode([['session_question_id' => $sq, 'severity' => 'medium', 'type' => 'course_knowledge_gap', 'text' => 'No modules named', 'evidence' => 'I chose data science']]),
        'needs_review' => $needsReview, 'review_reasons' => $needsReview ? '{low_transcription_confidence}' : '{}']);
    DB::table('interview_answer_feedback')->insert(['evaluation_id' => $eid, 'session_question_id' => $sq, 'score' => 62, 'verdict' => 'adequate',
        'feedback' => 'A clear start.', 'criteria_scores' => json_encode([['key' => 'relevance', 'score' => 75, 'level' => 4,
            'evidence' => ['I chose data science because I worked as a junior analyst'], 'reason' => 'Answers why.']]),
        'should_cover' => json_encode(['Two modules from the course page']), 'keep_phrases' => json_encode(['junior analyst at a bank'])]);

    return ['session' => $sid, 'public' => DB::table('interview_sessions')->where('id', $sid)->value('public_id'), 'evaluation' => $eid, 'sq' => $sq, 'answer' => $a];
}

it('builds the report only from stored evaluation rows, with evidence quoted from the transcript', function () {
    $student = makeStudent();
    $e = evaluatedSession($student);
    $r = $this->withToken(tokenFor($student))->getJson("/api/v1/interviews/{$e['public']}/report")->assertOk()->json('data');
    expect($r['evaluation']['overall_score'])->toBe(62)->and($r['evaluation']['readiness'])->toBe('borderline')
        ->and($r['evaluation']['model'])->toBe('claude-opus-5-5')->and($r['evaluation']['rubric'])->toBe(['code' => 'uk_credibility', 'version' => 2])
        ->and($r['questions'][0]['feedback']['criteria'][0]['evidence'][0])->toBe('I chose data science because I worked as a junior analyst')
        ->and($r['questions'][0]['transcript']['text'])->toContain('junior analyst')
        ->and($r['evaluation']['red_flags'][0]['position'])->toBe(1);
});

it('gives the free demo a basic summary only (12 §8.3)', function () {
    $student = makeStudent();
    $e = evaluatedSession($student, 'demo-ukvi');
    $r = $this->withToken(tokenFor($student))->getJson("/api/v1/interviews/{$e['public']}/report")->json('data');
    expect($r['is_demo'])->toBeTrue()->and($r['evaluation']['strengths'])->toHaveCount(2)->and($r['evaluation']['improvements'])->toHaveCount(2)
        ->and($r['questions'])->toBe([])->and($r['evaluation'])->not->toHaveKey('criteria');
});

it('shows a transcript-may-be-inaccurate note for low-confidence answers', function () {
    $student = makeStudent();
    $e = evaluatedSession($student, lowConfidence: true, needsReview: true);
    $q = $this->withToken(tokenFor($student))->getJson("/api/v1/interviews/{$e['public']}/report")->json('data.questions.0.transcript');
    expect($q['low_confidence'])->toBeTrue()->and($q['note'])->toContain('may be inaccurate');
});

it('keeps the review queue to staff with the review permission', function () {
    $student = makeStudent();
    evaluatedSession($student, needsReview: true);
    [, $content] = staffWithToken(['content_manager'], 'content@example.test');
    [, $support] = staffWithToken(['support_staff'], 'support@example.test');
    $this->withToken($content)->getJson('/api/v1/admin/reviews')->assertForbidden();
    app('auth')->forgetGuards();
    $this->withToken($support)->getJson('/api/v1/admin/reviews')->assertOk()->assertJsonPath('data.0.needs_review', true)
        ->assertJsonPath('data.0.review_reasons.0', 'low_transcription_confidence');
    app('auth')->forgetGuards();
    $this->withToken(tokenFor($student))->getJson('/api/v1/admin/reviews')->assertForbidden();
});

it('lets staff correct a score with a reason; the AI original is kept and the student sees "reviewed"', function () {
    $student = makeStudent();
    $e = evaluatedSession($student, needsReview: true);
    [$staffId, $token] = staffWithToken(['support_staff']);
    $this->withToken($token)->postJson("/api/v1/admin/sessions/{$e['public']}/review", ['overall_score_override' => 80])->assertStatus(422);
    app('auth')->forgetGuards();
    $this->withToken($token)->postJson("/api/v1/admin/sessions/{$e['public']}/review", [
        'reason' => 'Transcript misheard "modules"; answer named two modules.', 'overall_score_override' => 78,
        'criteria_overrides' => ['relevance' => 85], 'answer_overrides' => [['session_question_id' => $e['sq'], 'score' => 80, 'comment' => 'Named modules.']],
        'comment' => 'We checked the recording you flagged.',
    ])->assertOk()->assertJsonPath('data.evaluation.ai_overall_score', 62);

    expect((int) DB::table('interview_evaluations')->where('id', $e['evaluation'])->value('overall_score'))->toBe(62)
        ->and(DB::table('audit_logs')->where(['action' => 'evaluation.reviewed', 'actor_id' => $staffId])->exists())->toBeTrue();
    app('auth')->forgetGuards();
    $r = $this->withToken(tokenFor($student))->getJson("/api/v1/interviews/{$e['public']}/report")->json('data');
    expect($r['evaluation']['overall_score'])->toBe(78)->and($r['evaluation']['readiness'])->toBe('ready')->and($r['evaluation']['reviewed_by_team'])->toBeTrue()
        ->and($r['evaluation']['criteria'][0]['score'])->toBe(85)->and($r['questions'][0]['feedback']['score'])->toBe(80);
});

it('shows staff recordings only for sessions the student flagged for review', function () {
    Storage::fake('local');
    $student = makeStudent();
    $e = evaluatedSession($student);
    DB::table('interview_answers')->where('id', $e['answer'])->update(['recording_status' => 'uploaded', 'recording_key' => 'recordings/x.webm',
        'uploaded_at' => now(), 'recording_expires_at' => now()->addDays(90), 'recording_deleted_at' => null]);
    $answer = DB::table('interview_answers')->where('id', $e['answer'])->value('public_id');
    [, $token] = staffWithToken(['support_staff']);
    $this->withToken($token)->getJson("/api/v1/admin/sessions/{$e['public']}/answers/{$answer}/recording")->assertForbidden();

    app('auth')->forgetGuards();
    $this->withToken(tokenFor($student))->postJson("/api/v1/interviews/{$e['public']}/flag", ['reason' => 'My score for question 1 looks wrong.'])->assertOk();
    app('auth')->forgetGuards();
    $this->withToken($token)->getJson("/api/v1/admin/sessions/{$e['public']}/answers/{$answer}/recording")->assertOk();
    expect(DB::table('consents')->where(['user_id' => $student, 'type' => 'session_review'])->exists())->toBeTrue()
        ->and(DB::table('audit_logs')->where('action', 'recording.viewed')->exists())->toBeTrue();
});

it('refuses to approve a question until staff verify a source for that interview (rule 18)', function () {
    [, $token] = staffWithToken(['content_manager']);
    $q = DB::table('interview_questions')->where('key', 'why-this-course')->first();
    $this->withToken($token)->postJson("/api/v1/admin/content/questions/{$q->public_id}/status", ['status' => 'approved'])
        ->assertStatus(422)->assertJsonPath('error.code', 'not_allowed');

    foreach (DB::table('question_source_links as l')->join('question_sources as s', 's.id', '=', 'l.source_id')->where('l.question_id', $q->id)
        ->whereNotNull('s.source_url')->whereNotNull('s.publisher_name')->pluck('s.public_id') as $src) {
        app('auth')->forgetGuards();
        $this->withToken($token)->postJson("/api/v1/admin/content/sources/{$src}/verify", ['status' => 'verified', 'note' => 'Opened the URL; wording matches.'])->assertOk();
    }
    app('auth')->forgetGuards();
    $this->withToken($token)->postJson("/api/v1/admin/content/questions/{$q->public_id}/status", ['status' => 'approved'])->assertOk();
    expect(DB::table('interview_questions')->where('id', $q->id)->value('status'))->toBe('approved');
});
