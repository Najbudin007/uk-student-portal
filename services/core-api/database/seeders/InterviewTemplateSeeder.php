<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * General (not university-specific) templates, seeded as DRAFT. Timings are our own editorial choice carried over from
 * the prototype, not a university's published format, so content staff approve them in admin (docs/spec/12 §6.3).
 * Demo templates are the free 4-question demo (M-3): the student picks Pre-CAS or UKVI.
 * Slots only use topics the seeded question pool can fill (tested).
 */
class InterviewTemplateSeeder extends Seeder
{
    public const TEMPLATES = [
        'general-pre-cas-recorded' => [
            'type' => 'uk_pre_cas', 'purpose' => 'full', 'name' => 'Pre-CAS — recorded (general)', 'format' => 'recorded',
            'prep_seconds' => 30, 'answer_seconds' => 120, 'max_follow_ups' => 0, 'id_check' => true, 'shuffle_after_intro' => true, 'expected_minutes' => 25,
            'slots' => ['why_course' => 1, 'course_content' => 2, 'why_university' => 1, 'why_uk' => 1, 'academic_background' => 1,
                'sponsor' => 1, 'finances' => 1, 'accommodation' => 1, 'career_plans' => 1],
        ],
        'general-ukvi-live' => [
            'type' => 'uk_ukvi', 'purpose' => 'full', 'name' => 'UKVI credibility — live (general)', 'format' => 'live',
            'prep_seconds' => 0, 'answer_seconds' => 180, 'max_follow_ups' => 5, 'id_check' => true, 'shuffle_after_intro' => false, 'expected_minutes' => 20,
            'slots' => ['why_uk' => 1, 'why_course' => 1, 'course_content' => 1, 'why_university' => 1, 'finances' => 1,
                'sponsor' => 1, 'immigration_history' => 1, 'working_in_uk' => 1, 'career_plans' => 1, 'post_study_plans' => 1],
        ],
        'demo-pre-cas' => [
            'type' => 'uk_pre_cas', 'purpose' => 'demo', 'name' => 'Free demo — Pre-CAS (4 questions)', 'format' => 'recorded',
            'prep_seconds' => 30, 'answer_seconds' => 120, 'max_follow_ups' => 0, 'id_check' => true, 'shuffle_after_intro' => false, 'expected_minutes' => 10,
            'slots' => ['why_course' => 1, 'why_uk' => 1, 'finances' => 1, 'career_plans' => 1],
        ],
        'demo-ukvi' => [
            'type' => 'uk_ukvi', 'purpose' => 'demo', 'name' => 'Free demo — UKVI (4 questions)', 'format' => 'live',
            'prep_seconds' => 0, 'answer_seconds' => 180, 'max_follow_ups' => 1, 'id_check' => true, 'shuffle_after_intro' => false, 'expected_minutes' => 10,
            'slots' => ['why_uk' => 1, 'course_content' => 1, 'finances' => 1, 'immigration_history' => 1],
        ],
    ];

    /**
     * Pattern settings for a general template (docs/spec/15 §3): stages, presentation, interviewer, rubric, report.
     * University-specific patterns are loaded by UniversityPatternSeeder and configured in admin.
     *
     * @return array<string, mixed>
     */
    public static function patternDefaults(string $key, string $format, string $purpose, bool $idCheck): array
    {
        $live = $format === 'live';
        $stages = array_values(array_filter([
            $idCheck ? ['type' => 'id_check'] : null,
            ['type' => 'intro', 'text' => $live ? 'Hello, thank you for joining. I am going to ask you some questions about your studies and your plans. Please answer in your own words.' : null],
            ['type' => 'questions'],
            ['type' => 'closing', 'text' => $live ? 'Thank you, that is the end of the interview.' : 'This is the end of the interview. Thank you.'],
        ]));

        return [
            'interaction_style' => $live ? 'ai_live' : 'ai_recorded', 'family_key' => $key, 'stages' => json_encode($stages),
            'presentation' => json_encode(['show_question_text' => true, 'show_timer' => true, 'acknowledgements' => $live]),
            'interviewer' => json_encode($live ? ['name' => 'Interviewer', 'role' => 'Credibility officer', 'tone' => 'polite, neutral, probing when answers are vague'] : ['name' => 'Recorded questions', 'role' => 'Pre-recorded', 'tone' => 'neutral']),
            'rubric_id' => DB::table('evaluation_rubrics')->where(['code' => 'uk_credibility', 'is_active' => true])->value('id'),
            'report_format' => $purpose === 'demo' ? 'summary' : 'full',
        ];
    }

    public function run(): void
    {
        DB::transaction(function () {
            $types = DB::table('interview_types')->pluck('id', 'code');
            $topics = DB::table('interview_topics')->pluck('id', 'code');
            foreach (self::TEMPLATES as $key => $t) {
                if (DB::table('interview_templates')->where('key', $key)->exists()) {
                    continue;   // never overwrite a template staff may have edited
                }
                $id = DB::table('interview_templates')->insertGetId([
                    'public_id' => (string) Str::ulid(), 'key' => $key, 'interview_type_id' => $types[$t['type']], 'name' => $t['name'],
                    'format' => $t['format'], 'purpose' => $t['purpose'], 'question_count' => array_sum($t['slots']), 'prep_seconds' => $t['prep_seconds'],
                    'answer_seconds' => $t['answer_seconds'], 'max_follow_ups' => $t['max_follow_ups'], 'id_check' => $t['id_check'],
                    'shuffle_after_intro' => $t['shuffle_after_intro'], 'expected_minutes' => $t['expected_minutes'], 'status' => 'draft',
                ] + self::patternDefaults($key, $t['format'], $t['purpose'], $t['id_check']));
                $pos = 0;
                foreach ($t['slots'] as $topic => $count) {
                    DB::table('interview_template_slots')->insert(['template_id' => $id, 'position' => ++$pos, 'topic_id' => $topics[$topic], 'question_count' => $count]);
                }
            }
        });
    }
}
