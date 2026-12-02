<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Support\Audit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * University interview patterns (docs/spec/15 §3). A pattern is a versioned interview template:
 *   draft --submit--> in_review --verify (against linked verified sources)--> --approve--> published
 * Editing a published pattern creates a new draft version; publishing it archives the previous one, and past sessions
 * keep the snapshot they ran with. Four-eyes: the person who submits a version can't approve it (config).
 */
class PatternController extends Controller
{
    private const STAGE_TYPES = ['id_check', 'intro', 'questions', 'closing'];

    public function universities(): JsonResponse
    {
        $rows = DB::table('universities as u')->whereNull('u.deleted_at')->orderBy('u.name')
            ->selectRaw("u.public_id, u.name, u.short_name, u.city, u.website_url, u.is_active,
                (SELECT count(*) FROM interview_templates t WHERE t.university_id = u.id AND t.deleted_at IS NULL) AS versions,
                (SELECT count(*) FROM interview_templates t WHERE t.university_id = u.id AND t.status = 'published' AND t.deleted_at IS NULL) AS published,
                (SELECT count(*) FROM university_pattern_requests r WHERE r.university_id = u.id OR lower(r.university_name) = lower(u.name)) AS requests")
            ->get();

        return response()->json(['data' => $rows]);
    }

    public function storeUniversity(Request $request): JsonResponse
    {
        $d = $request->validate(['name' => ['required', 'string', 'max:200'], 'city' => ['nullable', 'string', 'max:100'], 'website_url' => ['nullable', 'url:https', 'max:300'], 'short_name' => ['nullable', 'string', 'max:60']]);
        $slug = Str::slug($d['name']);
        if (DB::table('universities')->where('slug', $slug)->exists()) {
            throw new ApiException(409, 'conflict', 'That university already exists.');
        }
        DB::table('universities')->insert(['public_id' => (string) Str::ulid(), 'name' => trim($d['name']), 'slug' => $slug, 'city' => $d['city'] ?? null,
            'website_url' => $d['website_url'] ?? null, 'short_name' => $d['short_name'] ?? null, 'country_id' => DB::table('countries')->where('iso2', 'GB')->value('id'),
            'created_by' => $request->user()->id]);
        Audit::log('university.created', $request->user()->id, 'staff', null, null, $d['name']);

        return $this->universities();
    }

    public function index(Request $request): JsonResponse
    {
        $rows = DB::table('interview_templates as t')->join('interview_types as it', 'it.id', '=', 't.interview_type_id')
            ->leftJoin('universities as u', 'u.id', '=', 't.university_id')->whereNull('t.deleted_at')
            ->when($request->query('university'), fn ($q, $uid) => $q->where('u.public_id', $uid))
            ->orderBy('u.name')->orderBy('t.family_key')->orderByDesc('t.version')
            ->get(['t.public_id', 't.family_key', 't.version', 't.name', 't.status', 't.verification_status', 't.interaction_style', 't.format', 't.purpose',
                't.question_count', 't.submitted_at', 't.approved_at', 't.updated_at', 'it.code as interview_type', 'u.name as university', 'u.public_id as university_id']);

        return response()->json(['data' => $rows]);
    }

    public function show(string $id): JsonResponse
    {
        return response()->json(['data' => $this->present($this->find($id))]);
    }

    /** New pattern (a new family) for a university, as a draft. */
    public function store(Request $request): JsonResponse
    {
        $d = $this->validatePattern($request, creating: true);
        $university = DB::table('universities')->where('public_id', $d['university_id'])->first() ?? throw new ApiException(422, 'validation_failed', 'Unknown university.');
        $family = Str::slug($university->slug.'-'.$d['interview_type'].'-'.Str::random(4));
        $id = DB::transaction(function () use ($d, $university, $family, $request) {
            $id = DB::table('interview_templates')->insertGetId($this->row($d) + [
                'public_id' => (string) Str::ulid(), 'family_key' => $family, 'version' => 1, 'status' => 'draft', 'verification_status' => 'unverified',
                'university_id' => $university->id, 'interview_type_id' => DB::table('interview_types')->where('code', $d['interview_type'])->value('id'),
                'purpose' => 'full', 'prefer_university_questions' => true, 'created_by' => $request->user()->id, 'updated_by' => $request->user()->id,
            ]);
            $this->saveSlots($id, $d['slots']);

            return $id;
        });
        Audit::log('pattern.created', $request->user()->id, 'staff', 'interview_template', $id);

        return response()->json(['data' => $this->present($this->find(DB::table('interview_templates')->where('id', $id)->value('public_id')))], 201);
    }

    /** Edit a draft in place; editing a published or in-review version creates the next draft version instead. */
    public function update(Request $request, string $id): JsonResponse
    {
        $t = $this->find($id);
        $d = $this->validatePattern($request, creating: false);
        $result = DB::transaction(function () use ($t, $d, $request) {
            if ($t->status === 'draft') {
                DB::table('interview_templates')->where('id', $t->id)->update($this->row($d) + ['updated_by' => $request->user()->id,
                    'verification_status' => 'unverified', 'verified_at' => null, 'verified_by' => null]);
                $this->saveSlots($t->id, $d['slots']);

                return $t->id;
            }
            $next = (int) DB::table('interview_templates')->where('family_key', $t->family_key)->max('version') + 1;
            $copy = (array) $t;
            foreach (['id', 'public_id', 'key', 'status', 'version', 'created_at', 'updated_at', 'submitted_by', 'submitted_at', 'approved_by', 'approved_at', 'verified_at', 'verified_by'] as $k) {
                unset($copy[$k]);
            }
            $newId = DB::table('interview_templates')->insertGetId(array_merge($copy, $this->row($d), [
                'public_id' => (string) Str::ulid(), 'version' => $next, 'status' => 'draft', 'supersedes_id' => $t->id,
                'verification_status' => 'unverified', 'created_by' => $request->user()->id, 'updated_by' => $request->user()->id,
            ]));
            $this->saveSlots($newId, $d['slots']);
            foreach (DB::table('interview_template_sources')->where('template_id', $t->id)->get() as $s) {
                DB::table('interview_template_sources')->insert(['template_id' => $newId, 'source_id' => $s->source_id, 'supports' => $s->supports]);
            }

            return $newId;
        });
        Audit::log('pattern.edited', $request->user()->id, 'staff', 'interview_template', $result, $d['change_note'] ?? null);

        return response()->json(['data' => $this->present($this->find(DB::table('interview_templates')->where('id', $result)->value('public_id')))]);
    }

    public function linkSource(Request $request, string $id): JsonResponse
    {
        $d = $request->validate(['source_id' => ['required', 'string', 'size:26'], 'supports' => ['nullable', 'string', 'max:300'], 'remove' => ['sometimes', 'boolean']]);
        $t = $this->find($id);
        $this->assertDraft($t);
        $src = DB::table('question_sources')->where('public_id', $d['source_id'])->whereNull('deleted_at')->first() ?? throw new ApiException(404, 'not_found', 'Source not found.');
        if ($d['remove'] ?? false) {
            DB::table('interview_template_sources')->where(['template_id' => $t->id, 'source_id' => $src->id])->delete();
        } else {
            DB::table('interview_template_sources')->updateOrInsert(['template_id' => $t->id, 'source_id' => $src->id], ['supports' => $d['supports'] ?? null]);
        }

        return response()->json(['data' => $this->present($this->find($id))]);
    }

    public function submit(Request $request, string $id): JsonResponse
    {
        $t = $this->find($id);
        $this->assertDraft($t);
        DB::table('interview_templates')->where('id', $t->id)->update(['status' => 'in_review', 'submitted_by' => $request->user()->id, 'submitted_at' => now()]);
        Audit::log('pattern.submitted', $request->user()->id, 'staff', 'interview_template', $t->id);

        return response()->json(['data' => $this->present($this->find($id))]);
    }

    /**
     * A reviewer confirms the pattern matches its sources. Needs at least one linked VERIFIED source of an allowed kind
     * (official guidance, student report or counsellor input) for this interview type.
     */
    public function verify(Request $request, string $id): JsonResponse
    {
        $d = $request->validate(['note' => ['required', 'string', 'min:5', 'max:1000']]);
        $t = $this->find($id);
        if ($t->status !== 'in_review') {
            throw new ApiException(409, 'conflict', 'Submit the pattern for review first.');
        }
        $verified = DB::table('interview_template_sources as ts')->join('question_sources as s', 's.id', '=', 'ts.source_id')
            ->join('question_source_interview_types as sit', fn ($j) => $j->on('sit.source_id', '=', 's.id')->where('sit.interview_type_id', $t->interview_type_id))
            ->where('ts.template_id', $t->id)->where('s.verification_status', 'verified')->whereNull('s.deleted_at')
            ->whereIn('s.source_type', ['official_published_guidance', 'student_reported', 'counsellor_contributed'])
            ->orderByRaw("s.source_type = 'official_published_guidance' DESC")->first(['s.source_url', 's.public_id']);
        if (! $verified) {
            throw new ApiException(422, 'not_allowed', 'Link at least one verified source for this interview (official guidance, a student report or counsellor input) before verifying the pattern.');
        }
        DB::table('interview_templates')->where('id', $t->id)->update(['verification_status' => 'verified', 'verified_at' => now(), 'verified_by' => $request->user()->id,
            // Counsellor input has no URL: the pattern then cites the verified source record itself.
            'source_url' => $t->source_url ?? $verified->source_url ?? "source:{$verified->public_id}"]);
        Audit::log('pattern.verified', $request->user()->id, 'staff', 'interview_template', $t->id, $d['note']);

        return response()->json(['data' => $this->present($this->find($id))]);
    }

    /** Approve and publish: archives the previously published version of the same pattern, atomically. */
    public function approve(Request $request, string $id): JsonResponse
    {
        $d = $request->validate(['note' => ['nullable', 'string', 'max:1000']]);
        $t = $this->find($id);
        if ($t->status !== 'in_review' || $t->verification_status !== 'verified') {
            throw new ApiException(409, 'conflict', 'Only a verified pattern in review can be approved.');
        }
        if (config('interview.patterns.require_second_reviewer') && (int) $t->submitted_by === (int) $request->user()->id) {
            throw new ApiException(403, 'second_reviewer_required', 'Another staff member must approve a pattern you submitted.');
        }
        $short = collect(app(ContentController::class)->templates()->getData(true)['data'])->firstWhere('public_id', $id)['slots'] ?? [];
        $short = array_values(array_filter($short, fn ($s) => $s['approved_pool'] < $s['question_count']));
        if ($short) {
            throw new ApiException(422, 'pool_too_small', 'Not enough approved questions for: '.implode(', ', array_column($short, 'topic')).'.', ['slots' => $short]);
        }
        DB::transaction(function () use ($t, $request) {
            DB::table('interview_templates')->where('family_key', $t->family_key)->where('status', 'published')->update(['status' => 'archived', 'key' => null]);
            DB::table('interview_templates')->where('id', $t->id)->update(['status' => 'published', 'approved_by' => $request->user()->id, 'approved_at' => now(), 'key' => $t->family_key]);
        });
        Audit::log('pattern.published', $request->user()->id, 'staff', 'interview_template', $t->id, $d['note'] ?? null);

        return response()->json(['data' => $this->present($this->find($id))]);
    }

    public function archive(Request $request, string $id): JsonResponse
    {
        $t = $this->find($id);
        DB::table('interview_templates')->where('id', $t->id)->update(['status' => 'archived', 'key' => null]);
        Audit::log('pattern.archived', $request->user()->id, 'staff', 'interview_template', $t->id);

        return response()->json(['data' => $this->present($this->find($id))]);
    }

    /* ---------- student requests ---------- */

    public function requests(): JsonResponse
    {
        $rows = DB::table('university_pattern_requests as r')->leftJoin('universities as u', 'u.id', '=', 'r.university_id')
            ->orderByRaw("r.status = 'open' DESC")->orderByDesc('r.created_at')->limit(300)
            ->get(['r.public_id', 'r.university_name', 'u.name as matched_university', 'r.interview_kind', 'r.notes', 'r.status', 'r.response_note', 'r.created_at']);
        $demand = $rows->groupBy(fn ($r) => mb_strtolower($r->matched_university ?? $r->university_name))->map->count();

        return response()->json(['data' => $rows->map(fn ($r) => (array) $r + ['demand' => $demand[mb_strtolower($r->matched_university ?? $r->university_name)]])]);
    }

    public function resolveRequest(Request $request, string $id): JsonResponse
    {
        $d = $request->validate(['status' => ['required', 'in:in_progress,available,declined'], 'response_note' => ['nullable', 'string', 'max:500']]);
        $updated = DB::table('university_pattern_requests')->where('public_id', $id)->update(['status' => $d['status'], 'response_note' => $d['response_note'] ?? null,
            'resolved_by' => $request->user()->id, 'resolved_at' => in_array($d['status'], ['available', 'declined'], true) ? now() : null]);
        if (! $updated) {
            throw new ApiException(404, 'not_found', 'Not found.');
        }

        return $this->requests();
    }

    /* ---------- helpers ---------- */

    private function validatePattern(Request $request, bool $creating): array
    {
        return $request->validate([
            'university_id' => [$creating ? 'required' : 'prohibited', 'string', 'size:26'],
            'interview_type' => [$creating ? 'required' : 'prohibited', 'in:uk_pre_cas,uk_ukvi'],
            'name' => ['required', 'string', 'max:160'],
            'interaction_style' => ['required', 'in:ai_recorded,ai_live,human_simulation'],
            'platform' => ['nullable', 'string', 'max:60'],
            'prep_seconds' => ['required', 'integer', 'min:0', 'max:300'],
            'answer_seconds' => ['required', 'integer', 'min:10', 'max:600'],
            'max_follow_ups' => ['required', 'integer', 'min:0', 'max:10'],
            'id_check' => ['required', 'boolean'],
            'shuffle_after_intro' => ['required', 'boolean'],
            'expected_minutes' => ['nullable', 'integer', 'min:1', 'max:120'],
            'stages' => ['required', 'array', 'min:1', 'max:8'],
            'stages.*.type' => ['required', 'in:'.implode(',', self::STAGE_TYPES)],
            'stages.*.text' => ['nullable', 'string', 'max:600'],
            'presentation' => ['required', 'array'],
            'presentation.show_question_text' => ['required', 'boolean'],
            'presentation.show_timer' => ['required', 'boolean'],
            'presentation.acknowledgements' => ['required', 'boolean'],
            'interviewer' => ['required', 'array'],
            'interviewer.name' => ['required', 'string', 'max:80'],
            'interviewer.role' => ['required', 'string', 'max:120'],
            'interviewer.tone' => ['nullable', 'string', 'max:200'],
            'slots' => ['required', 'array', 'min:1', 'max:20'],
            'slots.*.topic' => ['required', 'string', 'exists:interview_topics,code'],
            'slots.*.question_count' => ['required', 'integer', 'min:1', 'max:5'],
            'rubric' => ['nullable', 'string', 'regex:/^[a-z_]+:\d+$/'],
            'report_format' => ['required', 'in:full,summary'],
            'guidance_summary' => ['nullable', 'string', 'max:3000'],
            'assumptions' => ['nullable', 'array', 'max:20'],
            'assumptions.*.field' => ['required', 'string', 'max:80'],
            'assumptions.*.value' => ['required', 'string', 'max:120'],
            'assumptions.*.note' => ['nullable', 'string', 'max:300'],
            'change_note' => ['nullable', 'string', 'max:500'],
        ]);
    }

    /** @return array<string, mixed> */
    private function row(array $d): array
    {
        $style = $d['interaction_style'];
        $stages = $d['stages'];
        if (count(array_filter($stages, fn ($s) => $s['type'] === 'questions')) !== 1) {
            throw new ApiException(422, 'validation_failed', 'A pattern needs exactly one questions stage.');
        }
        if (! $d['id_check']) {
            $stages = array_values(array_filter($stages, fn ($s) => $s['type'] !== 'id_check'));
        }
        $rubricId = null;
        if (! empty($d['rubric'])) {
            [$code, $version] = explode(':', $d['rubric']);
            $rubricId = DB::table('evaluation_rubrics')->where(['code' => $code, 'version' => (int) $version])->value('id') ?? throw new ApiException(422, 'validation_failed', 'Unknown rubric.');
        }

        return [
            'name' => trim($d['name']), 'interaction_style' => $style, 'format' => $style === 'ai_recorded' ? 'recorded' : 'live', 'platform' => $d['platform'] ?? null,
            'prep_seconds' => $d['prep_seconds'], 'answer_seconds' => $d['answer_seconds'], 'max_follow_ups' => $style === 'ai_recorded' ? 0 : $d['max_follow_ups'],
            'id_check' => $d['id_check'], 'shuffle_after_intro' => $d['shuffle_after_intro'], 'expected_minutes' => $d['expected_minutes'] ?? null,
            'stages' => json_encode($stages), 'presentation' => json_encode($d['presentation']), 'interviewer' => json_encode($d['interviewer']),
            'question_count' => array_sum(array_column($d['slots'], 'question_count')), 'report_format' => $d['report_format'],
            'rubric_id' => $rubricId ?? DB::table('evaluation_rubrics')->where(['code' => 'uk_credibility', 'is_active' => true])->value('id'),
            'guidance_summary' => $d['guidance_summary'] ?? null, 'assumptions' => json_encode($d['assumptions'] ?? []), 'change_note' => $d['change_note'] ?? null,
        ];
    }

    private function saveSlots(int $templateId, array $slots): void
    {
        DB::table('interview_template_slots')->where('template_id', $templateId)->delete();
        foreach (array_values($slots) as $i => $s) {
            DB::table('interview_template_slots')->insert(['template_id' => $templateId, 'position' => $i + 1,
                'topic_id' => DB::table('interview_topics')->where('code', $s['topic'])->value('id'), 'question_count' => $s['question_count']]);
        }
    }

    private function assertDraft(object $t): void
    {
        if ($t->status !== 'draft') {
            throw new ApiException(409, 'conflict', 'Only a draft can be changed this way. Edit it to create a new draft version.');
        }
    }

    private function find(string $id): object
    {
        return DB::table('interview_templates')->where('public_id', $id)->whereNull('deleted_at')->first() ?? throw new ApiException(404, 'not_found', 'Not found.');
    }

    /** @return array<string, mixed> */
    private function present(object $t): array
    {
        $slots = DB::table('interview_template_slots as s')->join('interview_topics as tp', 'tp.id', '=', 's.topic_id')->where('s.template_id', $t->id)
            ->orderBy('s.position')->get(['tp.code as topic', 's.question_count']);
        $sources = DB::table('interview_template_sources as ts')->join('question_sources as s', 's.id', '=', 'ts.source_id')->where('ts.template_id', $t->id)
            ->get(['s.public_id', 's.title', 's.source_type', 's.publisher_name', 's.source_url', 's.claim', 's.notes', 's.verification_status', 'ts.supports']);
        $rubric = DB::table('evaluation_rubrics')->where('id', $t->rubric_id)->first(['code', 'version']);
        $who = fn ($id) => $id ? DB::table('users')->where('id', $id)->selectRaw("first_name || ' ' || last_name AS n")->value('n') : null;

        return [
            'id' => $t->public_id, 'family_key' => $t->family_key, 'version' => (int) $t->version, 'status' => $t->status, 'verification_status' => $t->verification_status,
            'name' => $t->name, 'interview_type' => DB::table('interview_types')->where('id', $t->interview_type_id)->value('code'),
            'university' => $t->university_id ? DB::table('universities')->where('id', $t->university_id)->first(['public_id', 'name']) : null,
            'interaction_style' => $t->interaction_style, 'format' => $t->format, 'platform' => $t->platform, 'prep_seconds' => (int) $t->prep_seconds,
            'answer_seconds' => (int) $t->answer_seconds, 'max_follow_ups' => (int) $t->max_follow_ups, 'id_check' => (bool) $t->id_check,
            'shuffle_after_intro' => (bool) $t->shuffle_after_intro, 'expected_minutes' => $t->expected_minutes, 'question_count' => (int) $t->question_count,
            'stages' => json_decode($t->stages, true), 'presentation' => json_decode($t->presentation, true), 'interviewer' => json_decode($t->interviewer, true),
            'slots' => $slots, 'rubric' => $rubric ? "{$rubric->code}:{$rubric->version}" : null, 'report_format' => $t->report_format,
            'guidance_summary' => $t->guidance_summary, 'assumptions' => json_decode($t->assumptions, true), 'change_note' => $t->change_note,
            'sources' => $sources, 'submitted_by' => $who($t->submitted_by), 'submitted_at' => $t->submitted_at, 'verified_by' => $who($t->verified_by),
            'verified_at' => $t->verified_at, 'approved_by' => $who($t->approved_by), 'approved_at' => $t->approved_at,
            'versions' => DB::table('interview_templates')->where('family_key', $t->family_key)->orderByDesc('version')->get(['public_id', 'version', 'status', 'updated_at']),
        ];
    }
}
