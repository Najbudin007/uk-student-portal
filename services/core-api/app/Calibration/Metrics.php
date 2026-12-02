<?php

namespace App\Calibration;

/**
 * Agreement between the AI and human (counsellor) scores, and golden-set checks (docs/spec/12 §8.5).
 * Pure functions, so they are easy to test.
 *
 * Targets: mean absolute difference ≤ 10 overall and ≤ 15 for every criterion; ≥ 90% of seeded red flags caught;
 * no strong answer rated "not ready"; no length bias (padding an answer must not raise its score).
 */
class Metrics
{
    public const TARGET_MAE_OVERALL = 10.0;

    public const TARGET_MAE_CRITERION = 15.0;

    public const TARGET_FLAG_RECALL = 0.9;

    /**
     * @param  list<array{item_key: string, source: string, ai: ?array{overall: int, criteria: array<string, int>, flags: list<string>}, human: ?array{overall: float, criteria: array<string, float>}, expected: array<string, mixed>, word_count: int}>  $rows
     * @return array<string, mixed>
     */
    public static function compute(array $rows, array $criterionKeys): array
    {
        $scored = array_values(array_filter($rows, fn ($r) => $r['ai'] && $r['human']));
        $overallDiffs = array_map(fn ($r) => abs($r['ai']['overall'] - $r['human']['overall']), $scored);
        $perCriterion = [];
        foreach ($criterionKeys as $k) {
            $d = [];
            foreach ($scored as $r) {
                if (isset($r['ai']['criteria'][$k], $r['human']['criteria'][$k])) {
                    $d[] = abs($r['ai']['criteria'][$k] - $r['human']['criteria'][$k]);
                }
            }
            $perCriterion[$k] = $d ? round(array_sum($d) / count($d), 1) : null;
        }
        $bandAgree = array_filter($scored, fn ($r) => self::band($r['ai']['overall']) === self::band((int) round($r['human']['overall'])));

        $golden = array_values(array_filter($rows, fn ($r) => $r['ai'] && ! empty($r['expected'])));
        $expectedFlags = 0;
        $caught = 0;
        $inRange = 0;
        $rangeCount = 0;
        $strongMarkedNotReady = [];
        foreach ($golden as $r) {
            // An expected flag may list acceptable alternatives: "sponsor_inconsistency|contradicts_earlier_answer".
            foreach ($r['expected']['red_flags'] ?? [] as $f) {
                $expectedFlags++;
                if (array_intersect(explode('|', $f), $r['ai']['flags'])) {
                    $caught++;
                }
            }
            if (isset($r['expected']['overall_min'], $r['expected']['overall_max'])) {
                $rangeCount++;
                if ($r['ai']['overall'] >= $r['expected']['overall_min'] && $r['ai']['overall'] <= $r['expected']['overall_max']) {
                    $inRange++;
                }
            }
            if (($r['expected']['band'] ?? null) === 'strong' && self::band($r['ai']['overall']) === 'not_ready') {
                $strongMarkedNotReady[] = $r['item_key'];
            }
        }
        $padding = self::paddingBias($rows);

        $maeOverall = $overallDiffs ? round(array_sum($overallDiffs) / count($overallDiffs), 1) : null;
        $flagRecall = $expectedFlags ? round($caught / $expectedFlags, 3) : null;
        $worstCriterion = array_filter($perCriterion, fn ($v) => $v !== null) ? max(array_filter($perCriterion, fn ($v) => $v !== null)) : null;

        return [
            'items' => count($rows),
            'errors' => count(array_filter($rows, fn ($r) => ! $r['ai'])),
            'human_scored_items' => count($scored),
            'mae_overall' => $maeOverall,
            'mae_by_criterion' => $perCriterion,
            'band_agreement' => $scored ? round(count($bandAgree) / count($scored), 3) : null,
            'within_10_points' => $scored ? round(count(array_filter($overallDiffs, fn ($d) => $d <= 10)) / count($scored), 3) : null,
            'golden_items' => count($golden),
            'red_flag_recall' => $flagRecall,
            'expected_range_hit_rate' => $rangeCount ? round($inRange / $rangeCount, 3) : null,
            'strong_rated_not_ready' => $strongMarkedNotReady,
            'padding_pairs' => $padding,
            'targets' => [
                'mae_overall' => ['target' => self::TARGET_MAE_OVERALL, 'met' => $maeOverall === null ? null : $maeOverall <= self::TARGET_MAE_OVERALL],
                'mae_each_criterion' => ['target' => self::TARGET_MAE_CRITERION, 'met' => $worstCriterion === null ? null : $worstCriterion <= self::TARGET_MAE_CRITERION],
                'red_flag_recall' => ['target' => self::TARGET_FLAG_RECALL, 'met' => $flagRecall === null ? null : $flagRecall >= self::TARGET_FLAG_RECALL],
                'no_strong_rated_not_ready' => ['met' => $golden ? $strongMarkedNotReady === [] : null],
                'no_length_reward' => ['met' => $padding['pairs'] ? $padding['rewarded'] === 0 : null],
            ],
        ];
    }

    /**
     * Golden pairs: the same content, once concise and once padded with filler (expected.padded_of = concise key).
     * The padded version must not score more than 3 points higher.
     *
     * @return array{pairs: int, rewarded: int, details: list<array{concise: string, padded: string, delta: int}>}
     */
    public static function paddingBias(array $rows): array
    {
        $byKey = [];
        foreach ($rows as $r) {
            $byKey[$r['item_key']] = $r;
        }
        $details = [];
        foreach ($rows as $r) {
            $of = $r['expected']['padded_of'] ?? null;
            if ($of && isset($byKey[$of]) && $r['ai'] && $byKey[$of]['ai']) {
                $details[] = ['concise' => $of, 'padded' => $r['item_key'], 'delta' => $r['ai']['overall'] - $byKey[$of]['ai']['overall']];
            }
        }

        return ['pairs' => count($details), 'rewarded' => count(array_filter($details, fn ($d) => $d['delta'] > 3)), 'details' => $details];
    }

    public static function band(int $score): string
    {
        return $score >= 75 ? 'ready' : ($score >= 55 ? 'borderline' : 'not_ready');
    }
}
