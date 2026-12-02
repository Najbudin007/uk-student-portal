<?php

namespace App\Partner;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Which consultancies a partner user may act for: active membership at an approved, not-deleted consultancy.
 * Called before a request's tenant is set (row-level security would otherwise hide other memberships).
 */
final class Memberships
{
    public const ROLES = ['consultancy_owner', 'consultancy_counsellor', 'consultancy_viewer'];

    /** @return Collection<int, object> member id, role, consultancy id/public_id/name/status */
    public function of(int $userId, bool $approvedOnly = true): Collection
    {
        return DB::table('consultancy_members as m')->join('consultancies as c', 'c.id', '=', 'm.consultancy_id')
            ->where(['m.user_id' => $userId, 'm.status' => 'active'])->whereNull('c.deleted_at')
            ->when($approvedOnly, fn ($q) => $q->where('c.status', 'approved'))
            ->orderBy('c.name')
            ->get(['m.id as member_id', 'm.public_id as member_public_id', 'm.role', 'c.id as consultancy_id', 'c.public_id as consultancy_public_id',
                'c.name as consultancy_name', 'c.status as consultancy_status', 'c.logo_path']);
    }

    public function find(int $userId, int $consultancyId): ?object
    {
        return $this->of($userId, approvedOnly: false)->firstWhere('consultancy_id', $consultancyId);
    }

    /** Point row-level security at this tenant for the rest of the request ('' clears it). */
    public static function scopeTo(?int $consultancyId): void
    {
        DB::select("SELECT set_config('app.consultancy_id', ?, false)", [$consultancyId ? (string) $consultancyId : '']);
    }
}
