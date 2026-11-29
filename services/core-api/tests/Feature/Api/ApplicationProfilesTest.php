<?php

use Illuminate\Support\Facades\DB;

function studentToken(string $phone = '+9779800000001'): string
{
    $c = test()->postJson('/api/v1/auth/otp/request', ['phone' => $phone])->json('data.challenge_id');
    $v = test()->postJson('/api/v1/auth/otp/verify', ['challenge_id' => $c, 'code' => '000000'])->json('data');
    if (! $v['is_new_user']) {
        return $v['tokens']['access_token'];
    }

    return test()->postJson('/api/v1/auth/signup/complete', ['signup_token' => $v['signup_token'], 'first_name' => 'Asha',
        'last_name' => 'Gurung', 'country_iso2' => 'NP', 'accept_terms' => true, 'accept_ai_processing' => true])->json('data.tokens.access_token');
}

function profilePayload(array $overrides = []): array
{
    return $overrides + [
        'study_level' => 'postgraduate', 'university_name' => 'University of Lincoln', 'course_name' => 'MSc Data Science',
        'city' => 'Lincoln', 'intake_year' => 2027, 'intake_month' => 9, 'course_length_months' => 12,
        'modules' => ['Machine Learning', 'Data Mining, Theory', 'Big "Data"'], 'currency' => 'GBP', 'tuition_minor' => 1_750_000,
        'deposit_paid_minor' => 400_000, 'scholarship_minor' => null, 'funding_source' => 'family', 'sponsor_relation' => 'father',
        'sponsor_occupation' => 'Runs a shop', 'previous_qualification' => 'BSc CSIT', 'previous_institution' => 'Tribhuvan University',
        'previous_grade' => '3.4 GPA', 'completed_year' => 2025, 'gap_explanation' => null, 'work_experience' => 'Intern, 6 months',
        'english_test' => 'IELTS 6.5', 'accommodation_plan' => 'University halls', 'career_goal' => 'Data analyst in Kathmandu',
        'other_universities' => 'Coventry', 'previous_refusals' => false, 'refusal_details' => null, 'family_in_uk' => false, 'plans_dependants' => false,
    ];
}

it('needs a signed-in student', function () {
    $this->getJson('/api/v1/me/application-profiles')->assertStatus(401);
});

it('creates, lists, updates and deletes a profile, stored in the database', function () {
    $t = studentToken();
    $created = $this->withToken($t)->postJson('/api/v1/me/application-profiles', profilePayload())->assertCreated()->json('data');
    expect($created['id'])->toHaveLength(26)
        ->and($created['modules'])->toBe(['Machine Learning', 'Data Mining, Theory', 'Big "Data"'])   // commas and quotes survive
        ->and($created['tuition_minor'])->toBe(1_750_000)
        ->and($created)->not->toHaveKey('user_id');

    $this->withToken($t)->getJson('/api/v1/me/application-profiles')->assertOk()->assertJsonCount(1, 'data');
    $this->withToken($t)->putJson("/api/v1/me/application-profiles/{$created['id']}", profilePayload(['city' => 'Lincoln, UK']))
        ->assertOk()->assertJsonPath('data.city', 'Lincoln, UK');
    expect(DB::table('application_profiles')->value('city'))->toBe('Lincoln, UK');

    $this->withToken($t)->deleteJson("/api/v1/me/application-profiles/{$created['id']}")->assertNoContent();
    $this->withToken($t)->getJson('/api/v1/me/application-profiles')->assertJsonCount(0, 'data');
    expect(DB::table('application_profiles')->whereNotNull('deleted_at')->count())->toBe(1);   // soft delete
});

it('hides another student\'s profile behind 404 (rule 10)', function () {
    $mine = $this->withToken(studentToken())->postJson('/api/v1/me/application-profiles', profilePayload())->json('data.id');
    app('auth')->forgetGuards();
    $other = studentToken('+9779800000003');
    $this->withToken($other)->getJson("/api/v1/me/application-profiles/{$mine}")->assertNotFound()->assertJsonPath('error.code', 'not_found');
    $this->withToken($other)->putJson("/api/v1/me/application-profiles/{$mine}", profilePayload())->assertNotFound();
    $this->withToken($other)->deleteJson("/api/v1/me/application-profiles/{$mine}")->assertNotFound();
});

it('validates required fields, money and the sponsor and refusal rules', function () {
    $t = studentToken();
    $this->withToken($t)->postJson('/api/v1/me/application-profiles', profilePayload([
        'tuition_minor' => 1750.5, 'sponsor_relation' => null, 'refusal_details' => 'UK 2023', 'modules' => array_fill(0, 7, 'x'),
        'career_goal' => '',
    ]))->assertStatus(422)->assertJsonStructure(['error' => ['details' => [
        'tuition_minor', 'sponsor_relation', 'refusal_details', 'modules', 'career_goal',
    ]]]);
});

it('shows the signed-in student, never the full phone number', function () {
    $me = $this->withToken(studentToken())->getJson('/api/v1/me')->assertOk()->json('data');
    expect($me['phone_masked'])->toBe('+977 98••••••01')->and(json_encode($me))->not->toContain('9800000001')
        ->and($me['country'])->toBe(['iso2' => 'NP', 'name' => 'Nepal'])->and($me['sign_in_methods'])->toBe(['phone']);
});
