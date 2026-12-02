<?php

namespace App\Interview;

use Illuminate\Support\Facades\DB;

/**
 * Builds the student report from stored, validated data only (docs/spec/12 §8.3): the current evaluation, per-answer
 * feedback with evidence, transcripts, and any staff correction (evaluation_reviews, latest wins). Nothing here is
 * generated; if there is no completed evaluation, the report says where the pipeline is instead.
 */
class ReportBuilder
{
    public const LOW_CONFIDENCE_NOTE = 'The transcript of this answer may be inaccurate (the audio was hard to transcribe). It has been flagged for our team to check, and it did not lower your English communication score.';

    public function build(object $session, bool $forStaff = false): array
    {
        $template = json_decode($session->template_snapshot, true);
        $context = json_decode($session->context_snapshot, true);
        // Report format comes from the pattern; the free demo is always a summary (12 §8.3).
        $isDemo = ($template['purpose'] ?? 'full') === 'demo' || ($template['report_format'] ?? 'full') === 'summary';
        $type = DB::table('interview_types')->where('id', $session->interview_type_id)->first(['code', 'name']);

        $base = [
            'session_id' => $session->public_id,
            'status' => $session->status,
            'pipeline' => $this->pipeline($session),
            'interview' => ['type' => $type->code, 'type_name' => $type->name, 'template' => $template['name'] ?? null, 'format' => $session->format,
                'university' => $template['university'] ?? null, 'interaction_style' => $template['interaction_style'] ?? null, 'pattern_version' => $template['version'] ?? null,
                'mode' => $session->mode, 'purpose' => $template['purpose'] ?? 'full'],
            'application' => ['university' => $context['profile']['university_name'] ?? null, 'course' => $context['profile']['course_name'] ?? null,
                'study_level' => $context['profile']['study_level'] ?? null],
            'started_at' => $session->first_question_shown_at, 'ended_at' => $session->ended_at, 'end_reason' => $session->end_reason,
            'tab_leave_count' => (int) $session->tab_leave_count,
            'flagged_for_review_at' => $session->flagged_for_review_at,
            'is_demo' => $isDemo,
            'evaluation' => null,
            'questions' => [],
        ];

        $eval = DB::table('interview_evaluations')->where(['session_id' => $session->id, 'is_current' => true])->first();
        $questions = $this->questions($session, $eval, $forStaff);
        if (! $eval) {
            $base['questions'] = $isDemo && ! $forStaff ? [] : $questions;

            return $base;
        }
        $review = DB::table('evaluation_reviews')->where('evaluation_id', $eval->id)->where(fn ($q) => $forStaff ? $q : $q->where('visible_to_student', true))
            ->orderByDesc('created_at')->first();
        $criteria = json_decode($eval->criteria_scores, true) ?: [];
        if ($review && $review->criteria_overrides) {
            $over = json_decode($review->criteria_overrides, true) ?: [];
            foreach ($criteria as &$c) {
                if (isset($over[$c['key']])) {
                    $c['ai_score'] = $c['score'];
                    $c['score'] = (int) $over[$c['key']];
                    $c['reviewed'] = true;
                }
            }
            unset($c);
        }
        $overall = $review && $review->overall_score_override !== null ? (int) $review->overall_score_override : (int) $eval->overall_score;
        $readiness = $review && $review->overall_score_override !== null ? self::band($overall, json_decode($eval->scoring_snapshot, true) ?: []) : $eval->readiness;
        $strengths = json_decode($eval->strengths, true) ?: [];
        $improvements = json_decode($eval->improvements, true) ?: [];

        $evaluation = [
            'overall_score' => $overall, 'readiness' => $readiness, 'summary' => $eval->summary,
            'strengths' => $strengths, 'improvements' => $improvements,
            'engine' => $eval->engine, 'model' => $eval->model, 'prompt_version' => $eval->prompt_version,
            'rubric' => ['code' => $eval->rubric_code, 'version' => (int) $eval->rubric_version],
            'transcription' => ['provider' => $eval->transcription_provider, 'model' => $eval->transcription_model],
            'completed_at' => $eval->completed_at,
            'reviewed_by_team' => (bool) $review,
            'review_comment' => $review?->comment,
            'needs_review' => (bool) $eval->needs_review && ! ($review && $review->resolves_review),
        ];
        if ($isDemo && ! $forStaff) {
            // Free demo: basic score and short summary only (12 §8.3, M-3).
            $evaluation['strengths'] = array_slice($strengths, 0, 2);
            $evaluation['improvements'] = array_slice($improvements, 0, 2);
            $base['evaluation'] = $evaluation;

            return $base;
        }
        $positions = collect($questions)->pluck('position', 'session_question_id');
        $evaluation += [
            'criteria' => $criteria,
            'red_flags' => array_map(fn ($f) => $f + ['position' => $positions[$f['session_question_id'] ?? 0] ?? null], json_decode($eval->red_flags, true) ?: []),
            'prep_plan' => json_decode($eval->prep_plan, true) ?: [],
            'recommended_questions' => $this->recommended($eval),
            'confidence' => $eval->confidence !== null ? (float) $eval->confidence : null,
        ];
        if ($forStaff) {
            $evaluation += ['ai_overall_score' => (int) $eval->overall_score, 'review_reasons' => $this->pgArray($eval->review_reasons),
                'scoring_snapshot' => json_decode($eval->scoring_snapshot, true), 'evaluation_id' => $eval->public_id,
                'reviews' => DB::table('evaluation_reviews as r')->join('users as u', 'u.id', '=', 'r.reviewer_id')->where('r.evaluation_id', $eval->id)
                    ->orderByDesc('r.created_at')->get(['r.created_at', 'r.reason', 'r.comment', 'r.overall_score_override', 'r.criteria_overrides', 'r.answer_overrides', 'u.first_name', 'u.last_name'])
                    ->map(fn ($r) => array_merge((array) $r, ['criteria_overrides' => json_decode((string) $r->criteria_overrides, true), 'answer_overrides' => json_decode((string) $r->answer_overrides, true)]))->all()];
        }
        if ($review && $review->answer_overrides) {
            foreach (json_decode($review->answer_overrides, true) ?: [] as $o) {
                foreach ($questions as &$q) {
                    if ($q['session_question_id'] === (int) $o['session_question_id'] && $q['feedback']) {
                        $q['feedback']['ai_score'] = $q['feedback']['score'];
                        $q['feedback']['score'] = (int) $o['score'];
                        $q['feedback']['review_comment'] = $o['comment'] ?? null;
                        $q['feedback']['reviewed'] = true;
                    }
                }
                unset($q);
            }
        }
        $base['evaluation'] = $evaluation;
        $base['questions'] = $questions;

        return $base;
    }

    /** Readiness band from the score, with the same thresholds the AI service used (stored in the scoring snapshot). */
    public static function band(int $score, array $snapshot): string
    {
        $ready = (int) ($snapshot['bands']['ready'] ?? 75);
        $borderline = (int) ($snapshot['bands']['borderline'] ?? 55);

        return $score >= $ready ? 'ready' : ($score >= $borderline ? 'borderline' : 'not_ready');
    }

    private function pipeline(object $s): array
    {
        $graded = DB::table('interview_answers as a')->join('interview_session_questions as sq', 'sq.id', '=', 'a.session_question_id')
            ->where(['sq.session_id' => $s->id, 'a.is_submitted' => true]);
        $total = (clone $graded)->count();
        $transcribed = (clone $graded)->join('interview_answer_transcripts as t', 't.answer_id', '=', 'a.id')->count();
        $latest = DB::table('interview_evaluations')->where('session_id', $s->id)->orderByDesc('id')->value('id');
        $evaluated = $latest ? DB::table('interview_answer_feedback')->where('evaluation_id', $latest)->count() : 0;

        return ['state' => $s->pipeline_state, 'attempts' => (int) $s->pipeline_attempts, 'error' => $s->pipeline_state === 'failed' ? 'We could not finish evaluating this interview.' : null,
            'answers' => $total, 'transcribed' => $transcribed, 'evaluated' => min($evaluated, $total)];
    }

    private function questions(object $session, ?object $eval, bool $forStaff): array
    {
        $rows = DB::table('interview_session_questions as sq')->leftJoin('interview_topics as tp', 'tp.id', '=', 'sq.topic_id')
            ->where('sq.session_id', $session->id)->orderBy('sq.position')
            ->get(['sq.id', 'sq.position', 'sq.text_shown', 'sq.is_follow_up', 'sq.timed_out', 'tp.code as topic', 'tp.label as topic_label', 'sq.question_id']);
        $answers = DB::table('interview_answers')->whereIn('session_question_id', $rows->pluck('id'))->where('is_submitted', true)->get()->keyBy('session_question_id');
        $transcripts = DB::table('interview_answer_transcripts')->whereIn('answer_id', $answers->pluck('id'))->get()->keyBy('answer_id');
        $feedback = $eval ? DB::table('interview_answer_feedback')->where('evaluation_id', $eval->id)->get()->keyBy('session_question_id') : collect();
        $provenance = $this->provenance($rows->pluck('question_id')->filter()->all(), (int) $session->interview_type_id);

        return $rows->map(function ($r) use ($answers, $transcripts, $feedback, $forStaff, $provenance) {
            $a = $answers[$r->id] ?? null;
            $t = $a ? ($transcripts[$a->id] ?? null) : null;
            $f = $feedback[$r->id] ?? null;

            return [
                'session_question_id' => (int) $r->id, 'position' => (int) $r->position, 'text' => $r->text_shown, 'topic' => $r->topic,
                'topic_label' => $r->topic_label, 'is_follow_up' => (bool) $r->is_follow_up, 'timed_out' => (bool) $r->timed_out,
                'provenance' => $r->question_id ? ($provenance[(int) $r->question_id] ?? null) : null,
                'answer' => $a ? [
                    'id' => $a->public_id, 'duration_ms' => $a->duration_ms, 'recording_status' => $a->recording_status,
                    'recording_expires_at' => $a->recording_expires_at, 'transcript_flagged_at' => $a->transcript_flagged_at,
                ] : null,
                'transcript' => $t ? [
                    'text' => $t->text, 'confidence' => $t->confidence !== null ? (float) $t->confidence : null, 'low_confidence' => (bool) $t->low_confidence,
                    'note' => $t->low_confidence ? self::LOW_CONFIDENCE_NOTE : null, 'word_count' => (int) $t->word_count,
                    'words_per_minute' => $t->words_per_minute !== null ? (float) $t->words_per_minute : null, 'filler_count' => (int) $t->filler_count,
                ] + ($forStaff ? ['provider' => $t->provider, 'model' => $t->model] : []) : null,
                'feedback' => $f ? [
                    'score' => (int) $f->score, 'verdict' => $f->verdict, 'feedback' => $f->feedback,
                    'criteria' => json_decode($f->criteria_scores, true) ?: [],
                    'strengths' => json_decode($f->strengths, true) ?: [], 'weaknesses' => json_decode($f->weaknesses, true) ?: [],
                    'should_cover' => json_decode($f->should_cover, true) ?: [], 'keep_phrases' => json_decode($f->keep_phrases, true) ?: [],
                    'red_flags' => json_decode($f->red_flags, true) ?: [], 'unverifiable_claims' => json_decode($f->unverifiable_claims, true) ?: [],
                    'confidence' => $f->confidence !== null ? (float) $f->confidence : null,
                ] + ($forStaff ? ['needs_review' => (bool) $f->needs_review, 'review_reasons' => $this->pgArray($f->review_reasons),
                    'model' => $f->model, 'prompt_version' => $f->prompt_version, 'llm_attempts' => (int) $f->llm_attempts] : []) : null,
            ];
        })->values()->all();
    }

    /**
     * What a student may be told about where each question came from (rule 18): only from a VERIFIED source covering
     * this interview. "Reported as asked" only when that verified source says so.
     *
     * @param  list<int>  $questionIds
     * @return array<int, array{label: string, reported_as_asked: bool, url: ?string}>
     */
    private function provenance(array $questionIds, int $typeId): array
    {
        if (! $questionIds) {
            return [];
        }
        $typeName = DB::table('interview_types')->where('id', $typeId)->value('code') === 'uk_ukvi' ? 'UKVI' : 'Pre-CAS';

        return DB::table('interview_question_provenance as p')->leftJoin('question_sources as s', 's.id', '=', 'p.badge_source_id')
            ->whereIn('p.question_id', $questionIds)->where('p.interview_type_id', $typeId)->whereNotNull('p.badge_source_id')
            ->get(['p.question_id', 'p.reported_as_asked', 's.publisher_name as publisher', 's.source_type', 's.source_url as url', 's.reported_period'])
            ->mapWithKeys(fn ($p) => [(int) $p->question_id => [
                'reported_as_asked' => (bool) $p->reported_as_asked,
                'url' => $p->url,
                'label' => match ($p->source_type) {
                    'student_reported' => "Reported by students · {$typeName}".($p->reported_period ? ' · '.date('M Y', strtotime($p->reported_period.'-01')) : ''),
                    'counsellor_contributed' => "Reported by counsellors · {$typeName}".($p->reported_period ? ' · '.date('M Y', strtotime($p->reported_period.'-01')) : ''),
                    'university_practice_question' => "Practice question from {$p->publisher}",
                    default => $p->reported_as_asked ? "Listed by {$p->publisher} as asked in past {$typeName} interviews" : "From {$p->publisher}'s {$typeName} guidance",
                },
            ]])->all();
    }

    private function recommended(object $eval): array
    {
        $ids = $this->pgArray($eval->recommended_question_ids);
        if (! $ids) {
            return [];
        }

        return DB::table('interview_questions as q')->join('interview_question_versions as v', 'v.id', '=', 'q.current_version_id')
            ->join('interview_topics as t', 't.id', '=', 'q.topic_id')->whereIn('q.id', $ids)->where('q.status', 'approved')
            ->get(['v.text', 't.label as topic'])->map(fn ($r) => ['text' => $r->text, 'topic' => $r->topic])->all();
    }

    /** @return list<string> */
    private function pgArray(?string $v): array
    {
        if ($v === null || $v === '{}') {
            return [];
        }

        return array_map(fn ($x) => trim($x, '"'), str_getcsv(trim($v, '{}')));
    }
}
