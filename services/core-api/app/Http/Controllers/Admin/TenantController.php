<?php

namespace App\Http\Controllers\Admin;

use App\Billing\Revenue;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Partner\Memberships;
use App\Partner\TeamInvites;
use App\Support\Audit;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Tenants (consultancies) for platform staff (docs/spec/11 §3, §9; docs/spec/15 §2). A super admin sees every tenant,
 * every student of every tenant, and revenue. Status changes are kept as an append-only history.
 */
class TenantController extends Controller
{
    public function __construct(private Revenue $revenue) {}

    public function index(Request $request): JsonResponse
    {
        $rows = DB::table('consultancies as c')->whereNull('c.deleted_at')
            ->when($request->query('status'), fn ($q, $s) => $q->where('c.status', $s))
            ->when(trim((string) $request->query('q')), fn ($q, $s) => $q->where('c.name', 'ilike', '%'.addcslashes($s, '%_').'%'))
            ->orderBy('c.name')
            ->selectRaw("c.public_id AS id, c.name, c.city, c.status, c.invite_code, c.contact_name, c.contact_email, c.created_at,
                (SELECT count(*) FROM student_consultancy_links l WHERE l.consultancy_id = c.id AND l.status = 'active') AS active_students,
                (SELECT count(*) FROM interview_sessions s WHERE s.consultancy_id = c.id AND s.first_question_shown_at IS NOT NULL) AS interviews,
                (SELECT COALESCE(sum(o.total_minor), 0) FROM orders o WHERE o.consultancy_id = c.id AND o.status = 'paid') AS revenue_minor")
            ->get();

        return response()->json(['data' => $rows]);
    }

    public function store(Request $request): JsonResponse
    {
        $d = $this->validated($request, creating: true);
        $id = DB::transaction(function () use ($d, $request) {
            $id = DB::table('consultancies')->insertGetId($d + [
                'public_id' => (string) Str::ulid(), 'slug' => $this->slug($d['name']), 'invite_code' => $this->code(),
                'country_id' => DB::table('countries')->where('iso2', 'NP')->value('id') ?? DB::table('countries')->where('iso2', 'GB')->value('id'),
                'status' => 'under_review', 'created_by' => $request->user()->id, 'updated_by' => $request->user()->id,
            ]);
            DB::table('consultancy_status_events')->insert(['consultancy_id' => $id, 'from_status' => null, 'to_status' => 'under_review', 'actor_id' => $request->user()->id, 'reason' => 'Created by staff']);

            return $id;
        });
        Audit::log('consultancy.created', $request->user()->id, 'staff', 'consultancy', $id);

        return $this->show($request, DB::table('consultancies')->where('id', $id)->value('public_id'))->setStatusCode(201);
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $c = $this->find($id);
        $students = DB::table('student_consultancy_links as l')->join('users as u', 'u.id', '=', 'l.student_id')->where('l.consultancy_id', $c->id)
            ->orderByRaw("l.status = 'active' DESC")->orderByDesc('l.started_at')->limit(500)
            ->get(['u.public_id AS id', 'u.first_name', 'u.last_name', 'u.status AS account_status', 'l.status', 'l.share_history', 'l.share_recordings',
                'l.started_at', 'l.ended_at', 'l.source',
                DB::raw('(SELECT count(*) FROM interview_sessions s WHERE s.user_id = u.id AND s.first_question_shown_at IS NOT NULL AND s.deleted_at IS NULL) AS interviews'),
                DB::raw('(SELECT e.overall_score FROM interview_evaluations e JOIN interview_sessions s ON s.id = e.session_id WHERE s.user_id = u.id AND e.is_current ORDER BY e.completed_at DESC LIMIT 1) AS latest_score')]);
        $from = CarbonImmutable::parse($request->query('from', now()->subDays(30)->startOfDay()));
        $to = CarbonImmutable::parse($request->query('to', now()));
        Audit::log('consultancy.viewed', $request->user()->id, 'staff', 'consultancy', $c->id);

        return response()->json(['data' => array_merge((array) collect((array) $c)->except(['id', 'country_id', 'created_by', 'updated_by', 'approved_by', 'deleted_at'])->all(), [
            'id' => $c->public_id, 'students' => $students, 'revenue' => $this->revenue->summary($from, $to, $c->id),
            'revenue_all_time_minor' => (int) DB::table('orders')->where(['consultancy_id' => $c->id, 'status' => 'paid'])->sum('total_minor'),
            'team' => DB::table('consultancy_members as cm')->join('users as u', 'u.id', '=', 'cm.user_id')->where(['cm.consultancy_id' => $c->id, 'cm.status' => 'active'])
                ->orderBy('cm.role')->get(['cm.public_id as id', 'cm.role', 'u.first_name', 'u.last_name', 'u.email', 'u.last_login_at', 'u.mfa_enabled_at', 'cm.created_at']),
            'team_invites' => DB::table('consultancy_team_invites')->where('consultancy_id', $c->id)->whereNull('accepted_at')->whereNull('revoked_at')
                ->where('expires_at', '>', now())->orderByDesc('created_at')->get(['public_id as id', 'email', 'role', 'expires_at', 'created_at']),
            'history' => DB::table('consultancy_status_events as e')->leftJoin('users as u', 'u.id', '=', 'e.actor_id')->where('e.consultancy_id', $c->id)
                ->orderByDesc('e.created_at')->get(['e.from_status', 'e.to_status', 'e.reason', 'e.created_at', 'u.first_name']),
        ])]);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $c = $this->find($id);
        $d = $this->validated($request, creating: false);
        DB::table('consultancies')->where('id', $c->id)->update($d + ['updated_by' => $request->user()->id]);
        Audit::log('consultancy.updated', $request->user()->id, 'staff', 'consultancy', $c->id, null, null, $d);

        return $this->show($request, $id);
    }

    /** approve | suspend | reject | under_review. Suspension stops new joins; students keep their history and credits (rule 10). */
    public function setStatus(Request $request, string $id): JsonResponse
    {
        $d = $request->validate(['status' => ['required', 'in:approved,suspended,rejected,under_review'], 'reason' => ['required', 'string', 'min:3', 'max:500']]);
        $c = $this->find($id);
        if ($c->status === $d['status']) {
            throw new ApiException(409, 'conflict', 'The consultancy already has this status.');
        }
        DB::transaction(function () use ($c, $d, $request) {
            DB::table('consultancies')->where('id', $c->id)->update(['status' => $d['status'], 'status_reason' => $d['reason'], 'updated_by' => $request->user()->id]
                + ($d['status'] === 'approved' ? ['approved_by' => $request->user()->id, 'approved_at' => now()] : []));
            DB::table('consultancy_status_events')->insert(['consultancy_id' => $c->id, 'from_status' => $c->status, 'to_status' => $d['status'],
                'reason' => $d['reason'], 'actor_id' => $request->user()->id]);
        });
        Audit::log("consultancy.{$d['status']}", $request->user()->id, 'staff', 'consultancy', $c->id, $d['reason'], ['status' => $c->status], ['status' => $d['status']]);

        return $this->show($request, $id);
    }

    /** New invite code (e.g. the old one leaked). Students already linked stay linked. */
    public function regenerateCode(Request $request, string $id): JsonResponse
    {
        $c = $this->find($id);
        DB::table('consultancies')->where('id', $c->id)->update(['invite_code' => $this->code(), 'updated_by' => $request->user()->id]);
        Audit::log('consultancy.invite_code_rotated', $request->user()->id, 'staff', 'consultancy', $c->id);

        return $this->show($request, $id);
    }

    /**
     * Invite someone to the consultancy portal: usually the consultancy's first owner (11 §3.2). The link is
     * returned once, so staff can pass it on if email is slow; only its hash is stored.
     */
    public function inviteMember(Request $request, string $id, TeamInvites $invites): JsonResponse
    {
        $c = $this->find($id);
        $d = $request->validate(['email' => ['required', 'email', 'max:191'], 'role' => ['sometimes', 'in:'.implode(',', Memberships::ROLES)]]);
        ['invite' => $i, 'url' => $url] = $invites->create((int) $c->id, $d['email'], $d['role'] ?? 'consultancy_owner', (int) $request->user()->id, 'staff');

        return response()->json(['data' => ['id' => $i->public_id, 'email' => $i->email, 'role' => $i->role, 'expires_at' => $i->expires_at, 'url' => $url]], 201);
    }

    public function revokeInvite(Request $request, string $id, string $invite): JsonResponse
    {
        $c = $this->find($id);
        $n = DB::table('consultancy_team_invites')->where(['consultancy_id' => $c->id, 'public_id' => $invite])->whereNull('accepted_at')->whereNull('revoked_at')
            ->update(['revoked_at' => now(), 'updated_by' => $request->user()->id]);
        if ($n !== 1) {
            throw new ApiException(404, 'not_found', 'Not found.');
        }
        Audit::log('consultancy.team_invite_revoked', $request->user()->id, 'staff', 'consultancy', $c->id);

        return $this->show($request, $id);
    }

    /** Platform-wide revenue (super admin and finance). */
    public function revenue(Request $request): JsonResponse
    {
        $d = $request->validate(['from' => ['nullable', 'date'], 'to' => ['nullable', 'date'], 'consultancy' => ['nullable', 'string', 'size:26']]);
        $from = CarbonImmutable::parse($d['from'] ?? now()->subDays(30)->startOfDay())->startOfDay();
        $to = CarbonImmutable::parse($d['to'] ?? now())->endOfDay();
        $cid = ! empty($d['consultancy']) ? $this->find($d['consultancy'])->id : null;

        return response()->json(['data' => $this->revenue->summary($from, $to, $cid)]);
    }

    private function validated(Request $request, bool $creating): array
    {
        return $request->validate([
            'name' => [$creating ? 'required' : 'sometimes', 'string', 'max:200'],
            'legal_name' => ['nullable', 'string', 'max:200'],
            'registration_number' => ['nullable', 'string', 'max:60'],
            'contact_name' => ['nullable', 'string', 'max:160'],
            'contact_email' => ['nullable', 'email', 'max:191'],
            'contact_phone' => ['nullable', 'string', 'max:32'],
            'city' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:3000'],
        ]);
    }

    private function find(string $id): object
    {
        return DB::table('consultancies')->where('public_id', $id)->whereNull('deleted_at')->first() ?? throw new ApiException(404, 'not_found', 'Not found.');
    }

    private function slug(string $name): string
    {
        $base = Str::slug($name) ?: 'consultancy';
        $slug = $base;
        for ($i = 2; DB::table('consultancies')->where('slug', $slug)->exists(); $i++) {
            $slug = "{$base}-{$i}";
        }

        return $slug;
    }

    /** 8 characters, no lookalikes (0/O, 1/I). */
    private function code(): string
    {
        do {
            $code = substr(str_shuffle(str_repeat('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 4)), 0, 8);
        } while (DB::table('consultancies')->where('invite_code', $code)->exists());

        return $code;
    }
}
