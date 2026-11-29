<?php

namespace App\Http\Resources;

use App\Auth\PhoneNumbers;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\DB;

/** The signed-in student. Never exposes the internal id or the full phone number. @mixin User */
class UserResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $country = $this->country_id ? DB::table('countries')->where('id', $this->country_id)->first(['iso2', 'name']) : null;

        return [
            'id' => $this->public_id,
            'type' => $this->type,
            'first_name' => $this->first_name,
            'last_name' => $this->last_name,
            'email' => $this->email,
            'phone_masked' => PhoneNumbers::mask($this->phone_e164),
            'country' => $country ? ['iso2' => $country->iso2, 'name' => $country->name] : null,
            'timezone' => $this->timezone,
            'marketing_opt_in' => (bool) $this->marketing_opt_in,
            'sign_in_methods' => array_values(array_filter([
                $this->phone_verified_at ? 'phone' : null,
                DB::table('social_accounts')->where(['user_id' => $this->id, 'provider' => 'google'])->exists() ? 'google' : null,
            ])),
            'created_at' => $this->created_at?->toIso8601ZuluString(),
        ];
    }
}
