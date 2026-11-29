<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Loads question sources, questions and preparation tips from database/seeders/data/question_bank.json (M-6).
 *
 * Safe to re-run: rows are matched by `key`. Changed question wording creates a new version (old sessions keep theirs).
 * Never marks anything verified or approved — that is a staff action in admin (docs/spec/12 §11).
 */
class QuestionBankSeeder extends Seeder
{
    public const DATA_FILE = 'seeders/data/question_bank.json';

    public function run(): void
    {
        $data = json_decode((string) file_get_contents(database_path(self::DATA_FILE)), true, flags: JSON_THROW_ON_ERROR);

        DB::transaction(function () use ($data) {
            $types = DB::table('interview_types')->pluck('id', 'code');
            $topics = DB::table('interview_topics')->pluck('id', 'code');
            $universities = DB::table('universities')->pluck('id', 'slug');
            $sourceIds = [];

            foreach ($data['sources'] as $s) {
                $values = [
                    'title' => $s['title'], 'source_type' => $s['source_type'], 'publisher_name' => $s['publisher_name'],
                    'publisher_type' => $s['publisher_type'], 'content_kind' => $s['content_kind'], 'source_url' => $s['source_url'],
                    'claim' => $s['claim'], 'reports_asked' => $s['reports_asked'], 'reported_period' => $s['reported_period'],
                    'document_version' => $s['document_version'] ?? null, 'notes' => $s['notes'],
                    'university_id' => $s['university'] ? $this->lookup($universities, $s['university'], 'university') : null,
                ];
                $id = DB::table('question_sources')->where('key', $s['key'])->value('id');
                if ($id) {
                    DB::table('question_sources')->where('id', $id)->update($values);
                } else {
                    $id = DB::table('question_sources')->insertGetId($values + ['key' => $s['key'], 'public_id' => (string) Str::ulid()]);
                }
                $sourceIds[$s['key']] = $id;
                foreach ($s['interview_types'] as $t) {
                    DB::table('question_source_interview_types')->insertOrIgnore(['source_id' => $id, 'interview_type_id' => $this->lookup($types, $t, 'interview type')]);
                }
                foreach ($s['topics'] as $t) {
                    DB::table('question_source_topics')->insertOrIgnore(['source_id' => $id, 'topic_id' => $this->lookup($topics, $t, 'topic')]);
                }
            }

            foreach ($data['questions'] as $q) {
                $questionId = DB::table('interview_questions')->where('key', $q['key'])->value('id');
                $values = ['topic_id' => $this->lookup($topics, $q['topic'], 'topic')];
                if (! $questionId) {
                    $questionId = DB::table('interview_questions')->insertGetId($values + [
                        'key' => $q['key'], 'public_id' => (string) Str::ulid(), 'status' => 'in_review',
                    ]);
                } else {
                    DB::table('interview_questions')->where('id', $questionId)->update($values);
                }

                $condition = $q['condition'] ?? [];
                $hints = $q['follow_up_hints'] ?? [];
                $latest = DB::table('interview_question_versions')->where('question_id', $questionId)->orderByDesc('version')->first();
                if (! $latest || $latest->text !== $q['text'] || json_decode($latest->condition, true) != $condition
                    || json_decode($latest->follow_up_hints, true) != $hints) {
                    $versionId = DB::table('interview_question_versions')->insertGetId([
                        'question_id' => $questionId, 'version' => ($latest->version ?? 0) + 1, 'text' => $q['text'],
                        'condition' => json_encode((object) $condition), 'follow_up_hints' => json_encode($hints),
                    ]);
                    DB::table('interview_questions')->where('id', $questionId)->update(['current_version_id' => $versionId]);
                }

                foreach ($q['interview_types'] as $t) {
                    DB::table('interview_question_types')->insertOrIgnore(['question_id' => $questionId, 'interview_type_id' => $this->lookup($types, $t, 'interview type')]);
                }
                foreach ($q['sources'] as $link) {
                    DB::table('question_source_links')->upsert([[
                        'question_id' => $questionId, 'source_id' => $this->lookup($sourceIds, $link['source'], 'source'),
                        'match_type' => $link['match'], 'source_text' => $link['source_text'],
                    ]], ['question_id', 'source_id'], ['match_type', 'source_text']);
                }
            }

            foreach ($data['tips'] as $i => $tip) {
                $values = ['source_id' => $this->lookup($sourceIds, $tip['source'], 'source'), 'text' => $tip['text'],
                    'is_highlighted' => $tip['is_highlighted'], 'placements' => '{'.implode(',', $tip['placements']).'}',
                    'status' => 'published', 'display_order' => $i + 1];
                if (DB::table('preparation_tips')->where('key', $tip['key'])->exists()) {
                    DB::table('preparation_tips')->where('key', $tip['key'])->update($values);
                } else {
                    DB::table('preparation_tips')->insert($values + ['key' => $tip['key'], 'public_id' => (string) Str::ulid()]);
                }
            }
        });
    }

    /** @param  iterable<string, int>  $map */
    private function lookup(iterable $map, string $key, string $what): int
    {
        foreach ($map as $k => $v) {
            if ($k === $key) {
                return (int) $v;
            }
        }
        throw new RuntimeException("Unknown {$what} '{$key}' in ".self::DATA_FILE);
    }
}
