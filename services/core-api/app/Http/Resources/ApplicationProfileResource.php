<?php

namespace App\Http\Resources;

use App\Models\ApplicationProfile;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin ApplicationProfile */
class ApplicationProfileResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return ['id' => $this->public_id]
            + $this->only(ApplicationProfile::FIELDS)
            + ['last_used_at' => $this->last_used_at?->toIso8601ZuluString(),
                'created_at' => $this->created_at?->toIso8601ZuluString(), 'updated_at' => $this->updated_at?->toIso8601ZuluString()];
    }
}
