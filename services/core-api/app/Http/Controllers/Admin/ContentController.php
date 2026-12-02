<?php

namespace App\Http\Controllers\Admin;

use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Support\Audit;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Question bank workflow (docs/spec/12 §3.2, §6, §11). Staff verify sources by opening the URL and confirming the
 * publisher and wording; the database then lets questions backed by a verified source be approved for that interview
 * (rule 18). Templates are published only by staff. Every change is audit-logged.
 */
class ContentController extends Controller
{
    public function topics(): JsonResponse
    {
        return response()->json(['data' => DB::table('interview_topics')->where('is_active', true)->orderBy('display_order')->get(['code', 'label']),
            'rubrics' => DB::table('evaluation_rubrics')->orderBy('code')->orderByDesc('version')->get(['code', 'version', 'is_active'])]);
    }

    public function sources(): JsonResponse
    {
        $rows = DB::table('question_sources as s')->whereNull('s.deleted_at')
            ->leftJoin('users as u', 'u.id', '=', 's.verified_by')
            ->selectRaw("s.public_id, s.key, s.title, s.source_type, s.publisher_name, s.source_url, s.claim, s.reports_asked, s.reported_period,
                s.document_version, s.verification_status, s.verified_at, s.verification_note, u.first_name as verified_by,
                (SELECT string_agg(t.code, ',') FROM question_source_interview_types sit JOIN interview_types t ON t.id = sit.interview_type_id WHERE sit.source_id = s.id) AS interview_types,
                (SELECT count(*) FROM question_source_links l WHERE l.source_id = s.id) AS question_count")
            ->orderBy('s.verification_status')->orderBy('s.title')->get();

        return response()->json(['data' => $rows->map(fn ($r) => array_merge((array) $r, ['interview_types' => array_values(array_filter(explode(',', (string) $r->interview_types)))]))->values()]);
    }

    public function verifySource(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:verified,disputed,unverified'], 'note' => ['required', 'string', 'min:5', 'max:2000']]);
        $src = DB::table('question_sources')->where('public_id', $id)->whereNull('deleted_at')->first() ?? throw new ApiException(404, 'not_found', 'Not found.');
        $this->guard(fn () => DB::table('question_sources')->where('id', $src->id)->update([
            'verification_status' => $data['status'], 'verification_note' => $data['note'],
            'verified_at' => $data['status'] === 'verified' ? now() : null, 'verified_by' => $data['status'] === 'verified' ? $request->user()->id : null,
            'updated_by' => $request->user()->id,
        ]), 'This source needs a URL and a publisher (or, for reports, a month) before it can be verified.');
        Audit::log('question_source.'.$data['status'], $request->user()->id, 'staff', 'question_source', $src->id, $data['note'],
            ['verification_status' => $src->verification_status], ['verification_status' => $data['status']]);

        return $this->sources();
    }

    /** Counsellor input, student reports or new official guidance. Starts unverified, like every source. */
    public function storeSource(Request $request): JsonResponse
    {
        $d = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'source_type' => ['required', 'in:official_published_guidance,university_practice_question,student_reported,counsellor_contributed'],
            'publisher_name' => ['nullable', 'string', 'max:200'],
            'source_url' => ['nullable', 'url', 'max:2000'],
            'claim' => ['required', 'string', 'min:5', 'max:5000'],
            'reported_period' => ['nullable', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'interview_types' => ['required', 'array', 'min:1'],
            'interview_types.*' => ['in:uk_pre_cas,uk_ukvi'],
            'university_id' => ['nullable', 'string', 'size:26'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $report = in_array($d['source_type'], ['student_reported', 'counsellor_contributed'], true);
        $id = DB::transaction(function () use ($d, $report, $request) {
            $id = DB::table('question_sources')->insertGetId([
                'public_id' => (string) Str::ulid(), 'key' => Str::slug(Str::limit($d['title'], 60, '')).'-'.Str::lower(Str::random(6)), 'title' => $d['title'],
                'source_type' => $d['source_type'], 'publisher_name' => $d['publisher_name'] ?? null,
                'publisher_type' => $report ? ($d['source_type'] === 'student_reported' ? 'community' : 'agent') : 'university',
                'university_id' => ! empty($d['university_id']) ? DB::table('universities')->where('public_id', $d['university_id'])->value('id') : null,
                'content_kind' => 'topics', 'source_url' => $d['source_url'] ?? null, 'claim' => $d['claim'], 'reports_asked' => $report,
                'reported_period' => $d['reported_period'] ?? null, 'notes' => $d['notes'] ?? null, 'verification_status' => 'unverified',
                'created_by' => $request->user()->id, 'submitted_by_user_id' => $report ? $request->user()->id : null,
            ]);
            foreach ($d['interview_types'] as $t) {
                DB::table('question_source_interview_types')->insert(['source_id' => $id, 'interview_type_id' => DB::table('interview_types')->where('code', $t)->value('id')]);
            }

            return $id;
        });
        Audit::log('question_source.created', $request->user()->id, 'staff', 'question_source', $id);

        return $this->sources();
    }

    /** Correct an unverified source (e.g. the current URL of a page that moved). Verified sources are immutable. */
    public function updateSource(Request $request, string $id): JsonResponse
    {
        $d = $request->validate(['source_url' => ['nullable', 'url', 'max:2000'], 'publisher_name' => ['nullable', 'string', 'max:200'],
            'claim' => ['sometimes', 'string', 'min:5', 'max:5000'], 'notes' => ['nullable', 'string', 'max:2000']]);
        $src = DB::table('question_sources')->where('public_id', $id)->whereNull('deleted_at')->first() ?? throw new ApiException(404, 'not_found', 'Not found.');
        if ($src->verification_status === 'verified') {
            throw new ApiException(409, 'conflict', 'A verified source can\'t be edited. Dispute it first.');
        }
        DB::table('question_sources')->where('id', $src->id)->update($d + ['updated_by' => $request->user()->id]);
        Audit::log('question_source.edited', $request->user()->id, 'staff', 'question_source', $src->id, null, (array) $src, $d);

        return $this->sources();
    }

    public function questions(Request $request): JsonResponse
    {
        $rows = DB::table('interview_questions as q')->join('interview_question_versions as v', 'v.id', '=', 'q.current_version_id')
            ->join('interview_topics as t', 't.id', '=', 'q.topic_id')->whereNull('q.deleted_at')
            ->when($request->query('status'), fn ($w, $st) => $w->where('q.status', $st))
            ->when($request->query('topic'), fn ($w, $tp) => $w->where('t.code', $tp))
            ->when($request->query('q'), fn ($w, $s) => $w->where('v.text', 'ilike', '%'.addcslashes($s, '%_').'%'))
            ->selectRaw("q.id, q.public_id, q.key, q.status, q.difficulty, q.study_level, v.version, v.text, v.what_assessors_look_for, t.code as topic, t.label as topic_label,
                (SELECT string_agg(it.code, ',') FROM interview_question_types qt JOIN interview_types it ON it.id = qt.interview_type_id WHERE qt.question_id = q.id) AS interview_types,
                (SELECT json_agg(json_build_object('title', s.title, 'status', s.verification_status, 'match', l.match_type, 'source_text', l.source_text,
                    'types', (SELECT string_agg(it.code, ',') FROM question_source_interview_types sit JOIN interview_types it ON it.id = sit.interview_type_id WHERE sit.source_id = s.id)))
                  FROM question_source_links l JOIN question_sources s ON s.id = l.source_id WHERE l.question_id = q.id) AS sources,
                (SELECT count(*) FROM interview_session_questions sq WHERE sq.question_id = q.id) AS times_asked,
                (SELECT round(avg(f.score)) FROM interview_answer_feedback f JOIN interview_session_questions sq ON sq.id = f.session_question_id
                  JOIN interview_evaluations e ON e.id = f.evaluation_id AND e.is_current WHERE sq.question_id = q.id) AS average_score")
            ->orderBy('t.display_order')->orderBy('q.id')->limit(500)->get();

        return response()->json(['data' => $rows->map(fn ($r) => array_merge((array) $r, [
            'interview_types' => array_filter(explode(',', (string) $r->interview_types)),
            'sources' => json_decode((string) $r->sources, true) ?: [],
            'can_approve' => $this->approvable((int) $r->id),
        ]))->values()]);
    }

    /** approve | retire | in_review. Approval is refused by the database unless a verified source covers each interview. */
    public function setQuestionStatus(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:approved,retired,in_review'], 'difficulty' => ['nullable', 'integer', 'min:1', 'max:3'], 'note' => ['nullable', 'string', 'max:500']]);
        $q = DB::table('interview_questions')->where('public_id', $id)->whereNull('deleted_at')->first() ?? throw new ApiException(404, 'not_found', 'Not found.');
        $this->guard(fn () => DB::transaction(fn () => DB::statement('SET CONSTRAINTS ALL IMMEDIATE') && DB::table('interview_questions')->where('id', $q->id)->update(array_filter([
            'status' => $data['status'], 'difficulty' => $data['difficulty'] ?? $q->difficulty, 'updated_by' => $request->user()->id,
            'reviewed_by' => $data['status'] === 'approved' ? $request->user()->id : $q->reviewed_by,
            'reviewed_at' => $data['status'] === 'approved' ? now() : $q->reviewed_at,
        ], fn ($v) => $v !== null))), 'This question has no verified source for one of its interview types. Verify the source first.');
        Audit::log('question.'.$data['status'], $request->user()->id, 'staff', 'interview_question', $q->id, $data['note'] ?? null,
            ['status' => $q->status], ['status' => $data['status']]);

        return response()->json(['data' => ['status' => $data['status']]]);
    }

    /** Editing wording creates a new immutable version; past sessions keep the version they used (12 §6.1). */
    public function editQuestion(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['text' => ['required', 'string', 'min:5', 'max:500'], 'what_assessors_look_for' => ['nullable', 'string', 'max:2000']]);
        $q = DB::table('interview_questions')->where('public_id', $id)->whereNull('deleted_at')->first() ?? throw new ApiException(404, 'not_found', 'Not found.');
        $current = DB::table('interview_question_versions')->find($q->current_version_id);
        DB::transaction(function () use ($q, $current, $data, $request) {
            $vid = DB::table('interview_question_versions')->insertGetId([
                'question_id' => $q->id, 'version' => (int) $current->version + 1, 'text' => trim($data['text']), 'condition' => $current->condition,
                'what_assessors_look_for' => $data['what_assessors_look_for'] ?? $current->what_assessors_look_for, 'follow_up_hints' => $current->follow_up_hints,
                'created_by' => $request->user()->id,
            ]);
            // A changed question goes back to review before students see it.
            DB::table('interview_questions')->where('id', $q->id)->update(['current_version_id' => $vid, 'status' => 'in_review', 'updated_by' => $request->user()->id]);
        });
        Audit::log('question.edited', $request->user()->id, 'staff', 'interview_question', $q->id, null, ['text' => $current->text], ['text' => $data['text']]);

        return response()->json(['data' => ['status' => 'in_review']]);
    }

    public function templates(): JsonResponse
    {
        $rows = DB::table('interview_templates as t')->join('interview_types as it', 'it.id', '=', 't.interview_type_id')->whereNull('t.deleted_at')
            ->orderBy('it.display_order')->orderBy('t.purpose')->get(['t.public_id', 't.key', 't.name', 't.format', 't.purpose', 't.status', 't.question_count',
                't.prep_seconds', 't.answer_seconds', 't.max_follow_ups', 't.id', 't.university_id', 'it.code as interview_type']);

        return response()->json(['data' => $rows->map(function ($t) {
            $slots = DB::table('interview_template_slots as s')->join('interview_topics as tp', 'tp.id', '=', 's.topic_id')->where('s.template_id', $t->id)
                ->orderBy('s.position')->get(['tp.code as topic', 's.question_count', 's.topic_id']);
            $typeId = DB::table('interview_types')->where('code', $t->interview_type)->value('id');
            // Same eligibility as the selector: general questions, plus this university's own for a university pattern.
            $slots = $slots->map(fn ($s) => ['topic' => $s->topic, 'question_count' => (int) $s->question_count,
                'approved_pool' => DB::table('interview_questions as q')->join('interview_question_types as qt', 'qt.question_id', '=', 'q.id')
                    ->where(['q.topic_id' => $s->topic_id, 'q.status' => 'approved', 'qt.interview_type_id' => $typeId])->whereNull('q.deleted_at')
                    ->where(fn ($w) => $w->whereNull('q.university_id')->when($t->university_id, fn ($w2, $uid) => $w2->orWhere('q.university_id', $uid)))
                    ->count()]);
            $data = collect((array) $t)->except('id')->all();

            return $data + ['slots' => $slots, 'ready' => $slots->every(fn ($s) => $s['approved_pool'] >= $s['question_count'])];
        })->values()]);
    }

    public function setTemplateStatus(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:published,archived,draft']]);
        $t = DB::table('interview_templates')->where('public_id', $id)->whereNull('deleted_at')->first() ?? throw new ApiException(404, 'not_found', 'Not found.');
        if ($t->university_id) {
            throw new ApiException(409, 'use_pattern_workflow', 'University patterns are reviewed, verified and approved under Patterns.');
        }
        if ($data['status'] === 'published') {
            // A published template must be able to ask every question it promises (e.g. the 4-question free demo).
            $short = collect($this->templates()->getData(true)['data'])->firstWhere('public_id', $id)['slots'] ?? [];
            $short = array_values(array_filter($short, fn ($s) => $s['approved_pool'] < $s['question_count']));
            if ($short) {
                throw new ApiException(422, 'pool_too_small', 'Not enough approved questions for: '.implode(', ', array_column($short, 'topic')).'. Approve more questions for these topics first.', ['slots' => $short]);
            }
        }
        $this->guard(fn () => DB::table('interview_templates')->where('id', $t->id)->update(['status' => $data['status'], 'updated_by' => $request->user()->id]),
            'A university-specific template needs a verified source for its format before it can be published.');
        Audit::log('template.'.$data['status'], $request->user()->id, 'staff', 'interview_template', $t->id, null, ['status' => $t->status], ['status' => $data['status']]);

        return $this->templates();
    }

    private function approvable(int $questionId): bool
    {
        return ! DB::table('interview_question_types as qt')->where('qt.question_id', $questionId)
            ->whereNotExists(fn ($e) => $e->from('question_source_links as l')
                ->join('question_source_interview_types as sit', 'sit.source_id', '=', 'l.source_id')
                ->join('question_sources as s', 's.id', '=', 'l.source_id')
                ->whereColumn('l.question_id', 'qt.question_id')->whereColumn('sit.interview_type_id', 'qt.interview_type_id')
                ->where('s.verification_status', 'verified')->whereNull('s.deleted_at'))
            ->exists();
    }

    private function guard(callable $fn, string $message): void
    {
        try {
            $fn();
        } catch (QueryException|\PDOException $e) {
            if (str_contains($e->getMessage(), 'check_violation') || str_contains($e->getMessage(), '23514')) {
                throw new ApiException(422, 'not_allowed', $message);
            }
            throw $e;
        }
    }
}
