<?php

use Illuminate\Support\Facades\DB;

function source(string $key): object
{
    return DB::table('question_sources')->where('key', $key)->first();
}

function typeId(string $code): int
{
    return (int) DB::table('interview_types')->where('code', $code)->value('id');
}

function questionId(string $key): int
{
    return (int) DB::table('interview_questions')->where('key', $key)->value('id');
}

/** Provenance of a question in one interview context (uk_pre_cas or uk_ukvi). */
function provenance(string $questionKey, string $context): ?object
{
    return DB::table('interview_question_provenance')
        ->where(['question_id' => questionId($questionKey), 'interview_type_id' => typeId($context)])->first();
}

function verify(string $key): void
{
    DB::table('question_sources')->where('key', $key)->update(['verification_status' => 'verified', 'verified_at' => now(), 'verified_by' => makeStaff("{$key}@example.test")]);
}

function approve(string $questionKey): void
{
    DB::table('interview_questions')->where('key', $questionKey)
        ->update(['status' => 'approved', 'reviewed_by' => makeStaff("rev-{$questionKey}@example.test"), 'reviewed_at' => now()]);
    DB::statement('SET CONSTRAINTS ALL IMMEDIATE');   // fire the deferred context check now, as COMMIT would
}

/** @return list<string> */
function taggedFor(string $key): array
{
    return DB::table('interview_question_types as qt')->join('interview_types as t', 't.id', '=', 'qt.interview_type_id')
        ->where('qt.question_id', questionId($key))->orderBy('t.code')->pluck('t.code')->all();
}

// question_bank.json: 10 sources, 83 questions. university_patterns.json (docs/spec/15): 8 sources, 25 university questions.
it('loads every supplied source, question and tip, unverified and unapproved', function () {
    expect(DB::table('question_sources')->count())->toBe(18)
        ->and(DB::table('interview_questions')->whereNull('university_id')->count())->toBe(83)
        ->and(DB::table('interview_questions')->whereNotNull('university_id')->count())->toBe(25)
        ->and(DB::table('preparation_tips')->count())->toBe(5)
        ->and(DB::table('question_sources')->where('verification_status', '<>', 'unverified')->count())->toBe(0)
        ->and(DB::table('interview_questions')->where('status', 'approved')->count())->toBe(0);
});

it('is safe to re-run without duplicating anything', function () {
    $this->seed();
    expect(DB::table('interview_questions')->count())->toBe(108)
        ->and(DB::table('interview_question_versions')->count())->toBe(108)
        ->and(DB::table('question_source_links')->count())->toBe(125)
        ->and(DB::table('interview_templates')->whereNotNull('university_id')->count())->toBe(7);
});

it('classifies sources with the five agreed types and keeps the "asked" claim separate', function () {
    expect(DB::table('question_sources')->distinct()->pluck('source_type')->sort()->values()->all())
        ->toBe(['official_published_guidance', 'platform_generated_practice', 'student_reported', 'university_practice_question']);

    $ucb = source('ucb-sample-questions');
    expect($ucb->source_type)->toBe('official_published_guidance')
        ->and($ucb->reports_asked)->toBeTrue()                       // "used in the past by the UKVI"
        ->and($ucb->publisher_name)->toBe('University College Birmingham')
        ->and($ucb->source_url)->toBe('https://www.ucb.ac.uk/media/cfjppb4p/credibility-interview-sample-questions.pdf')
        ->and(source('lincoln-pre-cas-page')->reports_asked)->toBeFalse()   // "you may be asked"
        ->and(source('uws-ukvi-guide')->document_version)->toBe('Version 11/23')
        ->and(source('platform-practice-ukvi-2026-11')->reports_asked)->toBeFalse();
});

it('stores source URLs without tracking parameters', function () {
    expect(DB::table('question_sources')->where('source_url', 'like', '%utm_%')->count())->toBe(0);
});

it('never shows a question as previously asked until its source is verified', function () {
    expect(DB::table('interview_question_provenance')->where('reported_as_asked', true)->count())->toBe(0);
    verify('ucb-sample-questions');
    expect(provenance('meet-and-greet', 'uk_ukvi')->reported_as_asked)->toBeTrue();
});

it('does not turn "suitable for both" into "asked by UKVI" (preserves interview context)', function () {
    // why-this-course is used for both interviews: UCB says UKVI asked it; Lincoln publishes it for its Pre-CAS interview.
    expect(taggedFor('why-this-course'))->toBe(['uk_pre_cas', 'uk_ukvi']);
    verify('ucb-sample-questions');

    expect(provenance('why-this-course', 'uk_ukvi')->reported_as_asked)->toBeTrue()
        ->and(provenance('why-this-course', 'uk_pre_cas')->reported_as_asked)->toBeFalse()
        ->and(provenance('why-this-course', 'uk_pre_cas')->badge_source_id)->toBeNull();   // Lincoln not verified yet

    verify('lincoln-pre-cas-page');
    expect(provenance('why-this-course', 'uk_pre_cas')->badge_source_id)->toBe(source('lincoln-pre-cas-page')->id)
        ->and(provenance('why-this-course', 'uk_pre_cas')->reported_as_asked)->toBeFalse()   // Lincoln says "may be asked"
        ->and(provenance('why-this-course', 'uk_ukvi')->badge_source_id)->toBe(source('ucb-sample-questions')->id);
});

it('labels platform practice questions as ours, never as sourced or asked', function () {
    verify('platform-practice-ukvi-2026-11');   // platform sources need no URL
    $p = provenance('large-bank-transactions', 'uk_ukvi');
    expect($p->context_supported)->toBeTrue()
        ->and($p->counts_as_sourced)->toBeFalse()
        ->and($p->reported_as_asked)->toBeFalse()
        ->and($p->badge_source_id)->toBeNull();

    // who-is-funding: a practice-guide question for Pre-CAS; its UKVI use rests on our own platform source only.
    expect(taggedFor('who-is-funding'))->toBe(['uk_pre_cas', 'uk_ukvi'])
        ->and(provenance('who-is-funding', 'uk_ukvi')->counts_as_sourced)->toBeFalse();
});

it('cannot mark a platform question as reported asked, or a report as not asked', function () {
    expectDbRejects(fn () => DB::table('question_sources')->where('key', 'platform-practice-ukvi-2026-11')->update(['reports_asked' => true]), 'platform_questions_never_asked');
    expectDbRejects(fn () => DB::table('question_sources')->where('key', 'student-report-cas-2026-11')->update(['reports_asked' => false]), 'reports_are_asked');
});

it('only approves a question for an interview a verified source covers', function () {
    expectDbRejects(fn () => approve('meet-and-greet'), 'no verified source covers that interview');   // UCB not verified yet

    verify('ucb-sample-questions');
    approve('meet-and-greet');   // UCB (UKVI), tagged UKVI only
    expect(DB::table('interview_questions')->where('key', 'meet-and-greet')->value('status'))->toBe('approved');

    // optional-modules comes only from Lincoln's Pre-CAS page; tagging it for UKVI must block approval.
    verify('lincoln-pre-cas-page');
    DB::table('interview_question_types')->insert(['question_id' => questionId('optional-modules'), 'interview_type_id' => typeId('uk_ukvi')]);
    expectDbRejects(fn () => approve('optional-modules'), 'no verified source covers that interview');
});

it('keeps practice-guide-only questions unapproved until the guide is verified', function () {
    $onlyGuide = DB::table('interview_questions as q')->whereNotExists(fn ($w) => $w->from('question_source_links as l')
        ->join('question_sources as s', 's.id', '=', 'l.source_id')
        ->whereColumn('l.question_id', 'q.id')->where('s.key', '<>', 'credibility-practice-guide'))->pluck('q.key');
    expect($onlyGuide)->toHaveCount(15);   // plus who-is-funding, whose Pre-CAS use rests on the guide alone
    expectDbRejects(fn () => approve('large-deposits'), 'no verified source covers that interview');

    verify('platform-practice-ukvi-2026-11');   // covers its UKVI use, not its Pre-CAS use
    expectDbRejects(fn () => approve('who-is-funding'), 'tagged for uk_pre_cas but no verified source');
});

it('blocks tagging an approved question for an interview its sources do not cover', function () {
    verify('ucb-sample-questions');
    approve('meet-and-greet');
    expectDbRejects(function () {
        DB::table('interview_question_types')->insert(['question_id' => questionId('meet-and-greet'), 'interview_type_id' => typeId('uk_pre_cas')]);
        DB::statement('SET CONSTRAINTS ALL IMMEDIATE');
    }, 'no verified source covers that interview');
});

it('tags every seeded question only for interviews its sources cover', function () {
    $unsupported = DB::table('interview_question_provenance')->where('context_supported', false)->count();
    expect($unsupported)->toBe(0);
});

it('refuses to verify a published source without a URL and publisher', function () {
    expectDbRejects(fn () => verify('credibility-practice-guide'), 'published_verified_needs_url_and_publisher');
});

it('keeps student topic reports at topic level, never linked to a question', function () {
    $ids = DB::table('question_sources')->where('source_type', 'student_reported')->pluck('id');
    expect(DB::table('question_source_links')->whereIn('source_id', $ids)->count())->toBe(0)
        ->and(DB::table('question_source_topics')->whereIn('source_id', $ids)->count())->toBeGreaterThan(0);
});

it('keeps Pre-CAS and UKVI questions in separate categories unless a source supports both', function () {
    expect(taggedFor('meet-and-greet'))->toBe(['uk_ukvi'])
        ->and(taggedFor('optional-modules'))->toBe(['uk_pre_cas'])
        ->and(taggedFor('how-paying-for-course'))->toBe(['uk_pre_cas', 'uk_ukvi'])   // Lincoln (Pre-CAS) + UWS (UKVI)
        ->and(taggedFor('large-deposits'))->toBe(['uk_pre_cas']);                     // practice guide only
});

it('records exact source wording for every link', function () {
    $lincoln = DB::table('question_source_links')
        ->where(['question_id' => questionId('why-this-university'), 'source_id' => source('lincoln-pre-cas-page')->id])->first();
    expect($lincoln->match_type)->toBe('adapted')
        ->and($lincoln->source_text)->toBe('Why did you choose the University of Lincoln?')
        ->and(DB::table('question_source_links')->where('source_text', '')->count())->toBe(0);
});

it('gives UKVI a real finance, sponsor and immigration-history pool', function () {
    $pool = fn (string $topic) => DB::table('interview_questions as q')->join('interview_topics as tp', 'tp.id', '=', 'q.topic_id')
        ->join('interview_question_types as qt', 'qt.question_id', '=', 'q.id')
        ->where(['tp.code' => $topic, 'qt.interview_type_id' => typeId('uk_ukvi')])->count();
    expect($pool('finances'))->toBeGreaterThanOrEqual(5)
        ->and($pool('sponsor'))->toBeGreaterThanOrEqual(3)
        ->and($pool('immigration_history'))->toBeGreaterThanOrEqual(5);
});

it('keeps question wording immutable once written', function () {
    $v = DB::table('interview_question_versions')->first();
    expectDbRejects(fn () => DB::table('interview_question_versions')->where('id', $v->id)->update(['text' => 'changed']), 'append-only');
});

it('cannot approve a question without a reviewer', function () {
    expectDbRejects(fn () => DB::table('interview_questions')->where('key', 'why-this-course')->update(['status' => 'approved']), 'approved_needs_reviewer');
});

it('highlights the practise-out-loud tip', function () {
    $tip = DB::table('preparation_tips')->where('is_highlighted', true)->sole();
    expect($tip->text)->toBe('Practise answering these questions out loud in English. Ask a friend or family member to act as the interviewer. Keep your answers natural and honest.')
        ->and($tip->placements)->toContain('guide');
});

it('stores conditions and follow-up hints on the question version', function () {
    $version = fn (string $key) => DB::table('interview_question_versions')
        ->where('id', DB::table('interview_questions')->where('key', $key)->value('current_version_id'))->first();
    expect(json_decode($version('explain-gaps')->condition, true))->toBe(['gap_years_gte' => 1])
        ->and(json_decode($version('loan-repayment')->condition, true))->toBe(['funding_source_in' => ['loan', 'mixed']])
        ->and(json_decode($version('what-specifically-about-course')->follow_up_hints, true))->toBe(['How does this compare to other courses?']);
});

it('offers a free 4-question demo for each interview type', function () {
    $demos = DB::table('interview_templates as t')->join('interview_types as it', 'it.id', '=', 't.interview_type_id')
        ->where('t.purpose', 'demo')->orderBy('it.code')->get(['it.code', 't.question_count']);
    expect($demos->pluck('code')->all())->toBe(['uk_pre_cas', 'uk_ukvi'])
        ->and($demos->pluck('question_count')->unique()->all())->toBe([4])
        ->and(DB::table('interview_types')->where('code', 'warm_up')->count())->toBe(0);
});

it('builds every draft template only from topics the pool can fill', function () {
    $short = DB::select(<<<'SQL'
        SELECT t.key, tp.code, s.question_count, count(DISTINCT q.id) AS pool
        FROM interview_templates t
        JOIN interview_template_slots s ON s.template_id = t.id
        JOIN interview_topics tp ON tp.id = s.topic_id
        LEFT JOIN interview_questions q ON q.topic_id = s.topic_id AND q.deleted_at IS NULL
          AND EXISTS (SELECT 1 FROM interview_question_types qt WHERE qt.question_id = q.id AND qt.interview_type_id = t.interview_type_id)
        GROUP BY t.key, tp.code, s.question_count
        HAVING count(DISTINCT q.id) < s.question_count
    SQL);
    expect($short)->toBe([]);
});
