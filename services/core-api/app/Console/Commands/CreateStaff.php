<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\Audit;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Spatie\Permission\Models\Role;

/** Staff accounts are created by an operator, never by self sign-up. MFA is enrolled on first sign-in. */
class CreateStaff extends Command
{
    protected $signature = 'staff:create {email} {--first=} {--last=} {--role=* : super_admin, content_manager, support_staff, finance_admin}';

    protected $description = 'Create a staff account (prompts for the password)';

    public function handle(): int
    {
        $roles = $this->option('role') ?: ['content_manager'];
        $data = [
            'email' => strtolower((string) $this->argument('email')),
            'first' => $this->option('first') ?: $this->ask('First name'),
            'last' => $this->option('last') ?: $this->ask('Last name'),
            'password' => $this->secret('Password (at least 12 characters)'),
            'roles' => $roles,
        ];
        $v = Validator::make($data, [
            'email' => ['required', 'email', 'unique:users,email'],
            'first' => ['required', 'string', 'max:100'], 'last' => ['required', 'string', 'max:100'],
            'password' => ['required', Password::min(12)->uncompromised()],   // breached-password check (docs/spec/03 §5)
            'roles' => ['array'], 'roles.*' => ['exists:roles,name'],
        ]);
        if ($v->fails()) {
            foreach ($v->errors()->all() as $e) {
                $this->error($e);
            }

            return self::FAILURE;
        }
        $user = DB::transaction(function () use ($data, $roles) {
            $u = User::query()->forceCreate([
                'public_id' => (string) Str::ulid(), 'type' => 'staff', 'status' => 'active', 'email' => $data['email'],
                'email_verified_at' => now(), 'password_hash' => Hash::make($data['password']), 'first_name' => $data['first'],
                'last_name' => $data['last'], 'terms_accepted_at' => now(), 'privacy_version' => config('legal.privacy_version'),
            ]);
            foreach ($roles as $r) {
                $u->assignRole(Role::findByName($r, 'admin'));
            }
            Audit::log('staff.created', null, 'system', 'user', $u->id, 'created with artisan staff:create', null, ['roles' => $roles]);

            return $u;
        });
        $this->info("Created {$user->email} (".implode(', ', $roles).'). They enrol an authenticator app on first sign-in.');

        return self::SUCCESS;
    }
}
