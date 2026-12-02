<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /** Reference profile (09 §6.1): safe for every environment, including production. */
    public function run(): void
    {
        $this->call([ReferenceSeeder::class, QuestionBankSeeder::class, InterviewTemplateSeeder::class, UniversityPatternSeeder::class, CalibrationGoldenSetSeeder::class]);
    }
}
