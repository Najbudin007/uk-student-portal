<?php

namespace App\Http\Controllers;

use App\Http\Resources\UserResource;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class MeController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json(['data' => new UserResource($request->user())]);
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'first_name' => ['sometimes', 'string', 'max:100'],
            'last_name' => ['sometimes', 'string', 'max:100'],
            'country_iso2' => ['sometimes', 'string', 'size:2', Rule::exists('countries', 'iso2')],
            'timezone' => ['sometimes', 'timezone:all'],
            'marketing_opt_in' => ['sometimes', 'boolean'],
        ]);
        $user = $request->user();
        if (isset($data['country_iso2'])) {
            $data['country_id'] = DB::table('countries')->where('iso2', $data['country_iso2'])->value('id');
            unset($data['country_iso2']);
        }
        if (array_key_exists('marketing_opt_in', $data) && $data['marketing_opt_in'] !== (bool) $user->marketing_opt_in) {
            DB::table('consents')->insert(['user_id' => $user->id, 'type' => 'marketing', 'version' => config('legal.privacy_version'),
                'granted' => $data['marketing_opt_in'], 'ip' => $request->ip()]);
        }
        $user->forceFill($data)->save();

        return response()->json(['data' => new UserResource($user->fresh())]);
    }

    /** Interview credits: the free demo and paid interviews (docs/spec/12 §10). */
    public function credits(Request $request): JsonResponse
    {
        $balances = DB::table('credit_balances')->where('user_id', $request->user()->id)->pluck('balance', 'credit_type');

        return response()->json(['data' => [
            'demo' => (int) ($balances['demo'] ?? 0),
            'interview' => (int) ($balances['interview'] ?? 0),
            'free_demo_used' => DB::table('credit_ledger')->where(['user_id' => $request->user()->id, 'credit_type' => 'demo'])->where('delta', '<', 0)->exists(),
        ]]);
    }
}
