<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Jobs\RunCalibration;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Calibration (docs/spec/12 §8.5): golden scripted answers plus counsellor-scored answers. Counsellors (staff) score
 * each item independently, without seeing the AI's score; runs compare the current evaluator with their scores.
 */
class CalibrationController extends Controller
{
    public function items(Request $request): JsonResponse
    {
        $me = $request->user()->id;
        $rows = DB::table('calibration_items as i')->join('interview_types as it', 'it.id', '=', 'i.interview_type_id')
            ->join('interview_topics as t', 't.id', '=', 'i.topic_id')->whereNull('i.deleted_at')
            ->when($request->query('source'), fn ($q, $s) => $q->where('i.source', $s))
            ->orderBy('i.source')->orderBy('i.id')
            ->selectRaw('i.public_id, i.key, i.source, i.study_level, i.question_text, i.answer_text, i.duration_ms, i.answer_seconds_limit, i.profile_snapshot,
                i.earlier_answers, i.expected, i.notes, it.code as interview_type, t.code as topic,
                (SELECT count(*) FROM calibration_scores cs WHERE cs.item_id = i.id) AS score_count,
                (SELECT row_to_json(cs) FROM (SELECT criteria, overall, red_flags, notes FROM calibration_scores WHERE item_id = i.id AND scorer_id = ?) cs) AS my_score', [$me])
            ->get();

        return response()->json(['data' => $rows->map(fn ($r) => array_merge((array) $r, [
            'profile_snapshot' => json_decode($r->profile_snapshot, true), 'earlier_answers' => json_decode($r->earlier_answers, true),
            'expected' => json_decode($r->expected, true), 'my_score' => $r->my_score ? json_decode($r->my_score, true) : null,
        ]))->values()]);
    }

    /** A counsellor adds a real (anonymised) answer to score. No names, phone numbers or documents (rule 17). */
    public function storeItem(Request $request): JsonResponse
    {
        $data = $this->validateItem($request);
        $id = DB::table('calibration_items')->insertGetId($this->itemRow($data) + [
            'public_id' => (string) Str::ulid(), 'source' => 'counsellor_set', 'created_by' => $request->user()->id,
        ]);
        Audit::log('calibration.item_created', $request->user()->id, 'staff', 'calibration_item', $id);

        return response()->json(['data' => ['id' => DB::table('calibration_items')->where('id', $id)->value('public_id')]], 201);
    }

    public function destroyItem(Request $request, string $id): Response
    {
        $item = $this->item($id);
        DB::table('calibration_items')->where('id', $item->id)->update(['deleted_at' => now(), 'updated_by' => $request->user()->id]);

        return response()->noContent();
    }

    /** The staff member's own independent score: 0-100 per criterion and overall. */
    public function score(Request $request, string $id): JsonResponse
    {
        $keys = $this->criterionKeys();
        $data = $request->validate([
            'criteria' => ['required', 'array'],
            'criteria.*' => ['integer', 'min:0', 'max:100'],
            'overall' => ['required', 'integer', 'min:0', 'max:100'],
            'red_flags' => ['sometimes', 'array', 'max:10'],
            'red_flags.*' => ['string', 'max:60'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        if (array_diff($keys, array_keys($data['criteria'])) || array_diff(array_keys($data['criteria']), $keys)) {
            throw new ApiException(422, 'validation_failed', 'Score every rubric criterion: '.implode(', ', $keys).'.');
        }
        $item = $this->item($id);
        DB::table('calibration_scores')->updateOrInsert(['item_id' => $item->id, 'scorer_id' => $request->user()->id], [
            'criteria' => json_encode($data['criteria']), 'overall' => $data['overall'], 'red_flags' => json_encode($data['red_flags'] ?? []),
            'notes' => $data['notes'] ?? null, 'updated_at' => now(),
        ]);

        return response()->json(['data' => ['saved' => true]]);
    }

    public function runs(): JsonResponse
    {
        return response()->json(['data' => DB::table('calibration_runs')->orderByDesc('id')->limit(50)->get()
            ->map(fn ($r) => array_merge((array) $r, ['metrics' => json_decode((string) $r->metrics, true)]))->map(fn ($r) => collect($r)->except('id')->all())]);
    }

    public function startRun(Request $request): JsonResponse
    {
        $data = $request->validate(['source' => ['nullable', 'in:golden_set,counsellor_set']]);
        $rubric = DB::table('evaluation_rubrics')->where(['code' => 'uk_credibility', 'is_active' => true])->first();
        if (DB::table('calibration_runs')->whereIn('status', ['queued', 'running'])->exists()) {
            throw new ApiException(409, 'run_in_progress', 'A calibration run is already in progress.');
        }
        $id = DB::table('calibration_runs')->insertGetId(['public_id' => (string) Str::ulid(), 'source' => $data['source'] ?? null, 'status' => 'queued',
            'rubric_code' => $rubric->code, 'rubric_version' => $rubric->version, 'created_by' => $request->user()->id]);
        RunCalibration::dispatch($id);
        Audit::log('calibration.run_started', $request->user()->id, 'staff', 'calibration_run', $id);

        return response()->json(['data' => ['id' => DB::table('calibration_runs')->where('id', $id)->value('public_id')]], 202);
    }

    public function showRun(string $id): JsonResponse
    {
        $run = DB::table('calibration_runs')->where('public_id', $id)->first() ?? throw new ApiException(404, 'not_found', 'Not found.');
        $results = DB::table('calibration_run_results as r')->join('calibration_items as i', 'i.id', '=', 'r.item_id')->where('r.run_id', $run->id)
            ->orderBy('i.id')->get(['i.public_id', 'i.key', 'i.source', 'i.question_text', 'r.overall', 'r.criteria', 'r.red_flags', 'r.needs_review', 'r.error', 'r.latency_ms',
                DB::raw('(SELECT round(avg(overall)) FROM calibration_scores cs WHERE cs.item_id = i.id) AS human_overall'), 'i.expected']);

        return response()->json(['data' => array_merge(collect((array) $run)->except('id')->all(), ['metrics' => json_decode((string) $run->metrics, true),
            'results' => $results->map(fn ($r) => array_merge((array) $r, ['criteria' => json_decode((string) $r->criteria, true),
                'red_flags' => json_decode((string) $r->red_flags, true), 'expected' => json_decode((string) $r->expected, true)]))])]);
    }

    private function validateItem(Request $request): array
    {
        return $request->validate([
            'interview_type' => ['required', 'in:uk_pre_cas,uk_ukvi'],
            'study_level' => ['required', 'in:undergraduate,postgraduate'],
            'topic' => ['required', 'string', 'exists:interview_topics,code'],
            'question_text' => ['required', 'string', 'min:5', 'max:1000'],
            'answer_text' => ['required', 'string', 'min:2', 'max:10000'],
            'duration_ms' => ['required', 'integer', 'min:1000', 'max:600000'],
            'answer_seconds_limit' => ['sometimes', 'integer', 'min:10', 'max:600'],
            'profile' => ['required', 'array'],
            'earlier_answers' => ['sometimes', 'array', 'max:20'],
            'earlier_answers.*.question' => ['required', 'string', 'max:1000'],
            'earlier_answers.*.answer' => ['required', 'string', 'max:5000'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
    }

    private function itemRow(array $d): array
    {
        return ['interview_type_id' => DB::table('interview_types')->where('code', $d['interview_type'])->value('id'), 'study_level' => $d['study_level'],
            'topic_id' => DB::table('interview_topics')->where('code', $d['topic'])->value('id'), 'question_text' => trim($d['question_text']),
            'answer_text' => trim($d['answer_text']), 'duration_ms' => $d['duration_ms'], 'answer_seconds_limit' => $d['answer_seconds_limit'] ?? 120,
            'profile_snapshot' => json_encode($d['profile']), 'earlier_answers' => json_encode($d['earlier_answers'] ?? []), 'notes' => $d['notes'] ?? null];
    }

    private function item(string $id): object
    {
        return DB::table('calibration_items')->where('public_id', $id)->whereNull('deleted_at')->first() ?? throw new ApiException(404, 'not_found', 'Not found.');
    }

    /** @return list<string> */
    private function criterionKeys(): array
    {
        return array_column(json_decode((string) DB::table('evaluation_rubrics')->where(['code' => 'uk_credibility', 'is_active' => true])->value('criteria'), true), 'key');
    }
}
