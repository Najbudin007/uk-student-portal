<?php

use App\Interview\Conditions;
use App\Interview\QuestionSelector;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(fn () => approveContent());

function profileArr(int $userId): array
{
    $p = DB::table('application_profiles')->find(makeProfile($userId));

    return (array) $p + ['modules' => []];
}

/** Store a selection as a past session, so the no-repeat rule sees it. */
function recordSelection(int $userId, object $template, array $picked): void
{
    $sid = DB::table('interview_sessions')->insertGetId(['public_id' => (string) Str::ulid(), 'user_id' => $userId,
        'application_profile_id' => makeProfile($userId), 'interview_type_id' => $template->interview_type_id, 'template_id' => $template->id,
        'template_snapshot' => '{}', 'context_snapshot' => '{}', 'format' => $template->format, 'status' => 'abandoned', 'seed' => Str::random(8),
        'first_question_shown_at' => now(), 'ended_at' => now(), 'end_reason' => 'ended_by_student', 'created_at' => now()]);
    foreach ($picked as $i => $q) {
        DB::table('interview_session_questions')->insert(['session_id' => $sid, 'position' => $i + 1, 'question_id' => $q['question_id'],
            'question_version_id' => $q['version_id'], 'topic_id' => $q['topic_id'], 'text_shown' => $q['text']]);
    }
    test()->travel(1)->minutes();
}

it('never puts a UKVI-only question in a Pre-CAS session, or the reverse (12 §6.4.2)', function () {
    $u = makeStudent();
    foreach (['general-pre-cas-recorded' => 'uk_pre_cas', 'general-ukvi-live' => 'uk_ukvi'] as $key => $code) {
        $t = DB::table('interview_templates')->where('key', $key)->first();
        $typeId = DB::table('interview_types')->where('code', $code)->value('id');
        foreach (range(1, 20) as $i) {
            foreach (app(QuestionSelector::class)->select($t, profileArr($u), $u, "seed-{$i}") as $q) {
                expect(DB::table('interview_question_types')->where(['question_id' => $q['question_id'], 'interview_type_id' => $typeId])->exists())->toBeTrue();
            }
        }
    }
});

it('gives the same questions for the same seed and history (12 §6.2 rule 6)', function () {
    $u = makeStudent();
    $t = DB::table('interview_templates')->where('key', 'general-ukvi-live')->first();
    $a = app(QuestionSelector::class)->select($t, profileArr($u), $u, 'fixed-seed');
    $b = app(QuestionSelector::class)->select($t, profileArr($u), $u, 'fixed-seed');
    expect($a)->toBe($b);
});

it('does not repeat a question within 3 sessions when the pool allows (12 §6.4.1)', function () {
    $u = makeStudent();
    $t = DB::table('interview_templates')->where('key', 'demo-ukvi')->first();
    $p = profileArr($u);
    $history = [];
    foreach (range(1, 12) as $i) {
        $picked = app(QuestionSelector::class)->select($t, $p, $u, "run-{$i}");
        $ids = array_column($picked, 'question_id');
        // Only topics whose pool is at least 3x the slot size are guaranteed fresh.
        foreach ($picked as $q) {
            $pool = DB::table('interview_questions as q')->join('interview_question_types as qt', 'qt.question_id', '=', 'q.id')
                ->where(['q.topic_id' => $q['topic_id'], 'q.status' => 'approved', 'qt.interview_type_id' => $t->interview_type_id])->count();
            if ($pool >= 3) {
                expect(array_merge(...array_slice($history, -2)) ?: [])->not->toContain($q['question_id']);
            }
        }
        $history[] = $ids;
        recordSelection($u, $t, $picked);
    }
});

it('skips questions whose condition the student does not meet, and unknown conditions (12 §6.4.3)', function () {
    $p = ['completed_year' => 2025, 'intake_year' => 2026, 'intake_month' => 9, 'previous_refusals' => false, 'funding_source' => 'family', 'study_level' => 'postgraduate'];
    expect(Conditions::gapYears($p))->toBe(1)
        ->and(Conditions::met(['gap_years_gte' => 2], $p))->toBeFalse()
        ->and(Conditions::met(['gap_years_gte' => 1], $p))->toBeTrue()
        ->and(Conditions::met(['previous_refusals' => true], $p))->toBeFalse()
        ->and(Conditions::met(['funding_source_in' => ['family', 'mixed']], $p))->toBeTrue()
        ->and(Conditions::met(['something_new' => true], $p))->toBeFalse()
        ->and(Conditions::gapYears(['completed_year' => 2025, 'intake_year' => 2026, 'intake_month' => 1]))->toBe(0);
});

it('never selects retired questions (12 §6.4.4)', function () {
    $u = makeStudent();
    $t = DB::table('interview_templates')->where('key', 'general-ukvi-live')->first();
    $finance = DB::table('interview_topics')->where('code', 'finances')->value('id');
    DB::table('interview_questions')->where('topic_id', $finance)->update(['status' => 'retired']);
    $picked = app(QuestionSelector::class)->select($t, profileArr($u), $u, 'seed');
    expect(array_column($picked, 'topic_id'))->not->toContain($finance);
});

it('refuses to publish a template whose slots the approved pool cannot fill', function () {
    [, $token] = staffWithToken(['content_manager']);
    $t = DB::table('interview_templates')->where('key', 'demo-pre-cas')->first();
    DB::table('interview_templates')->where('id', $t->id)->update(['status' => 'draft']);
    $this->withToken($token)->postJson("/api/v1/admin/content/templates/{$t->public_id}/status", ['status' => 'published'])
        ->assertStatus(422)->assertJsonPath('error.code', 'pool_too_small');
});
