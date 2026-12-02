<?php

namespace App\Jobs;

use App\Ai\AiClient;
use App\Calibration\Metrics;
use App\Interview\VerifiedFacts;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

/**
 * Runs the current evaluator over the calibration set and stores AI-vs-human metrics (docs/spec/12 §8.5).
 * Uses the AI service's stateless endpoint: nothing is written to student evaluation tables.
 */
class RunCalibration implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $timeout = 3600;

    public int $tries = 1;

    public function __construct(public int $runId) {}

    public function handle(AiClient $ai): void
    {
        $run = DB::table('calibration_runs')->find($this->runId);
        DB::table('calibration_runs')->where('id', $run->id)->update(['status' => 'running', 'started_at' => now()]);
        $rubric = DB::table('evaluation_rubrics')->where(['code' => $run->rubric_code, 'version' => $run->rubric_version])->first();
        $criteria = json_decode($rubric->criteria, true);
        $items = DB::table('calibration_items as i')->join('interview_types as it', 'it.id', '=', 'i.interview_type_id')
            ->join('interview_topics as t', 't.id', '=', 'i.topic_id')->whereNull('i.deleted_at')
            ->when($run->source, fn ($q, $s) => $q->where('i.source', $s))
            ->orderBy('i.id')->get(['i.*', 'it.code as interview_type', 't.code as topic']);
        $facts = VerifiedFacts::for(null);
        $model = null;
        $prompt = null;
        foreach ($items as $item) {
            $t0 = microtime(true);
            try {
                $out = $ai->evaluateItem([
                    'interview_type' => $item->interview_type, 'study_level' => $item->study_level, 'topic' => $item->topic,
                    'question' => $item->question_text, 'answer_text' => $item->answer_text, 'duration_ms' => (int) $item->duration_ms,
                    'answer_seconds_limit' => (int) $item->answer_seconds_limit, 'profile' => json_decode($item->profile_snapshot, true),
                    'earlier_answers' => json_decode($item->earlier_answers, true) ?: [], 'verified_facts' => $facts,
                    'rubric' => ['code' => $rubric->code, 'version' => (int) $rubric->version, 'criteria' => $criteria],
                ]);
                $model ??= $out['model'] ?? null;
                $prompt ??= $out['prompt_version'] ?? null;
                DB::table('calibration_run_results')->updateOrInsert(['run_id' => $run->id, 'item_id' => $item->id], [
                    'overall' => (int) $out['score'], 'criteria' => json_encode(collect($out['criteria'])->mapWithKeys(fn ($c) => [$c['key'] => (int) $c['score']])),
                    'red_flags' => json_encode(collect($out['red_flags'] ?? [])->pluck('type')->unique()->values()), 'output' => json_encode($out),
                    'needs_review' => (bool) ($out['needs_review'] ?? false), 'error' => null, 'latency_ms' => (int) ((microtime(true) - $t0) * 1000),
                ]);
            } catch (Throwable $e) {
                DB::table('calibration_run_results')->updateOrInsert(['run_id' => $run->id, 'item_id' => $item->id],
                    ['error' => Str::limit($e->getMessage(), 290), 'latency_ms' => (int) ((microtime(true) - $t0) * 1000)]);
            }
        }
        DB::table('calibration_runs')->where('id', $run->id)->update(['status' => 'completed', 'completed_at' => now(), 'item_count' => $items->count(),
            'model' => $model, 'prompt_version' => $prompt, 'metrics' => json_encode(self::metricsFor($run->id, array_column($criteria, 'key')))]);
    }

    public function failed(Throwable $e): void
    {
        DB::table('calibration_runs')->where('id', $this->runId)->update(['status' => 'failed', 'error' => Str::limit($e->getMessage(), 290), 'completed_at' => now()]);
    }

    /** @param list<string> $keys */
    public static function metricsFor(int $runId, array $keys): array
    {
        $rows = DB::table('calibration_items as i')->leftJoin('calibration_run_results as r', fn ($j) => $j->on('r.item_id', '=', 'i.id')->where('r.run_id', $runId))
            ->whereExists(fn ($q) => $q->from('calibration_run_results')->whereColumn('item_id', 'i.id')->where('run_id', $runId))
            ->get(['i.id', 'i.public_id', 'i.key', 'i.source', 'i.expected', 'i.answer_text', 'r.overall', 'r.criteria', 'r.red_flags']);
        $human = DB::table('calibration_scores')->whereIn('item_id', $rows->pluck('id'))->get()->groupBy('item_id');

        return Metrics::compute($rows->map(function ($r) use ($human) {
            $scores = $human[$r->id] ?? collect();
            $h = null;
            if ($scores->isNotEmpty()) {
                $crit = [];
                foreach ($scores as $s) {
                    foreach (json_decode($s->criteria, true) ?: [] as $k => $v) {
                        $crit[$k][] = (int) $v;
                    }
                }
                $h = ['overall' => $scores->avg('overall'), 'criteria' => array_map(fn ($xs) => array_sum($xs) / count($xs), $crit)];
            }

            return ['item_key' => $r->key ?? $r->public_id, 'source' => $r->source,
                'ai' => $r->overall !== null ? ['overall' => (int) $r->overall, 'criteria' => json_decode((string) $r->criteria, true) ?: [], 'flags' => json_decode((string) $r->red_flags, true) ?: []] : null,
                'human' => $h, 'expected' => json_decode((string) $r->expected, true) ?: [], 'word_count' => str_word_count((string) $r->answer_text)];
        })->values()->all(), $keys);
    }
}
