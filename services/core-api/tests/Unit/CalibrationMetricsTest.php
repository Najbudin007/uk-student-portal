<?php

use App\Calibration\Metrics;

function row(string $key, ?int $ai, ?float $human, array $expected = [], array $flags = [], array $aiC = [], array $humanC = []): array
{
    return ['item_key' => $key, 'source' => 'golden_set', 'word_count' => 50, 'expected' => $expected,
        'ai' => $ai === null ? null : ['overall' => $ai, 'criteria' => $aiC, 'flags' => $flags],
        'human' => $human === null ? null : ['overall' => $human, 'criteria' => $humanC]];
}

it('computes AI-vs-counsellor agreement and checks the 12 §8.5 targets', function () {
    $m = Metrics::compute([
        row('a', 70, 64.0, [], [], ['relevance' => 80], ['relevance' => 70]),
        row('b', 50, 58.0, [], [], ['relevance' => 40], ['relevance' => 60]),
        row('c', null, 60.0),
    ], ['relevance']);
    expect($m['mae_overall'])->toBe(7.0)->and($m['mae_by_criterion']['relevance'])->toBe(15.0)->and($m['errors'])->toBe(1)
        ->and($m['targets']['mae_overall']['met'])->toBeTrue()->and($m['targets']['mae_each_criterion']['met'])->toBeTrue()
        ->and($m['band_agreement'])->toBe(0.5);
});

it('measures red-flag recall, strong answers rated not ready, and length reward', function () {
    $m = Metrics::compute([
        row('tuition', 40, null, ['red_flags' => ['tuition_mismatch'], 'band' => 'weak'], ['tuition_mismatch']),
        row('agent', 45, null, ['red_flags' => ['agent_choice', 'settlement_intent']], ['agent_choice']),
        row('strong', 52, null, ['band' => 'strong']),
        row('concise', 70, null, []),
        row('padded', 78, null, ['padded_of' => 'concise']),
    ], []);
    expect($m['red_flag_recall'])->toBe(0.667)->and($m['targets']['red_flag_recall']['met'])->toBeFalse()
        ->and($m['strong_rated_not_ready'])->toBe(['strong'])
        ->and($m['padding_pairs']['rewarded'])->toBe(1)->and($m['targets']['no_length_reward']['met'])->toBeFalse();
});
