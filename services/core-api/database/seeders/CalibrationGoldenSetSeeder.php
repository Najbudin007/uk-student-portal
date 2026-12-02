<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Loads the golden set (database/seeders/data/golden_set.json) as calibration items (docs/spec/12 §8.5.1).
 * Idempotent by item key; an existing item is updated so edits to the file take effect. Counsellor scores are never
 * seeded: they come only from staff scoring in admin.
 */
class CalibrationGoldenSetSeeder extends Seeder
{
    public function run(): void
    {
        $data = json_decode((string) file_get_contents(database_path('seeders/data/golden_set.json')), true, 512, JSON_THROW_ON_ERROR);
        $types = DB::table('interview_types')->pluck('id', 'code');
        $topics = DB::table('interview_topics')->pluck('id', 'code');
        DB::transaction(function () use ($data, $types, $topics) {
            foreach ($data['items'] as $i) {
                $profile = $data['profiles'][$i['profile']] ?? throw new RuntimeException("Unknown profile {$i['profile']}");
                $row = [
                    'source' => 'golden_set', 'interview_type_id' => $types[$i['interview_type']] ?? throw new RuntimeException("Unknown type {$i['interview_type']}"),
                    'study_level' => $i['study_level'], 'topic_id' => $topics[$i['topic']] ?? throw new RuntimeException("Unknown topic {$i['topic']}"),
                    'question_text' => $i['question'], 'answer_text' => $i['answer'], 'duration_ms' => $i['duration_ms'],
                    'answer_seconds_limit' => $i['answer_seconds_limit'] ?? 120, 'profile_snapshot' => json_encode($profile),
                    'earlier_answers' => json_encode($i['earlier_answers'] ?? []), 'expected' => json_encode($i['expected']),
                    'deleted_at' => null,
                ];
                if (DB::table('calibration_items')->where('key', $i['key'])->exists()) {
                    DB::table('calibration_items')->where('key', $i['key'])->update($row);
                } else {
                    DB::table('calibration_items')->insert($row + ['key' => $i['key'], 'public_id' => (string) Str::ulid()]);
                }
            }
        });
    }
}
