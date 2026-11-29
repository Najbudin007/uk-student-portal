<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

/**
 * Students sign in by phone OTP or Google and never have a password; staff use email + password + MFA
 * (docs/spec/04 §3, 03 §5). Auth flows land in Phase 1.
 */
class User extends Authenticatable
{
    use HasApiTokens, HasRoles, SoftDeletes;

    protected $guarded = ['id'];

    /** Roles live on two guards: students on `api`, staff on `admin` (docs/spec/03 §1). */
    protected string|array $guard_name = ['api', 'admin'];

    protected $hidden = ['password_hash', 'mfa_secret_encrypted'];

    protected function casts(): array
    {
        return [
            'phone_verified_at' => 'immutable_datetime',
            'email_verified_at' => 'immutable_datetime',
            'mfa_enabled_at' => 'immutable_datetime',
            'last_login_at' => 'immutable_datetime',
            'terms_accepted_at' => 'immutable_datetime',
            'marketing_opt_in' => 'boolean',
        ];
    }

    public function getAuthPasswordName(): string
    {
        return 'password_hash';
    }

    /** @return HasMany<ApplicationProfile, $this> */
    public function applicationProfiles(): HasMany
    {
        return $this->hasMany(ApplicationProfile::class);
    }

    public function isStudent(): bool
    {
        return $this->type === 'student';
    }
}
