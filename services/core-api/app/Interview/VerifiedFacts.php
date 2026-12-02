<?php

namespace App\Interview;

use Illuminate\Support\Facades\DB;

/**
 * Facts the evaluator may rely on, each with its source and verification date (rule 4): only what staff have verified
 * in destination_settings, plus the university's directory record. Course facts are NOT verified in the MVP (the
 * directory is future work), so they reach the evaluator only as the student's own declaration, used for
 * consistency, never as truth.
 */
class VerifiedFacts
{
    /** @return array{facts: list<array<string, string>>, university: ?array<string, mixed>} */
    public static function for(?int $universityId): array
    {
        $gb = DB::table('countries')->where('iso2', 'GB')->value('id');
        $guidance = json_decode((string) DB::table('destination_settings')->where('country_id', $gb)->value('living_cost_guidance'), true) ?: [];
        $facts = [];
        foreach ($guidance['ukvi_maintenance'] ?? [] as $region => $f) {
            $facts[] = ['key' => "ukvi_maintenance_{$region}", 'label' => 'UKVI maintenance funds per month ('.str_replace('_', ' ', $region).')',
                'value' => '£'.number_format($f['amount_minor'] / 100).' per month, up to '.$f['max_months'].' months',
                'source_url' => $f['source_url'], 'verified_at' => $f['verified_at']];
        }
        $university = $universityId ? DB::table('universities')->where('id', $universityId)->where('is_active', true)->first(['name', 'city', 'website_url']) : null;

        return ['facts' => $facts, 'university' => $university ? (array) $university : null];
    }
}
