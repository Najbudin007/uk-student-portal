<?php

namespace App\Interview;

/** Fills question placeholders from the application profile. Returns null if a placeholder has no value (skip the question). */
class Placeholders
{
    /** @param array<string, mixed> $p */
    public static function fill(string $text, array $p): ?string
    {
        $money = fn ($minor) => $minor === null ? null : (($p['currency'] ?? 'GBP') === 'GBP' ? '£' : ($p['currency'].' ')).number_format(((int) $minor) / 100);
        $values = [
            'university' => $p['university_name'] ?? null,
            'course' => $p['course_name'] ?? null,
            'city' => $p['city'] ?? null,
            'tuition' => $money($p['tuition_minor'] ?? null),
            'sponsor_relation' => $p['sponsor_relation'] ?? null,
            'prev_qual' => $p['previous_qualification'] ?? null,
            'completed_year' => isset($p['completed_year']) ? (string) $p['completed_year'] : null,
        ];
        $missing = false;
        $out = preg_replace_callback('/\{([a-z_]+)\}/', function ($m) use ($values, &$missing) {
            $v = $values[$m[1]] ?? null;
            if ($v === null || trim((string) $v) === '') {
                $missing = true;

                return $m[0];
            }

            return (string) $v;
        }, $text);

        return $missing ? null : $out;
    }
}
