<?php

namespace App\Console\Commands;

use App\Support\Audit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Erases personal data of accounts deleted more than 30 days ago (docs/spec/02 §13, 04 §3.5 ACC-10).
 * The anonymised user row stays, so financial records (orders, credit ledger) and consent history keep their
 * references; nothing left on it identifies the person.
 */
class EraseDeletedUsers extends Command
{
    protected $signature = 'users:erase-deleted {--days=30}';

    protected $description = 'Erase personal data of accounts deleted more than N days ago';

    public function handle(): int
    {
        $ids = DB::table('users')->whereNotNull('deleted_at')->where('deleted_at', '<', now()->subDays((int) $this->option('days')))
            ->where(fn ($q) => $q->whereNotNull('phone_e164')->orWhereNotNull('email')->orWhere('first_name', '<>', 'Deleted'))->pluck('id');
        foreach ($ids as $id) {
            DB::transaction(function () use ($id) {
                DB::table('application_profiles')->where('user_id', $id)->delete();
                DB::table('social_accounts')->where('user_id', $id)->delete();
                DB::table('refresh_tokens')->where('user_id', $id)->delete();
                DB::table('personal_access_tokens')->where('tokenable_id', $id)->delete();
                DB::table('users')->where('id', $id)->update([
                    'phone_e164' => null, 'phone_verified_at' => null, 'email' => "erased-{$id}@invalid.invalid", 'email_verified_at' => null,
                    'first_name' => 'Deleted', 'last_name' => 'User', 'country_id' => null, 'mfa_secret_encrypted' => null,
                    'password_hash' => null, 'marketing_opt_in' => false, 'last_login_at' => null,
                ]);
                Audit::log('account.erased', null, 'system', 'user', $id);
            });
        }
        $this->info("Erased {$ids->count()} account(s).");

        return self::SUCCESS;
    }
}
