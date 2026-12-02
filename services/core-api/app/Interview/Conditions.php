<?php

namespace App\Interview;

/**
 * When a question applies (docs/spec/12 §6.1 `condition`). Unknown keys make the question ineligible: it is safer to
 * skip a question than to ask a student something that does not apply to them (e.g. a refusal question to someone
 * without a refusal).
 */
class Conditions
{
    public const KNOWN = ['gap_years_gte', 'gap_years_lt', 'previous_refusals', 'family_in_uk', 'plans_dependants', 'funding_source_in', 'study_level', 'has_work_experience'];

    /** @param array<string, mixed> $c @param array<string, mixed> $p */
    public static function met(array $c, array $p): bool
    {
        foreach ($c as $key => $want) {
            $ok = match ($key) {
                'gap_years_gte' => self::gapYears($p) >= (int) $want,
                'gap_years_lt' => self::gapYears($p) < (int) $want,
                'previous_refusals', 'family_in_uk', 'plans_dependants' => (bool) ($p[$key] ?? false) === (bool) $want,
                'funding_source_in' => in_array($p['funding_source'] ?? null, (array) $want, true),
                'study_level' => ($p['study_level'] ?? null) === $want,
                'has_work_experience' => (trim((string) ($p['work_experience'] ?? '')) !== '') === (bool) $want,
                default => false,
            };
            if (! $ok) {
                return false;
            }
        }

        return true;
    }

    /**
     * Whole years between finishing the last qualification (assumed mid-year) and starting the course.
     * Finished 2024, starts Sep 2025 -> 1. Finished 2024, starts Jan 2025 -> 0 (half a year).
     */
    public static function gapYears(array $p): int
    {
        $done = (int) ($p['completed_year'] ?? 0);
        $start = (int) ($p['intake_year'] ?? 0);
        if (! $done || ! $start) {
            return 0;
        }

        return max(0, $start - $done - (((int) ($p['intake_month'] ?? 9)) < 6 ? 1 : 0));
    }
}
