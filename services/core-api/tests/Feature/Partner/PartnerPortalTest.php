<?php

use App\Mail\TeamInviteMail;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use PragmaRX\Google2FA\Google2FA;

/*
 * Consultancy portal (docs/spec/11 §3, §8, §12 #5–6; docs/spec/15 §6): invite-only sign-in with MFA, tenant isolation
 * (API and row-level security), consent-based visibility, roles, notes, branding.
 */

function pApi(?string $token, string $method, string $uri, array $data = [])
{
    app('auth')->forgetGuards();
    $t = $token ? test()->withToken($token) : test()->withoutToken();

    return $t->json($method, "/api/v1/{$uri}", $data);
}

/** A consultancy approved by a super admin. Returns [public id, internal id, invite code]. */
function pTenant(string $superToken, string $name): array
{
    $t = pApi($superToken, 'POST', 'admin/tenants', ['name' => $name])->assertCreated()->json('data');
    pApi($superToken, 'POST', "admin/tenants/{$t['id']}/status", ['status' => 'approved', 'reason' => 'Documents checked'])->assertOk();

    return [$t['id'], (int) DB::table('consultancies')->where('public_id', $t['id'])->value('id'), $t['invite_code']];
}

/** Invite → accept → password → MFA enrolment, exactly as a person would. Returns the partner access token. */
function pOnboard(string $inviterToken, string $inviteUri, string $email, string $role = 'consultancy_owner', string $first = 'Asha'): string
{
    $url = pApi($inviterToken, 'POST', $inviteUri, ['email' => $email, 'role' => $role])->assertCreated()->json('data.url');
    $token = substr($url, strrpos($url, '/') + 1);
    pApi(null, 'POST', "partner/invites/{$token}/accept", ['first_name' => $first, 'last_name' => 'Tamang', 'password' => 'correct horse 42 battery', 'terms' => true])->assertCreated();

    return pSignIn($email);
}

function pSignIn(string $email, ?string $consultancy = null): string
{
    $step = pApi(null, 'POST', 'partner/auth/login', ['email' => $email, 'password' => 'correct horse 42 battery'])->assertOk()->json('data');
    $u = User::query()->where('email', $email)->first();
    $secret = $step['mfa'] === 'enrol' ? $step['secret'] : decrypt_secret($u);
    // Each sign-in needs a fresh time step (replay protection); move the clock past the last one used.
    test()->travel(31)->seconds();
    $code = app(Google2FA::class)->getCurrentOtp($secret);

    return pApi(null, 'POST', 'partner/auth/mfa', array_filter(['mfa_token' => $step['mfa_token'], 'code' => $code, 'consultancy' => $consultancy]))
        ->assertOk()->json('data.tokens.access_token');
}

function decrypt_secret(User $u): string
{
    return Crypt::decryptString($u->mfa_secret_encrypted);
}

/** A finished, evaluated interview for a student, created at a given time. */
function pEvaluated(int $student, string $createdAt, int $score = 62, string $readiness = 'borderline', array $flags = ['course_knowledge_gap']): string
{
    $sid = makeSession($student, status: 'evaluated');
    DB::table('interview_sessions')->where('id', $sid)->update(['created_at' => $createdAt, 'first_question_shown_at' => $createdAt, 'ended_at' => $createdAt,
        'end_reason' => 'completed', 'pipeline_state' => 'completed', 'template_snapshot' => json_encode(['name' => 'Pre-CAS', 'purpose' => 'full']),
        'context_snapshot' => json_encode(['profile' => ['university_name' => 'University of Sunderland', 'course_name' => 'MSc Data Science']])]);
    $sq = makeSessionQuestion($sid);
    $a = makeAnswer($sq, 1, ['is_submitted' => true, 'recording_status' => 'uploaded', 'recording_key' => "rec/{$sid}.webm", 'recording_mime' => 'video/webm', 'duration_ms' => 40_000,
        'uploaded_at' => now(), 'recording_expires_at' => now()->addDays(30)]);
    DB::table('interview_answer_transcripts')->insert(['answer_id' => $a, 'provider' => 'deepgram', 'model' => 'nova-3', 'text' => 'I chose this course for its modules.',
        'confidence' => 0.94, 'low_confidence' => false, 'word_count' => 7, 'words_per_minute' => 60]);
    $rubric = DB::table('evaluation_rubrics')->where('is_active', true)->first();
    DB::table('interview_evaluations')->insert(['public_id' => (string) Str::ulid(), 'session_id' => $sid, 'rubric_id' => $rubric->id, 'engine' => 'ai',
        'model' => 'claude-opus-5-5', 'prompt_version' => 'answer-eval-v1', 'status' => 'completed', 'is_current' => true, 'overall_score' => $score,
        'readiness' => $readiness, 'completed_at' => $createdAt, 'rubric_code' => 'uk_credibility', 'rubric_version' => 2,
        'scoring_snapshot' => json_encode(['weights' => [], 'bands' => []]), 'criteria_scores' => '[]', 'strengths' => '[]', 'improvements' => '[]',
        'red_flags' => json_encode(array_map(fn ($t) => ['session_question_id' => $sq, 'severity' => 'medium', 'type' => $t, 'text' => 'x', 'evidence' => 'I chose this course'], $flags)),
        'needs_review' => false, 'review_reasons' => '{}']);

    return DB::table('interview_sessions')->where('id', $sid)->value('public_id');
}

function pJoin(int $student, string $code, array $opts = []): void
{
    app('auth')->forgetGuards();
    test()->withToken(tokenFor($student))->postJson('/api/v1/me/consultancy', ['code' => $code, 'consent' => true] + $opts)->assertCreated();
}

beforeEach(function () {
    Mail::fake();
    [, $this->super] = staffWithToken(['super_admin'], 'super@example.test');
    [$this->aId, $this->aInt, $this->aCode] = pTenant($this->super, 'Himalayan Pathways');
    [$this->bId, $this->bInt, $this->bCode] = pTenant($this->super, 'Everest Education');
    $this->owner = pOnboard($this->super, "admin/tenants/{$this->aId}/team-invites", 'owner@hp.test');
});

it('onboards a consultancy owner by invite only, with mandatory MFA and a token bound to the consultancy', function () {
    $me = pApi($this->owner, 'GET', 'partner/me')->assertOk()->json('data');
    expect($me['role'])->toBe('consultancy_owner')->and($me['consultancy']['name'])->toBe('Himalayan Pathways')->and($me['memberships'])->toHaveCount(1);
    $u = User::query()->where('email', 'owner@hp.test')->first();
    expect($u->type)->toBe('consultancy_user')->and($u->mfa_enabled_at)->not->toBeNull()
        ->and(DB::table('refresh_tokens')->where('user_id', $u->id)->value('consultancy_id'))->toBe($this->aInt);

    // Invites are single use; weak passwords and missing terms are refused.
    $url = pApi($this->super, 'POST', "admin/tenants/{$this->aId}/team-invites", ['email' => 'second@hp.test'])->json('data.url');
    $token = substr($url, strrpos($url, '/') + 1);
    pApi(null, 'GET', "partner/invites/{$token}")->assertOk()->assertJsonPath('data.consultancy', 'Himalayan Pathways')->assertJsonPath('data.has_account', false);
    pApi(null, 'POST', "partner/invites/{$token}/accept", ['first_name' => 'A', 'last_name' => 'B', 'password' => 'short1', 'terms' => true])->assertStatus(422);
    pApi(null, 'POST', "partner/invites/{$token}/accept", ['first_name' => 'A', 'last_name' => 'B', 'password' => 'correct horse 42 battery'])->assertStatus(422);
    pApi(null, 'POST', "partner/invites/{$token}/accept", ['first_name' => 'A', 'last_name' => 'B', 'password' => 'correct horse 42 battery', 'terms' => true])->assertCreated();
    pApi(null, 'POST', "partner/invites/{$token}/accept", ['first_name' => 'A', 'last_name' => 'B', 'password' => 'correct horse 42 battery', 'terms' => true])->assertStatus(410);
    Mail::assertSent(TeamInviteMail::class, fn ($m) => $m->hasTo('second@hp.test') && $m->url === $url);
    expect(DB::table('consultancy_team_invites')->where('email', 'second@hp.test')->value('token_hash'))->not->toContain($token);

    // An email that belongs to a student can't become a partner account.
    $student = makeStudent();
    DB::table('users')->where('id', $student)->update(['email' => 'student@example.test']);
    pApi($this->super, 'POST', "admin/tenants/{$this->aId}/team-invites", ['email' => 'student@example.test'])->assertStatus(409)->assertJsonPath('error.code', 'email_in_use');
});

it('keeps the three audiences apart: partner, staff and student tokens only work on their own routes', function () {
    pApi($this->owner, 'GET', 'admin/me')->assertForbidden();
    pApi($this->owner, 'GET', 'me')->assertForbidden();
    pApi($this->super, 'GET', 'partner/me')->assertForbidden();
    pApi(tokenFor(makeStudent()), 'GET', 'partner/me')->assertForbidden();

    // A partner's MFA challenge can't be completed on the staff endpoint (or the reverse).
    $step = pApi(null, 'POST', 'partner/auth/login', ['email' => 'owner@hp.test', 'password' => 'correct horse 42 battery'])->json('data');
    $code = app(Google2FA::class)->getCurrentOtp(decrypt_secret(User::query()->where('email', 'owner@hp.test')->first()));
    pApi(null, 'POST', 'admin/auth/mfa', ['mfa_token' => $step['mfa_token'], 'code' => $code])->assertStatus(401);
    pApi(null, 'POST', 'admin/auth/login', ['email' => 'owner@hp.test', 'password' => 'correct horse 42 battery'])->assertStatus(401);
});

it('shows only consented students and only the interviews they shared; leaving hides them at once (11 §12 #6)', function () {
    $asha = makeStudent('+9779800000001');
    $before = pEvaluated($asha, now()->subDays(10)->toIso8601String());   // before joining, not shared
    $this->travel(1)->seconds();
    pJoin($asha, $this->aCode);
    $after = pEvaluated($asha, now()->addMinute()->toIso8601String(), 81, 'ready');
    $bimal = makeStudent('+9779800000002');
    pJoin($bimal, $this->bCode);                                           // other consultancy
    $bSession = pEvaluated($bimal, now()->addMinute()->toIso8601String());
    $ashaId = DB::table('users')->where('id', $asha)->value('public_id');
    $bimalId = DB::table('users')->where('id', $bimal)->value('public_id');

    $list = pApi($this->owner, 'GET', 'partner/students')->assertOk()->json('data');
    expect($list)->toHaveCount(1)->and($list[0]['id'])->toBe($ashaId)->and($list[0]['interviews'])->toBe(1)->and($list[0]['latest_score'])->toBe(81)
        ->and($list[0])->not->toHaveKey('phone_e164')->not->toHaveKey('email');
    $detail = pApi($this->owner, 'GET', "partner/students/{$ashaId}")->assertOk()->json('data');
    expect(collect($detail['interviews'])->pluck('id')->all())->toBe([$after]);
    $report = pApi($this->owner, 'GET', "partner/students/{$ashaId}/interviews/{$after}")->assertOk()->json('data');
    expect($report['evaluation']['overall_score'])->toBe(81)->and($report['questions'][0]['transcript']['text'])->toContain('modules')
        ->and($report['questions'][0]['answer']['recording_available'])->toBeFalse();
    pApi($this->owner, 'GET', "partner/students/{$ashaId}/interviews/{$before}")->assertNotFound();
    $answer = $report['questions'][0]['answer']['id'];
    pApi($this->owner, 'GET', "partner/students/{$ashaId}/interviews/{$after}/answers/{$answer}/recording")->assertForbidden();

    // Another consultancy's student, session or note: 404, never 403 (no existence leak).
    pApi($this->owner, 'GET', "partner/students/{$bimalId}")->assertNotFound();
    pApi($this->owner, 'GET', "partner/students/{$ashaId}/interviews/{$bSession}")->assertNotFound();

    // Leaving (withdrawing consent) removes the student from the list within one request.
    app('auth')->forgetGuards();
    $this->withToken(tokenFor($asha))->deleteJson('/api/v1/me/consultancy')->assertNoContent();
    expect(pApi($this->owner, 'GET', 'partner/students')->json('data'))->toHaveCount(0);
    pApi($this->owner, 'GET', "partner/students/{$ashaId}")->assertNotFound();
});

it('shares earlier interviews and recordings only when the student opted in (D-2)', function () {
    Storage::fake('local');
    $asha = makeStudent();
    $before = pEvaluated($asha, now()->subDays(10)->toIso8601String());
    $this->travel(1)->seconds();
    pJoin($asha, $this->aCode, ['share_history' => true, 'share_recordings' => true]);
    $ashaId = DB::table('users')->where('id', $asha)->value('public_id');
    $report = pApi($this->owner, 'GET', "partner/students/{$ashaId}/interviews/{$before}")->assertOk()->json('data');
    expect($report['questions'][0]['answer']['recording_available'])->toBeTrue();
    $url = pApi($this->owner, 'GET', "partner/students/{$ashaId}/interviews/{$before}/answers/{$report['questions'][0]['answer']['id']}/recording")->assertOk()->json('data');
    expect(now()->diffInSeconds(Carbon::parse($url['expires_at'])))->toBeLessThanOrEqual(300);
    expect(DB::table('audit_logs')->where('action', 'partner.recording_viewed')->exists())->toBeTrue();
});

it('applies roles: counsellors see assigned students, viewers only the dashboard, owners manage the team', function () {
    $asha = makeStudent('+9779800000001');
    $ram = makeStudent('+9779800000002');
    pJoin($asha, $this->aCode);
    pJoin($ram, $this->aCode);
    pEvaluated($asha, now()->addMinute()->toIso8601String(), 50, 'not_ready', ['tuition_mismatch', 'course_knowledge_gap']);
    pEvaluated($ram, now()->addMinute()->toIso8601String(), 80, 'ready', ['tuition_mismatch']);
    $ashaId = DB::table('users')->where('id', $asha)->value('public_id');

    $counsellor = pOnboard($this->owner, 'partner/team/invites', 'sita@hp.test', 'consultancy_counsellor', 'Sita');
    $viewer = pOnboard($this->owner, 'partner/team/invites', 'view@hp.test', 'consultancy_viewer', 'Vivek');
    $team = pApi($this->owner, 'GET', 'partner/team')->assertOk()->json('data');
    $sita = collect($team['members'])->firstWhere('first_name', 'Sita')['id'];

    expect(pApi($counsellor, 'GET', 'partner/students')->json('data'))->toHaveCount(0);
    pApi($counsellor, 'PATCH', "partner/students/{$ashaId}/assignment", ['member_id' => $sita])->assertForbidden();
    pApi($this->owner, 'PATCH', "partner/students/{$ashaId}/assignment", ['member_id' => $sita])->assertOk();
    expect(pApi($counsellor, 'GET', 'partner/students')->json('data'))->toHaveCount(1);
    pApi($viewer, 'GET', 'partner/students')->assertForbidden();
    pApi($viewer, 'GET', "partner/students/{$ashaId}")->assertForbidden();

    // Dashboard: owner sees everyone; hotspots are the share of evaluated students with each flag.
    $d = pApi($this->owner, 'GET', 'partner/dashboard')->assertOk()->json('data');
    expect($d['students']['active'])->toBe(2)->and($d['average_score'])->toBe(65)->and($d['readiness'])->toBe(['ready' => 1, 'borderline' => 0, 'not_ready' => 1])
        ->and($d['red_flag_hotspots'][0])->toMatchArray(['type' => 'tuition_mismatch', 'students' => 2, 'share' => 1]);
    expect(pApi($counsellor, 'GET', 'partner/dashboard')->json('data.students.active'))->toBe(1);
    expect(pApi($viewer, 'GET', 'partner/dashboard')->assertOk()->json('data.recent'))->toBe([]);

    // Notes: counsellor writes on an assigned student; only the author or an owner may delete.
    $notes = pApi($counsellor, 'POST', "partner/students/{$ashaId}/notes", ['body' => 'Practise the fee answer.'])->assertCreated()->json('data');
    pApi($viewer, 'POST', "partner/students/{$ashaId}/notes", ['body' => 'x'])->assertForbidden();
    pApi($this->owner, 'DELETE', "partner/notes/{$notes[0]['id']}")->assertNoContent();

    // The last owner can't be demoted or removed; a removed member is locked out at once.
    $me = pApi($this->owner, 'GET', 'partner/me')->json('data.member_id');
    pApi($this->owner, 'DELETE', "partner/team/members/{$me}")->assertStatus(409)->assertJsonPath('error.code', 'last_owner');
    pApi($this->owner, 'DELETE', "partner/team/members/{$sita}")->assertOk();
    pApi($counsellor, 'GET', 'partner/me')->assertStatus(401);   // token family revoked
    expect(DB::table('student_consultancy_links')->where('student_id', $asha)->value('assigned_member_id'))->toBeNull();
});

it('isolates tenants in the database too: row-level security hides other consultancies (11 §12 #5)', function () {
    pJoin(makeStudent('+9779800000001'), $this->aCode);
    pJoin(makeStudent('+9779800000002'), $this->bCode);
    // The test connection is a superuser (which bypasses RLS), so check as an ordinary role, as production must be.
    DB::unprepared("DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rls_probe') THEN CREATE ROLE rls_probe NOLOGIN; END IF; END $$;
        GRANT SELECT, INSERT ON student_consultancy_links, consultancy_members, counsellor_notes, consultancy_team_invites TO rls_probe;");
    DB::unprepared('SET ROLE rls_probe');
    try {
        DB::select("SELECT set_config('app.consultancy_id', ?, false)", [(string) $this->aInt]);
        $rows = DB::select('SELECT consultancy_id FROM student_consultancy_links');   // no WHERE: the query "forgot" the tenant
        expect(collect($rows)->pluck('consultancy_id')->unique()->values()->all())->toBe([$this->aInt]);
        expectDbRejects(fn () => DB::statement("INSERT INTO counsellor_notes (public_id, consultancy_id, student_id, author_id, body) VALUES ('01JTEST0000000000000000000', ?, 1, 1, 'x')", [$this->bInt]), 'row-level security');
        DB::select("SELECT set_config('app.consultancy_id', '', false)");
        expect(DB::select('SELECT count(*) AS n FROM student_consultancy_links')[0]->n)->toBe(2);   // unset (students, staff, jobs): unaffected
    } finally {
        DB::unprepared('RESET ROLE');
    }
});

it('locks a suspended consultancy out of the portal and its refresh tokens', function () {
    $refresh = DB::table('refresh_tokens')->where('audience', 'partner')->first();
    expect($refresh)->not->toBeNull();
    pApi($this->super, 'POST', "admin/tenants/{$this->aId}/status", ['status' => 'suspended', 'reason' => 'Complaint under review'])->assertOk();
    pApi($this->owner, 'GET', 'partner/me')->assertForbidden()->assertJsonPath('error.code', 'consultancy_suspended');
    pApi(null, 'POST', 'partner/auth/login', ['email' => 'owner@hp.test', 'password' => 'correct horse 42 battery'])->assertForbidden();
    pApi($this->super, 'POST', "admin/tenants/{$this->aId}/team-invites", ['email' => 'x@hp.test'])->assertStatus(409);
});

it('lets owners invite students with the code and brand their students\' screens with a logo (D-11)', function () {
    Storage::fake('local');
    $inv = pApi($this->owner, 'GET', 'partner/student-invite')->assertOk()->json('data');
    expect($inv['code'])->toBe($this->aCode)->and($inv['url'])->toEndWith("/join/{$this->aCode}");
    $new = pApi($this->owner, 'POST', 'partner/student-invite/rotate')->assertOk()->json('data.code');
    expect($new)->not->toBe($this->aCode);

    pApi($this->owner, 'POST', 'partner/branding/logo', ['image' => 'data:image/svg+xml;base64,'.base64_encode('<svg/>')])->assertStatus(422);
    pApi($this->owner, 'POST', 'partner/branding/logo', ['image' => 'data:image/png;base64,'.base64_encode('not really a png')])->assertStatus(422);
    $img = imagecreatetruecolor(64, 64);
    ob_start();
    imagepng($img);
    $png = (string) ob_get_clean();
    $logo = pApi($this->owner, 'POST', 'partner/branding/logo', ['image' => 'data:image/png;base64,'.base64_encode($png)])->assertOk()->json('data.logo_url');
    $this->get(strtok($logo, '?'))->assertOk()->assertHeader('Content-Type', 'image/png');

    $student = makeStudent();
    pJoin($student, $new);
    app('auth')->forgetGuards();
    $this->withToken(tokenFor($student))->getJson('/api/v1/me/consultancy')->assertOk()->assertJsonPath('data.logo_url', $logo);
});
