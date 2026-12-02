<?php

namespace App\Partner;

use App\Exceptions\ApiException;
use App\Mail\TeamInviteMail;
use App\Models\User;
use App\Support\Audit;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

/**
 * Invite-only access to the consultancy portal (11 §2). Platform staff invite a consultancy's first owner; owners
 * invite their team. The token is emailed and shown once to the inviter; only its hash is stored.
 */
final class TeamInvites
{
    /** @return array{invite: object, url: string} */
    public function create(int $consultancyId, string $email, string $role, int $actorId, string $actorType): array
    {
        $email = strtolower(trim($email));
        $c = DB::table('consultancies')->where('id', $consultancyId)->whereNull('deleted_at')->first();
        if (! $c || in_array($c->status, ['suspended', 'rejected'], true)) {
            throw new ApiException(409, 'consultancy_not_active', 'This consultancy is suspended or rejected, so it can\'t invite anyone.');
        }
        $other = DB::table('users')->where('email', $email)->whereNull('deleted_at')->first(['id', 'type']);
        if ($other && $other->type !== 'consultancy_user') {
            throw new ApiException(409, 'email_in_use', 'This email belongs to a different kind of account. Use another email for the consultancy portal.');
        }
        if ($other && DB::table('consultancy_members')->where(['consultancy_id' => $consultancyId, 'user_id' => $other->id, 'status' => 'active'])->exists()) {
            throw new ApiException(409, 'already_member', 'This person is already on the team.');
        }
        $token = Str::random(48);
        $id = DB::transaction(function () use ($consultancyId, $email, $role, $actorId, $token) {
            // One open invite per email per consultancy: a new one replaces the old.
            DB::table('consultancy_team_invites')->where(['consultancy_id' => $consultancyId, 'email' => $email])->whereNull('accepted_at')->whereNull('revoked_at')
                ->update(['revoked_at' => now(), 'updated_by' => $actorId]);

            return DB::table('consultancy_team_invites')->insertGetId([
                'public_id' => (string) Str::ulid(), 'consultancy_id' => $consultancyId, 'email' => $email, 'role' => $role,
                'token_hash' => hash('sha256', $token), 'expires_at' => now()->addDays(config('partner.invite_ttl_days')),
                'invited_by' => $actorId, 'created_by' => $actorId, 'updated_by' => $actorId,
            ]);
        });
        $url = config('partner.url').'/accept-invite/'.$token;
        $roleName = self::roleLabel($role);
        Mail::to($email)->send(new TeamInviteMail($c->name, $roleName, $url, (int) config('partner.invite_ttl_days')));
        Audit::log('consultancy.team_invited', $actorId, $actorType, 'consultancy', $consultancyId, null, null, ['email' => $email, 'role' => $role]);

        return ['invite' => DB::table('consultancy_team_invites')->where('id', $id)->first(), 'url' => $url];
    }

    /** The invite behind a token, if it can still be accepted. */
    public function open(string $token): object
    {
        $i = DB::table('consultancy_team_invites as i')->join('consultancies as c', 'c.id', '=', 'i.consultancy_id')
            ->where('i.token_hash', hash('sha256', $token))
            ->first(['i.*', 'c.name as consultancy_name', 'c.status as consultancy_status', 'c.deleted_at as consultancy_deleted_at']);
        if (! $i || $i->accepted_at || $i->revoked_at || Carbon::parse($i->expires_at)->isPast()) {
            throw new ApiException(410, 'invite_invalid', 'This invite link has expired or was already used. Ask for a new one.');
        }
        if ($i->consultancy_deleted_at || in_array($i->consultancy_status, ['suspended', 'rejected'], true)) {
            throw new ApiException(410, 'invite_invalid', 'This consultancy is not active on InterviewReady.');
        }

        return $i;
    }

    /**
     * Accept: create the partner account (or confirm the existing one with its password) and the membership.
     * MFA is set up at first sign-in, as for staff.
     *
     * @param  array{first_name?: string, last_name?: string, password: string}  $d
     */
    public function accept(string $token, array $d): User
    {
        return DB::transaction(function () use ($token, $d) {
            $i = $this->open($token);
            DB::table('consultancy_team_invites')->where('id', $i->id)->lockForUpdate()->first();
            $user = User::query()->where('email', $i->email)->whereNull('deleted_at')->first();
            if ($user && $user->type !== 'consultancy_user') {
                throw new ApiException(409, 'email_in_use', 'This email belongs to a different kind of account.');
            }
            if ($user) {
                if (! Hash::check($d['password'], (string) $user->password_hash)) {
                    throw new ApiException(422, 'invalid_credentials', 'You already have a portal account with this email. Enter its password to accept.');
                }
            } else {
                if (empty($d['first_name']) || empty($d['last_name'])) {
                    throw new ApiException(422, 'validation_failed', 'Enter your first and last name.');
                }
                $user = new User;
                $user->forceFill([
                    'public_id' => (string) Str::ulid(), 'type' => 'consultancy_user', 'status' => 'active', 'email' => $i->email,
                    'email_verified_at' => now(), 'first_name' => $d['first_name'], 'last_name' => $d['last_name'],
                    'password_hash' => Hash::make($d['password']), 'terms_accepted_at' => now(), 'privacy_version' => config('legal.privacy_version'),
                ])->save();
                DB::table('consents')->insert([
                    ['user_id' => $user->id, 'type' => 'terms', 'version' => config('legal.terms_version'), 'granted' => true, 'ip' => request()?->ip()],
                    ['user_id' => $user->id, 'type' => 'privacy', 'version' => config('legal.privacy_version'), 'granted' => true, 'ip' => request()?->ip()],
                ]);
            }
            $exists = DB::table('consultancy_members')->where(['consultancy_id' => $i->consultancy_id, 'user_id' => $user->id, 'status' => 'active'])->exists();
            if (! $exists) {
                DB::table('consultancy_members')->insert(['public_id' => (string) Str::ulid(), 'consultancy_id' => $i->consultancy_id, 'user_id' => $user->id,
                    'role' => $i->role, 'created_by' => $i->invited_by, 'updated_by' => $user->id]);
            }
            DB::table('consultancy_team_invites')->where('id', $i->id)->update(['accepted_at' => now(), 'accepted_user_id' => $user->id, 'updated_by' => $user->id]);
            Audit::log('consultancy.team_joined', $user->id, 'partner', 'consultancy', (int) $i->consultancy_id, null, null, ['role' => $i->role]);

            return $user;
        });
    }

    public static function roleLabel(string $role): string
    {
        return ['consultancy_owner' => 'owner', 'consultancy_counsellor' => 'counsellor', 'consultancy_viewer' => 'viewer'][$role] ?? $role;
    }
}
