<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Loads the first-release university interview patterns (database/seeders/data/university_patterns.json) as DRAFTS:
 * universities, their sources (unverified), university-specific questions (in review) and one pattern each.
 *
 * Idempotent and conservative: an existing source, question or pattern is never overwritten, because staff may have
 * verified, edited or versioned it since. Nothing here is visible to students until staff verify the sources and
 * approve and publish the pattern (rule 18; docs/spec/15).
 */
class UniversityPatternSeeder extends Seeder
{
    public function run(): void
    {
        $data = json_decode((string) file_get_contents(database_path('seeders/data/university_patterns.json')), true, 512, JSON_THROW_ON_ERROR);
        $gb = DB::table('countries')->where('iso2', 'GB')->value('id');
        $types = DB::table('interview_types')->pluck('id', 'code');
        $topics = DB::table('interview_topics')->pluck('id', 'code');
        $rubric = DB::table('evaluation_rubrics')->where(['code' => 'uk_credibility', 'is_active' => true])->value('id');
        $lookup = fn ($map, $k, $what) => $map[$k] ?? throw new RuntimeException("Unknown {$what} '{$k}'");

        DB::transaction(function () use ($data, $gb, $types, $topics, $rubric, $lookup) {
            foreach ($data['patterns'] as $p) {
                $u = $p['university'];
                $existing = DB::table('universities')->where('slug', $u['slug'])->orWhere('name', $u['name'])->first();
                if ($existing) {
                    // Fill gaps only; never overwrite what staff may have edited.
                    DB::table('universities')->where('id', $existing->id)->update(array_filter([
                        'short_name' => $existing->short_name ?? ($u['short_name'] ?? null), 'city' => $existing->city ?? ($u['city'] ?? null),
                        'website_url' => $existing->website_url ?? ($u['website_url'] ?? null),
                    ], fn ($v) => $v !== null));
                }
                $universityId = $existing->id ?? DB::table('universities')->insertGetId([
                    'public_id' => (string) Str::ulid(), 'country_id' => $gb, 'name' => $u['name'], 'slug' => $u['slug'], 'short_name' => $u['short_name'] ?? null,
                    'city' => $u['city'] ?? null, 'website_url' => $u['website_url'] ?? null,
                    'former_names' => '{'.implode(',', array_map(fn ($n) => '"'.str_replace('"', '', $n).'"', $u['former_names'] ?? [])).'}',
                ]);
                $typeId = $lookup($types, $p['interview_type'], 'interview type');

                $sourceIds = [];
                foreach ($p['sources'] as $s) {
                    $id = DB::table('question_sources')->where('key', $s['key'])->value('id');
                    if (! $id) {
                        $id = DB::table('question_sources')->insertGetId([
                            'public_id' => (string) Str::ulid(), 'key' => $s['key'], 'title' => $s['title'], 'source_type' => 'official_published_guidance',
                            'publisher_name' => $s['publisher_name'], 'publisher_type' => 'university', 'university_id' => $universityId,
                            'content_kind' => 'topics', 'source_url' => $s['url'], 'claim' => $s['claim'], 'reports_asked' => false,
                            'notes' => $s['notes'] ?? null, 'verification_status' => 'unverified', 'captured_at' => '2026-12-02 00:00:00+00',
                        ]);
                        foreach ($s['interview_types'] ?? [$p['interview_type']] as $t) {
                            DB::table('question_source_interview_types')->insertOrIgnore(['source_id' => $id, 'interview_type_id' => $lookup($types, $t, 'interview type')]);
                        }
                        foreach ($s['topics'] ?? [] as $t) {
                            DB::table('question_source_topics')->insertOrIgnore(['source_id' => $id, 'topic_id' => $lookup($topics, $t, 'topic')]);
                        }
                    }
                    $sourceIds[$s['key']] = [$id, $s['supports'] ?? null];
                }

                foreach ($p['questions'] as $q) {
                    if (DB::table('interview_questions')->where('key', $q['key'])->exists()) {
                        continue;
                    }
                    $qid = DB::table('interview_questions')->insertGetId([
                        'public_id' => (string) Str::ulid(), 'key' => $q['key'], 'topic_id' => $lookup($topics, $q['topic'], 'topic'),
                        'university_id' => $universityId, 'status' => 'in_review',
                    ]);
                    $vid = DB::table('interview_question_versions')->insertGetId(['question_id' => $qid, 'version' => 1, 'text' => $q['text']]);
                    DB::table('interview_questions')->where('id', $qid)->update(['current_version_id' => $vid]);
                    DB::table('interview_question_types')->insertOrIgnore(['question_id' => $qid, 'interview_type_id' => $typeId]);
                    $src = $sourceIds[$q['source'] ?? array_key_first($sourceIds)][0];
                    DB::table('question_source_links')->insertOrIgnore(['question_id' => $qid, 'source_id' => $src, 'match_type' => $q['match'], 'source_text' => $q['source_text']]);
                }

                if (DB::table('interview_templates')->where('family_key', $p['key'])->exists()) {
                    continue;   // staff may have edited or versioned this pattern
                }
                $defaults = InterviewTemplateSeeder::patternDefaults($p['key'], $p['format'], 'full', $p['id_check']);
                $persona = $p['interviewer'] ?? json_decode($defaults['interviewer'], true);
                $stages = json_decode($defaults['stages'], true);
                if ($p['interaction_style'] === 'human_simulation') {
                    $stages = array_map(fn ($st) => $st['type'] === 'intro' ? ['type' => 'intro', 'text' => 'Good morning. Thank you for joining the call. I am going to ask you some questions about your application and your plans. Please answer as fully and honestly as you can.'] : $st, $stages);
                }
                $first = reset($p['sources']);
                $tid = DB::table('interview_templates')->insertGetId([
                    'public_id' => (string) Str::ulid(), 'key' => $p['key'], 'family_key' => $p['key'], 'interview_type_id' => $typeId,
                    'university_id' => $universityId, 'name' => $p['name'], 'format' => $p['format'], 'purpose' => 'full',
                    'question_count' => array_sum($p['slots']), 'prep_seconds' => $p['prep_seconds'], 'answer_seconds' => $p['answer_seconds'],
                    'max_follow_ups' => $p['max_follow_ups'], 'id_check' => $p['id_check'], 'shuffle_after_intro' => $p['shuffle_after_intro'],
                    'prefer_university_questions' => true, 'expected_minutes' => $p['expected_minutes'], 'platform' => $p['platform'],
                    'source_url' => $first['url'] ?? null, 'verification_status' => 'unverified', 'status' => 'draft', 'version' => 1,
                    'interaction_style' => $p['interaction_style'], 'stages' => json_encode(array_values($stages)),
                    'presentation' => json_encode($p['presentation'] ?? json_decode($defaults['presentation'], true)),
                    'interviewer' => json_encode($persona), 'rubric_id' => $rubric, 'report_format' => 'full',
                    'guidance_summary' => $p['guidance_summary'], 'assumptions' => json_encode($p['assumptions']),
                ]);
                $pos = 0;
                foreach ($p['slots'] as $topic => $count) {
                    DB::table('interview_template_slots')->insert(['template_id' => $tid, 'position' => ++$pos, 'topic_id' => $lookup($topics, $topic, 'topic'), 'question_count' => $count]);
                }
                foreach ($sourceIds as [$sid, $supports]) {
                    DB::table('interview_template_sources')->insertOrIgnore(['template_id' => $tid, 'source_id' => $sid, 'supports' => $supports]);
                }
            }
        });
    }
}
