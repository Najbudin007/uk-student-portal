<?php

namespace App\Billing;

use App\Exceptions\ApiException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * The credit ledger (docs/spec/12 §10, 13 §4.4). Every change is an appended row; the database triggers keep
 * credit_balances in step, stop overspending and check that demo credits pay only for demo sessions.
 */
class Credits
{
    /** @return array{demo: int, interview: int} */
    public function balances(int $userId): array
    {
        $b = DB::table('credit_balances')->where('user_id', $userId)->pluck('balance', 'credit_type');

        return ['demo' => (int) ($b['demo'] ?? 0), 'interview' => (int) ($b['interview'] ?? 0)];
    }

    public static function typeFor(string $templatePurpose): string
    {
        return $templatePurpose === 'demo' ? 'demo' : 'interview';
    }

    /** True if the student holds a live (unexpired, not fully used) lot of this type. */
    public function hasLiveCredit(int $userId, string $type): bool
    {
        return $this->oldestLiveLot($userId, $type) !== null;
    }

    /**
     * Consume one credit for a session, inside the caller's transaction (12 §10.3: when the first question is shown).
     * Idempotent per session. Throws 402 when there is nothing to spend.
     */
    public function consumeForSession(int $userId, int $sessionId, string $type): int
    {
        $existing = DB::table('credit_ledger')->where(['session_id' => $sessionId, 'reason' => 'session_start'])->value('id');
        if ($existing) {
            return (int) $existing;
        }
        $lot = $this->oldestLiveLot($userId, $type, lock: true);
        if (! $lot) {
            throw self::paymentRequired($type);
        }

        return (int) DB::table('credit_ledger')->insertGetId([
            'public_id' => (string) Str::ulid(), 'user_id' => $userId, 'credit_type' => $type, 'delta' => -1,
            'reason' => 'session_start', 'lot_id' => $lot, 'session_id' => $sessionId,
            'idempotency_key' => "session_start:{$sessionId}",
        ]);
    }

    /**
     * Give the credit back when a session fails because of us (12 §10.3, M-12). Applied at most once per session
     * (unique index + idempotency key). The refund is a new lot with the same expiry as the one it came from.
     */
    public function refundSession(int $sessionId, string $note): bool
    {
        return DB::transaction(function () use ($sessionId, $note) {
            $start = DB::table('credit_ledger')->where(['session_id' => $sessionId, 'reason' => 'session_start'])->first();
            if (! $start || DB::table('credit_ledger')->where(['session_id' => $sessionId, 'reason' => 'session_refund'])->exists()) {
                return false;
            }
            $expires = DB::table('credit_ledger')->where('id', $start->lot_id)->value('expires_at');
            DB::table('credit_ledger')->insert([
                'public_id' => (string) Str::ulid(), 'user_id' => $start->user_id, 'credit_type' => $start->credit_type, 'delta' => 1,
                'reason' => 'session_refund', 'session_id' => $sessionId, 'note' => Str::limit($note, 290),
                'expires_at' => $expires && now()->lt($expires) ? $expires : now()->addMonths(12),
                'idempotency_key' => "session_refund:{$sessionId}",
            ]);

            return true;
        });
    }

    /** Staff adjustment with a mandatory reason (12 §11). Positive grants a new lot; negative draws from live lots. */
    public function adjust(int $userId, string $type, int $delta, int $staffId, string $note): void
    {
        if ($delta === 0 || trim($note) === '') {
            throw new ApiException(422, 'validation_failed', 'Give a non-zero amount and a reason.');
        }
        DB::transaction(function () use ($userId, $type, $delta, $staffId, $note) {
            if ($delta > 0) {
                DB::table('credit_ledger')->insert([
                    'public_id' => (string) Str::ulid(), 'user_id' => $userId, 'credit_type' => $type, 'delta' => $delta,
                    'reason' => 'admin_adjustment', 'adjusted_by' => $staffId, 'note' => Str::limit($note, 290),
                    'expires_at' => now()->addMonths(12), 'idempotency_key' => 'adjust:'.Str::ulid(),
                ]);

                return;
            }
            for ($i = 0; $i < -$delta; $i++) {
                $lot = $this->oldestLiveLot($userId, $type, lock: true);
                if (! $lot) {
                    throw new ApiException(422, 'insufficient_credits', 'The student does not have that many credits to remove.');
                }
                DB::table('credit_ledger')->insert([
                    'public_id' => (string) Str::ulid(), 'user_id' => $userId, 'credit_type' => $type, 'delta' => -1,
                    'reason' => 'admin_adjustment', 'lot_id' => $lot, 'adjusted_by' => $staffId, 'note' => Str::limit($note, 290),
                    'idempotency_key' => 'adjust:'.Str::ulid(),
                ]);
            }
        });
    }

    public static function paymentRequired(string $type): ApiException
    {
        return $type === 'demo'
            ? new ApiException(402, 'payment_required', 'You have already used your free demo. Buy an interview credit to practise again.', ['credit_type' => 'interview'])
            : new ApiException(402, 'payment_required', 'You need an interview credit to start this interview.', ['credit_type' => 'interview']);
    }

    private function oldestLiveLot(int $userId, string $type, bool $lock = false): ?int
    {
        $q = DB::table('credit_ledger as lot')
            ->where(['lot.user_id' => $userId, 'lot.credit_type' => $type])
            ->where('lot.delta', '>', 0)
            ->where(fn ($q) => $q->whereNull('lot.expires_at')->orWhere('lot.expires_at', '>', now()))
            ->whereRaw('lot.delta + COALESCE((SELECT sum(d.delta) FROM credit_ledger d WHERE d.lot_id = lot.id), 0) > 0')
            ->orderByRaw('lot.expires_at NULLS LAST')->orderBy('lot.id');
        if ($lock) {
            $q->lockForUpdate();
        }

        return ($id = $q->value('lot.id')) ? (int) $id : null;
    }
}
