<?php

use Illuminate\Support\Facades\DB;

function patternBody(array $over = []): array
{
    return $over + [
        'name' => 'Test University — Pre-CAS (recorded)', 'interaction_style' => 'ai_recorded', 'platform' => 'enroly_cas_shield',
        'prep_seconds' => 20, 'answer_seconds' => 90, 'max_follow_ups' => 0, 'id_check' => true, 'shuffle_after_intro' => true, 'expected_minutes' => 15,
        'stages' => [['type' => 'id_check'], ['type' => 'intro', 'text' => 'Welcome.'], ['type' => 'questions'], ['type' => 'closing', 'text' => 'Thank you.']],
        'presentation' => ['show_question_text' => true, 'show_timer' => true, 'acknowledgements' => false],
        'interviewer' => ['name' => 'Recorded questions', 'role' => 'Pre-recorded'],
        'slots' => [['topic' => 'why_uk', 'question_count' => 1], ['topic' => 'why_university', 'question_count' => 1], ['topic' => 'finances', 'question_count' => 1]],
        'report_format' => 'full', 'guidance_summary' => 'Recorded on CAS Shield.', 'assumptions' => [['field' => 'answer_seconds', 'value' => '90 s', 'note' => 'Not published']],
    ];
}

beforeEach(function () {
    [$this->editorId, $this->editor] = staffWithToken(['content_manager'], 'editor@example.test');
    [$this->reviewerId, $this->reviewer] = staffWithToken(['super_admin'], 'reviewer@example.test');
});

it('seeds the seven first-release universities as unverified drafts that students cannot see', function () {
    $names = DB::table('interview_templates as t')->join('universities as u', 'u.id', '=', 't.university_id')->pluck('u.name')->sort()->values()->all();
    expect($names)->toBe(['BPP University', 'University of East London', 'University of Lancashire', 'University of Sunderland', 'University of Wolverhampton',
        'University of the West of Scotland', 'York St John University']);
    expect(DB::table('interview_templates')->whereNotNull('university_id')->where('status', '<>', 'draft')->count())->toBe(0)
        ->and(DB::table('question_sources')->whereNotNull('university_id')->where('verification_status', '<>', 'unverified')->count())->toBe(0);
    $styles = DB::table('interview_templates as t')->join('universities as u', 'u.id', '=', 't.university_id')->pluck('t.interaction_style', 'u.short_name');
    expect($styles['BPP'])->toBe('human_simulation')->and($styles['UWS'])->toBe('human_simulation')->and($styles['UEL'])->toBe('ai_recorded');
    // Every pattern lists the settings no source states.
    expect(DB::table('interview_templates')->whereNotNull('university_id')->whereRaw("assumptions = '[]'::jsonb")->count())->toBe(0);

    $student = makeStudent();
    app('auth')->forgetGuards();
    $this->withToken(tokenFor($student))->getJson('/api/v1/universities')->assertOk()->assertJsonCount(0, 'data');
});

it('runs a pattern through review: verify needs a verified source, a second person approves, publish is atomic', function () {
    $uni = DB::table('universities')->where('slug', 'bpp-university')->first();
    $p = $this->withToken($this->editor)->postJson('/api/v1/admin/patterns', patternBody(['university_id' => $uni->public_id, 'interview_type' => 'uk_pre_cas']))
        ->assertCreated()->json('data');
    expect($p['status'])->toBe('draft')->and($p['version'])->toBe(1)->and($p['format'])->toBe('recorded');

    $src = DB::table('question_sources')->where('key', 'bpp-applying-for-a-visa')->first();
    app('auth')->forgetGuards();
    $this->withToken($this->editor)->postJson("/api/v1/admin/patterns/{$p['id']}/sources", ['source_id' => $src->public_id, 'supports' => 'topics'])->assertOk();
    app('auth')->forgetGuards();
    $this->withToken($this->editor)->postJson("/api/v1/admin/patterns/{$p['id']}/submit")->assertOk()->assertJsonPath('data.status', 'in_review');

    app('auth')->forgetGuards();
    $this->withToken($this->reviewer)->postJson("/api/v1/admin/patterns/{$p['id']}/verify", ['note' => 'Checked against BPP page'])
        ->assertStatus(422)->assertJsonPath('error.code', 'not_allowed');   // source not verified yet
    DB::table('question_sources')->where('id', $src->id)->update(['verification_status' => 'verified', 'verified_at' => now(), 'verified_by' => $this->reviewerId]);
    app('auth')->forgetGuards();
    $this->withToken($this->reviewer)->postJson("/api/v1/admin/patterns/{$p['id']}/verify", ['note' => 'Checked against BPP page'])->assertOk()
        ->assertJsonPath('data.verification_status', 'verified');

    app('auth')->forgetGuards();
    $this->withToken($this->editor)->postJson("/api/v1/admin/patterns/{$p['id']}/approve")->assertForbidden();   // submitter can't approve own work
    approveContent();
    DB::table('interview_templates')->whereNull('university_id')->update(['status' => 'draft']);   // keep only this pattern in play
    app('auth')->forgetGuards();
    $this->withToken($this->reviewer)->postJson("/api/v1/admin/patterns/{$p['id']}/approve")->assertOk()->assertJsonPath('data.status', 'published');

    // A student who picks BPP now sees it; the general templates are drafts here.
    $student = makeStudent();
    app('auth')->forgetGuards();
    $this->withToken(tokenFor($student))->getJson('/api/v1/universities')->assertJsonPath('data.0.name', 'BPP University');
    // Former names come back as a JSON list (the web app calls .join on it), for none, one or several.
    foreach (['{}' => [], '{"BPP Law School"}' => ['BPP Law School'], '{"College of Law","BPP, London"}' => ['College of Law', 'BPP, London']] as $raw => $want) {
        DB::table('universities')->where('id', $uni->id)->update(['former_names' => $raw]);
        app('auth')->forgetGuards();
        $got = $this->withToken(tokenFor($student))->getJson('/api/v1/universities')->json('data.0.former_names');
        expect($got)->toBe($want);
    }
    app('auth')->forgetGuards();
    $this->withToken(tokenFor($student))->getJson("/api/v1/interview-templates?university={$uni->public_id}")->assertJsonPath('data.0.public_id', $p['id']);

    // Editing the published version creates v2 as a draft; publishing v2 archives v1.
    app('auth')->forgetGuards();
    $v2 = $this->withToken($this->editor)->putJson("/api/v1/admin/patterns/{$p['id']}", patternBody(['name' => 'BPP v2', 'change_note' => 'Counsellor input: 25 min']))
        ->assertOk()->json('data');
    expect($v2['version'])->toBe(2)->and($v2['status'])->toBe('draft')->and($v2['id'])->not->toBe($p['id']);
    expect(DB::table('interview_templates')->where('public_id', $p['id'])->value('status'))->toBe('published');
    app('auth')->forgetGuards();
    $this->withToken($this->editor)->postJson("/api/v1/admin/patterns/{$v2['id']}/submit");
    app('auth')->forgetGuards();
    $this->withToken($this->reviewer)->postJson("/api/v1/admin/patterns/{$v2['id']}/verify", ['note' => 'Same sources']);
    app('auth')->forgetGuards();
    $this->withToken($this->reviewer)->postJson("/api/v1/admin/patterns/{$v2['id']}/approve")->assertOk();
    expect(DB::table('interview_templates')->where('public_id', $p['id'])->value('status'))->toBe('archived')
        ->and(DB::table('interview_templates')->where('family_key', $v2['family_key'])->where('status', 'published')->count())->toBe(1);
});

it('refuses to publish a university pattern without approval, even directly in the database', function () {
    $t = DB::table('interview_templates')->where('key', 'uel-pre-cas')->first();
    expectDbRejects(fn () => DB::table('interview_templates')->where('id', $t->id)->update(['status' => 'published']));
    app('auth')->forgetGuards();
    $this->withToken($this->editor)->postJson("/api/v1/admin/content/templates/{$t->public_id}/status", ['status' => 'published'])
        ->assertStatus(409)->assertJsonPath('error.code', 'use_pattern_workflow');
});

it('loads the chosen university pattern for the session and pins it in the snapshot', function () {
    approveContent();
    $uni = DB::table('universities')->where('slug', 'university-of-the-west-of-scotland')->first();
    $t = DB::table('interview_templates')->where('key', 'uws-ukvi-credibility')->first();
    DB::table('interview_templates')->where('id', $t->id)->update(['status' => 'published', 'verification_status' => 'verified', 'verified_by' => $this->reviewerId,
        'verified_at' => now(), 'approved_by' => $this->reviewerId, 'approved_at' => now()]);
    $student = makeStudent();
    grantInterviewCredit($student);
    $profile = makeProfile($student);
    $profileId = DB::table('application_profiles')->where('id', $profile)->value('public_id');
    $body = ['template' => $t->public_id, 'application_profile_id' => $profileId, 'mode' => 'real_conditions', 'recording_consent' => true];

    app('auth')->forgetGuards();
    $this->withToken(tokenFor($student))->postJson('/api/v1/interviews', $body)->assertStatus(422)->assertJsonPath('error.code', 'university_mismatch');

    DB::table('application_profiles')->where('id', $profile)->update(['university_id' => $uni->id]);
    app('auth')->forgetGuards();
    $s = $this->withToken(tokenFor($student))->postJson('/api/v1/interviews', $body)->assertCreated()->json('data');
    expect($s['template']['interaction_style'])->toBe('human_simulation')->and($s['template']['university'])->toBe('University of the West of Scotland')
        ->and($s['template']['presentation']['show_question_text'])->toBeFalse()->and($s['format'])->toBe('live')
        ->and(collect($s['template']['stages'])->pluck('type')->all())->toBe(['id_check', 'intro', 'questions', 'closing']);
});

it('takes student requests for unlisted universities and shows demand to staff', function () {
    $a = makeStudent('+9779800000001');
    $b = makeStudent('+9779800000002');
    foreach ([$a, $b] as $s) {
        app('auth')->forgetGuards();
        $this->withToken(tokenFor($s))->postJson('/api/v1/university-requests', ['university_name' => 'Coventry University', 'interview_kind' => 'ai_recorded'])->assertCreated();
    }
    app('auth')->forgetGuards();
    $this->withToken(tokenFor($a))->postJson('/api/v1/university-requests', ['university_name' => 'coventry university', 'interview_kind' => 'not_sure'])->assertStatus(409);
    app('auth')->forgetGuards();
    $rows = $this->withToken($this->editor)->getJson('/api/v1/admin/patterns/requests')->assertOk()->json('data');
    expect($rows[0]['demand'])->toBe(2);
    app('auth')->forgetGuards();
    $this->withToken($this->editor)->postJson("/api/v1/admin/patterns/requests/{$rows[0]['public_id']}", ['status' => 'in_progress', 'response_note' => 'Collecting guidance'])->assertOk();
    app('auth')->forgetGuards();
    $this->withToken(tokenFor($a))->getJson('/api/v1/me/university-requests')->assertJsonPath('data.0.university_name', 'Coventry University');
});
