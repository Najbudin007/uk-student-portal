<?php

namespace App\Http\Resources;

use App\Models\ApplicationProfile;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\DB;

/** @mixin ApplicationProfile */
class ApplicationProfileResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return ['id' => $this->public_id]
            + $this->only(ApplicationProfile::FIELDS)
            + ['university' => $this->university_id ? DB::table('universities')->where('id', $this->university_id)->first(['public_id as id', 'name']) : null]
            + ['last_used_at' => $this->last_used_at?->toIso8601ZuluString(),
                'created_at' => $this->created_at?->toIso8601ZuluString(), 'updated_at' => $this->updated_at?->toIso8601ZuluString()];
    }
}
