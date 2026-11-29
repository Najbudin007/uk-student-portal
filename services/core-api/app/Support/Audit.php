<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/** Append-only audit trail (docs/spec/03 §6): staff sign-ins, money and credit changes, approvals, consents. */
final class Audit
{
    /** @param array<string, mixed>|null $before @param array<string, mixed>|null $after */
    public static function log(string $action, ?int $actorId, string $actorType, ?string $subjectType = null, ?int $subjectId = null,
        ?string $reason = null, ?array $before = null, ?array $after = null): void
    {
        $r = request();
        DB::table('audit_logs')->insert([
            'actor_id' => $actorId, 'actor_type' => $actorType, 'action' => $action, 'subject_type' => $subjectType, 'subject_id' => $subjectId,
            'reason' => $reason, 'before' => $before ? json_encode($before) : null, 'after' => $after ? json_encode($after) : null,
            'ip' => $r?->ip(), 'user_agent' => $r ? substr((string) $r->userAgent(), 0, 500) : null, 'request_id' => $r?->attributes->get('request_id'),
        ]);
    }
}
