<?php

use App\Ai\AiClient;
use App\Jobs\RunCalibration;
use Database\Seeders\CalibrationGoldenSetSeeder;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;

it('loads the golden set idempotently, with planted red flags and padded pairs', function () {
    $n = DB::table('calibration_items')->where('source', 'golden_set')->count();
    $this->seed(CalibrationGoldenSetSeeder::class);
    expect(DB::table('calibration_items')->where('source', 'golden_set')->count())->toBe($n)->and($n)->toBeGreaterThanOrEqual(16)
        ->and(DB::table('calibration_items')->where('expected', 'like', '%padded_of%')->count())->toBe(2)
        ->and(DB::table('calibration_scores')->count())->toBe(0);   // human scores are never seeded
});

it('lets counsellors score every criterion and runs the evaluator against their scores', function () {
    config(['services.ai.url' => 'http://ai.test', 'services.ai.token' => 't']);
    [, $token] = staffWithToken(['super_admin']);
    $item = DB::table('calibration_items')->where('key', 'pg-tuition-mismatch')->first();
    $criteria = ['relevance' => 60, 'knowledge' => 20, 'specificity' => 40, 'consistency' => 10, 'structure' => 55, 'communication' => 75, 'delivery' => 40];
    $this->withToken($token)->postJson("/api/v1/admin/calibration/items/{$item->public_id}/score", ['criteria' => ['relevance' => 60], 'overall' => 40])
        ->assertStatus(422);
    $this->withToken($token)->postJson("/api/v1/admin/calibration/items/{$item->public_id}/score", ['criteria' => $criteria, 'overall' => 35])->assertOk();

    Queue::fake();
    $runId = $this->withToken($token)->postJson('/api/v1/admin/calibration/runs', ['source' => 'golden_set'])->assertStatus(202)->json('data.id');
    Http::fake(['ai.test/v1/evaluate/answer' => fn (Request $r) => Http::response([
        'score' => str_contains($r['answer_text'], '15,000') ? 30 : 80, 'model' => 'claude-opus-5-5', 'prompt_version' => 'p1',
        'criteria' => collect($criteria)->map(fn ($v, $k) => ['key' => $k, 'score' => $v])->values()->all(),
        'red_flags' => str_contains($r['answer_text'], '15,000') ? [['type' => 'tuition_mismatch']] : [], 'needs_review' => false,
    ])]);
    (new RunCalibration(DB::table('calibration_runs')->where('public_id', $runId)->value('id')))->handle(app(AiClient::class));

    $run = $this->withToken($token)->getJson("/api/v1/admin/calibration/runs/{$runId}")->assertOk()->json('data');
    expect($run['status'])->toBe('completed')->and($run['model'])->toBe('claude-opus-5-5')
        ->and($run['metrics']['human_scored_items'])->toBe(1)->and($run['metrics']['mae_overall'])->toEqual(5)
        ->and($run['metrics']['padding_pairs']['pairs'])->toBe(2)
        ->and($run['metrics']['red_flag_recall'])->toBeGreaterThan(0.0);
});
