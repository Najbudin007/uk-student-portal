<?php

namespace App\Http\Controllers;

use App\Exceptions\ApiException;
use App\Http\Requests\ApplicationProfileRequest;
use App\Http\Resources\ApplicationProfileResource;
use App\Models\ApplicationProfile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Str;

/** A student's own application profiles. Another student's id is always 404 (rule 10). */
class ApplicationProfileController extends Controller
{
    public const MAX_PER_STUDENT = 20;

    public function index(Request $request): AnonymousResourceCollection
    {
        return ApplicationProfileResource::collection(
            $request->user()->applicationProfiles()->orderByDesc('updated_at')->limit(self::MAX_PER_STUDENT)->get()
        );
    }

    public function store(ApplicationProfileRequest $request): JsonResponse
    {
        $user = $request->user();
        if ($user->applicationProfiles()->count() >= self::MAX_PER_STUDENT) {
            throw new ApiException(422, 'profile_limit', 'You can keep up to '.self::MAX_PER_STUDENT.' application profiles. Delete one to add another.');
        }
        $profile = new ApplicationProfile($this->clean($request->validated()));
        $profile->forceFill(['public_id' => (string) Str::ulid(), 'user_id' => $user->id])->save();

        return (new ApplicationProfileResource($profile->refresh()))->response()->setStatusCode(201);
    }

    public function show(Request $request, string $id): ApplicationProfileResource
    {
        return new ApplicationProfileResource($this->find($request, $id));
    }

    public function update(ApplicationProfileRequest $request, string $id): ApplicationProfileResource
    {
        $profile = $this->find($request, $id);
        $profile->fill($this->clean($request->validated()))->save();

        return new ApplicationProfileResource($profile->refresh());
    }

    public function destroy(Request $request, string $id): Response
    {
        $this->find($request, $id)->delete();

        return response()->noContent();
    }

    private function find(Request $request, string $id): ApplicationProfile
    {
        return $request->user()->applicationProfiles()->where('public_id', $id)->firstOrFail();
    }

    /** @param array<string, mixed> $data @return array<string, mixed> */
    private function clean(array $data): array
    {
        foreach ($data as $k => $v) {
            if (is_string($v)) {
                $data[$k] = trim($v) === '' ? null : trim($v);
            }
        }
        $data['modules'] = array_values(array_filter(array_map('trim', $data['modules'] ?? []), 'strlen'));
        if (! $data['previous_refusals']) {
            $data['refusal_details'] = null;
        }

        return $data;
    }
}
