<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * Public, read-only content for the interview guide (visitors may read it, 12 §5.1): interview types, approved
 * questions by topic with their verified provenance (rule 18), and published preparation tips.
 */
class PublicContentController extends Controller
{
    public function guide(): JsonResponse
    {
        $types = DB::table('interview_types')->where('is_active', true)->orderBy('display_order')->get(['id', 'code', 'name', 'run_by', 'description']);
        $data = [];
        foreach ($types as $type) {
            $label = $type->code === 'uk_ukvi' ? 'UKVI' : 'Pre-CAS';
            $rows = DB::table('interview_questions as q')
                ->join('interview_question_versions as v', 'v.id', '=', 'q.current_version_id')
                ->join('interview_question_types as qt', fn ($j) => $j->on('qt.question_id', '=', 'q.id')->where('qt.interview_type_id', $type->id))
                ->join('interview_topics as t', 't.id', '=', 'q.topic_id')
                ->leftJoin('interview_question_provenance as p', fn ($j) => $j->on('p.question_id', '=', 'q.id')->where('p.interview_type_id', $type->id))
                ->leftJoin('question_sources as s', 's.id', '=', 'p.badge_source_id')
                ->where('q.status', 'approved')->whereNull('q.deleted_at')->whereNull('q.university_id')
                ->orderBy('t.display_order')->orderBy('q.id')
                ->get(['t.code as topic', 't.label as topic_label', 'v.text', 'q.study_level', 'p.reported_as_asked', 's.publisher_name', 's.source_type', 's.source_url']);
            $data[] = [
                'code' => $type->code, 'name' => $type->name, 'run_by' => $type->run_by, 'description' => $type->description,
                'topics' => $rows->groupBy('topic')->map(fn ($qs) => [
                    'topic' => $qs->first()->topic, 'label' => $qs->first()->topic_label,
                    'questions' => $qs->map(fn ($q) => [
                        'text' => str_replace('{university}', 'your university', $q->text), 'study_level' => $q->study_level,
                        'source' => $q->publisher_name ? [
                            'label' => $q->reported_as_asked ? "Listed by {$q->publisher_name} as asked in past {$label} interviews" : ($q->source_type === 'university_practice_question' ? "Practice question from {$q->publisher_name}" : "From {$q->publisher_name}'s {$label} guidance"),
                            'url' => $q->source_url,
                        ] : null,
                    ])->values(),
                ])->values(),
            ];
        }
        $tips = DB::table('preparation_tips as tip')->leftJoin('question_sources as s', 's.id', '=', 'tip.source_id')
            ->where('tip.status', 'published')->whereNull('tip.deleted_at')->whereRaw("'guide' = ANY(tip.placements)")
            ->orderByDesc('tip.is_highlighted')->orderBy('tip.display_order')
            ->get(['tip.text', 'tip.is_highlighted', 's.publisher_name', 's.source_url', 's.verification_status']);

        $rubric = DB::table('evaluation_rubrics')->where(['code' => 'uk_credibility', 'is_active' => true])->first(['code', 'version', 'criteria']);

        return response()->json(['data' => ['interview_types' => $data,
            'rubric' => $rubric ? ['code' => $rubric->code, 'version' => (int) $rubric->version, 'criteria' => json_decode($rubric->criteria, true)] : null,
            'tips' => $tips->map(fn ($t) => [
                'text' => $t->text, 'is_highlighted' => (bool) $t->is_highlighted,
                'source' => $t->verification_status === 'verified' && $t->publisher_name ? ['publisher' => $t->publisher_name, 'url' => $t->source_url] : null,
            ])]]);
    }
}
