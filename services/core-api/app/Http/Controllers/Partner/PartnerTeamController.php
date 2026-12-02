<?php

namespace App\Http\Controllers\Partner;

use App\Auth\TokenService;
use App\Exceptions\ApiException;
use App\Http\Controllers\ConsultancyLinkController;
use App\Http\Controllers\Controller;
use App\Partner\Memberships;
use App\Partner\TeamInvites;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Team, student invites and branding for the active consultancy (11 §8). Owners manage; everyone on the team can
 * see the team and the invite link. Partner users can never change approval status or pricing (11 §3.1).
 */
class PartnerTeamController extends Controller
{
    public function team(Request $request): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $members = DB::table('consultancy_members as cm')->join('users as u', 'u.id', '=', 'cm.user_id')
            ->where(['cm.consultancy_id' => $m->consultancy_id, 'cm.status' => 'active'])->orderByRaw("cm.role = 'consultancy_owner' DESC")->orderBy('u.first_name')
            ->get(['cm.public_id as id', 'cm.role', 'cm.created_at as joined_at', 'u.first_name', 'u.last_name', 'u.email', 'u.last_login_at',
                DB::raw("(SELECT count(*) FROM student_consultancy_links l WHERE l.assigned_member_id = cm.id AND l.status = 'active') AS assigned_students")]);
        $owner = $m->role === 'consultancy_owner';
        $invites = $owner ? DB::table('consultancy_team_invites')->where('consultancy_id', $m->consultancy_id)->whereNull('accepted_at')->whereNull('revoked_at')
            ->where('expires_at', '>', now())->orderByDesc('created_at')->get(['public_id as id', 'email', 'role', 'expires_at', 'created_at']) : [];

        return response()->json(['data' => ['members' => $members, 'invites' => $invites, 'can_manage' => $owner, 'me' => $m->member_public_id]]);
    }

    public function invite(Request $request, TeamInvites $invites): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $d = $request->validate(['email' => ['required', 'email', 'max:191'], 'role' => ['required', 'in:'.implode(',', Memberships::ROLES)]]);
        ['invite' => $i, 'url' => $url] = $invites->create((int) $m->consultancy_id, $d['email'], $d['role'], (int) $request->user()->id, 'partner');

        // The link is shown once so the owner can also send it themselves (email delivery may be delayed).
        return response()->json(['data' => ['id' => $i->public_id, 'email' => $i->email, 'role' => $i->role, 'expires_at' => $i->expires_at, 'url' => $url]], 201);
    }

    public function revokeInvite(Request $request, string $invite): Response
    {
        $m = $request->attributes->get('partner');
        $n = DB::table('consultancy_team_invites')->where(['consultancy_id' => $m->consultancy_id, 'public_id' => $invite])->whereNull('accepted_at')->whereNull('revoked_at')
            ->update(['revoked_at' => now(), 'updated_by' => $request->user()->id]);
        if ($n !== 1) {
            throw new ApiException(404, 'not_found', 'Not found.');
        }
        Audit::log('consultancy.team_invite_revoked', $request->user()->id, 'partner', 'consultancy', (int) $m->consultancy_id);

        return response()->noContent();
    }

    public function updateMember(Request $request, string $member): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $d = $request->validate(['role' => ['required', 'in:'.implode(',', Memberships::ROLES)]]);
        $t = $this->member($m, $member);
        if ($t->role === 'consultancy_owner' && $d['role'] !== 'consultancy_owner') {
            $this->keepAnOwner($m, $t);
        }
        DB::transaction(function () use ($t, $d, $request) {
            DB::table('consultancy_members')->where('id', $t->id)->update(['role' => $d['role'], 'updated_by' => $request->user()->id]);
            if ($d['role'] === 'consultancy_viewer') {   // viewers see no individual students
                DB::table('student_consultancy_links')->where('assigned_member_id', $t->id)->update(['assigned_member_id' => null]);
            }
        });
        Audit::log('consultancy.team_role_changed', $request->user()->id, 'partner', 'consultancy', (int) $m->consultancy_id, null, ['role' => $t->role], ['role' => $d['role'], 'member' => $member]);

        return $this->team($request);
    }

    /** Remove from the team: their students become unassigned and their portal sessions for this consultancy end. */
    public function removeMember(Request $request, string $member, TokenService $tokens): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $t = $this->member($m, $member);
        if ($t->role === 'consultancy_owner') {
            $this->keepAnOwner($m, $t);
        }
        DB::transaction(function () use ($t, $m, $request, $tokens) {
            DB::table('consultancy_members')->where('id', $t->id)->update(['status' => 'removed', 'removed_at' => now(), 'updated_by' => $request->user()->id]);
            DB::table('student_consultancy_links')->where('assigned_member_id', $t->id)->update(['assigned_member_id' => null]);
            $families = DB::table('refresh_tokens')->where(['user_id' => $t->user_id, 'consultancy_id' => $m->consultancy_id])->whereNull('revoked_at')->pluck('family_id');
            foreach ($families->unique() as $f) {
                $tokens->revokeFamily($f);
            }
        });
        Audit::log('consultancy.team_member_removed', $request->user()->id, 'partner', 'consultancy', (int) $m->consultancy_id, null, null, ['member' => $member]);

        return $this->team($request);
    }

    /** The consultancy's student invite: code, link (QR is drawn by the portal) and how many joined. */
    public function studentInvite(Request $request): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $c = DB::table('consultancies')->where('id', $m->consultancy_id)->first(['invite_code']);
        $links = DB::table('student_consultancy_links')->where('consultancy_id', $m->consultancy_id);

        return response()->json(['data' => [
            'code' => $c->invite_code, 'url' => config('partner.student_web_url').'/join/'.$c->invite_code,
            'joined_total' => (clone $links)->count(), 'active' => (clone $links)->where('status', 'active')->count(),
            'joined_30d' => (clone $links)->where('started_at', '>=', now()->subDays(30))->count(),
            'left_total' => (clone $links)->where('status', 'ended')->count(),
            'shared' => ConsultancyLinkController::SHARED_BY_DEFAULT,
            'can_rotate' => $m->role === 'consultancy_owner',
        ]]);
    }

    /** New code (e.g. the old one was posted publicly). Students already linked stay linked. */
    public function rotateCode(Request $request): JsonResponse
    {
        $m = $request->attributes->get('partner');
        do {
            $code = substr(str_shuffle(str_repeat('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 4)), 0, 8);
        } while (DB::table('consultancies')->where('invite_code', $code)->exists());
        DB::table('consultancies')->where('id', $m->consultancy_id)->update(['invite_code' => $code, 'updated_by' => $request->user()->id]);
        Audit::log('consultancy.invite_code_rotated', $request->user()->id, 'partner', 'consultancy', (int) $m->consultancy_id);

        return $this->studentInvite($request);
    }

    /**
     * D-11 branding: a logo shown to this consultancy's students as "In partnership with …". Sent as a data URL
     * (PNG, JPEG or WebP, ≤ 300 KB); the bytes are checked, not the claimed type.
     */
    public function uploadLogo(Request $request): JsonResponse
    {
        $m = $request->attributes->get('partner');
        $d = $request->validate(['image' => ['required', 'string', 'max:'.(int) ceil(config('partner.logo_max_bytes') * 1.4) + 100]]);
        if (! preg_match('#^data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$#', $d['image'], $mm)) {
            throw new ApiException(422, 'validation_failed', 'Upload a PNG, JPEG or WebP image.');
        }
        $bytes = base64_decode($mm[2], true);
        $info = $bytes !== false ? @getimagesizefromstring($bytes) : false;
        $ext = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp'][$info['mime'] ?? ''] ?? null;
        if (! $ext || strlen($bytes) > config('partner.logo_max_bytes')) {
            throw new ApiException(422, 'validation_failed', 'Upload a PNG, JPEG or WebP image of 300 KB or less.');
        }
        if ($info[0] > 2000 || $info[1] > 2000 || $info[0] < 32 || $info[1] < 32) {
            throw new ApiException(422, 'validation_failed', 'The logo should be between 32 and 2000 pixels on each side.');
        }
        $disk = Storage::disk(config('partner.logo_disk'));
        $old = DB::table('consultancies')->where('id', $m->consultancy_id)->value('logo_path');
        $path = 'branding/'.$m->consultancy_public_id.'-'.substr(hash('sha256', $bytes), 0, 12).'.'.$ext;
        $disk->put($path, $bytes);
        DB::table('consultancies')->where('id', $m->consultancy_id)->update(['logo_path' => $path, 'updated_by' => $request->user()->id]);
        if ($old && $old !== $path) {
            $disk->delete($old);
        }
        Audit::log('consultancy.logo_updated', $request->user()->id, 'partner', 'consultancy', (int) $m->consultancy_id);

        return response()->json(['data' => ['logo_url' => ConsultancyLinkController::logoUrl($m->consultancy_public_id, $path)]]);
    }

    public function deleteLogo(Request $request): Response
    {
        $m = $request->attributes->get('partner');
        $old = DB::table('consultancies')->where('id', $m->consultancy_id)->value('logo_path');
        DB::table('consultancies')->where('id', $m->consultancy_id)->update(['logo_path' => null, 'updated_by' => $request->user()->id]);
        if ($old) {
            Storage::disk(config('partner.logo_disk'))->delete($old);
        }
        Audit::log('consultancy.logo_removed', $request->user()->id, 'partner', 'consultancy', (int) $m->consultancy_id);

        return response()->noContent();
    }

    private function member(object $m, string $publicId): object
    {
        return DB::table('consultancy_members')->where(['consultancy_id' => $m->consultancy_id, 'public_id' => $publicId, 'status' => 'active'])->first()
            ?? throw new ApiException(404, 'not_found', 'Not found.');
    }

    private function keepAnOwner(object $m, object $leaving): void
    {
        $owners = DB::table('consultancy_members')->where(['consultancy_id' => $m->consultancy_id, 'status' => 'active', 'role' => 'consultancy_owner'])
            ->where('id', '!=', $leaving->id)->count();
        if ($owners === 0) {
            throw new ApiException(409, 'last_owner', 'A consultancy needs at least one owner. Make someone else an owner first.');
        }
    }
}
