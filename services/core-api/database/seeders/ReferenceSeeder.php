<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Reference data for every environment, including production (docs/spec/09 §6.1, 13 §5). Safe to re-run.
 */
class ReferenceSeeder extends Seeder
{
    /** M-2 (2026-11-29): NPR 500 per interview after the free demo. Stored in paisa (rule 11). */
    public const INTERVIEW_PRICE_NPR_MINOR = 50_000;

    public function run(): void
    {
        DB::transaction(function () {
            $this->currencies();
            $this->countries();
            $this->destinationSettings();
            $this->featureFlags();
            $this->interviewTypes();
            $this->topics();
            $this->universities();
            $this->rubric();
            $this->products();
            $this->rolesAndPermissions();
        });
    }

    private function currencies(): void
    {
        DB::table('currencies')->upsert([
            ['code' => 'NPR', 'name' => 'Nepalese rupee', 'minor_unit' => 2, 'symbol' => 'Rs'],
            ['code' => 'GBP', 'name' => 'Pound sterling', 'minor_unit' => 2, 'symbol' => '£'],
            ['code' => 'INR', 'name' => 'Indian rupee', 'minor_unit' => 2, 'symbol' => '₹'],
            ['code' => 'BDT', 'name' => 'Bangladeshi taka', 'minor_unit' => 2, 'symbol' => '৳'],
            ['code' => 'PKR', 'name' => 'Pakistani rupee', 'minor_unit' => 2, 'symbol' => 'Rs'],
            ['code' => 'LKR', 'name' => 'Sri Lankan rupee', 'minor_unit' => 2, 'symbol' => 'Rs'],
            ['code' => 'NGN', 'name' => 'Nigerian naira', 'minor_unit' => 2, 'symbol' => '₦'],
            ['code' => 'GHS', 'name' => 'Ghanaian cedi', 'minor_unit' => 2, 'symbol' => 'GH₵'],
        ], ['code'], ['name', 'minor_unit', 'symbol']);
    }

    private function countries(): void
    {
        // Rule 8: GB is the only active destination. Source countries are where students come from (Nepal first, M-1).
        $rows = [
            ['iso2' => 'GB', 'iso3' => 'GBR', 'name' => 'United Kingdom', 'slug' => 'united-kingdom', 'default_currency' => 'GBP', 'is_destination' => true, 'is_source' => false, 'status' => 'active', 'display_order' => 1],
            ['iso2' => 'NP', 'iso3' => 'NPL', 'name' => 'Nepal', 'slug' => 'nepal', 'default_currency' => 'NPR', 'is_destination' => false, 'is_source' => true, 'status' => 'inactive', 'display_order' => 10],
            ['iso2' => 'IN', 'iso3' => 'IND', 'name' => 'India', 'slug' => 'india', 'default_currency' => 'INR', 'is_destination' => false, 'is_source' => true, 'status' => 'inactive', 'display_order' => 11],
            ['iso2' => 'BD', 'iso3' => 'BGD', 'name' => 'Bangladesh', 'slug' => 'bangladesh', 'default_currency' => 'BDT', 'is_destination' => false, 'is_source' => true, 'status' => 'inactive', 'display_order' => 12],
            ['iso2' => 'PK', 'iso3' => 'PAK', 'name' => 'Pakistan', 'slug' => 'pakistan', 'default_currency' => 'PKR', 'is_destination' => false, 'is_source' => true, 'status' => 'inactive', 'display_order' => 13],
            ['iso2' => 'LK', 'iso3' => 'LKA', 'name' => 'Sri Lanka', 'slug' => 'sri-lanka', 'default_currency' => 'LKR', 'is_destination' => false, 'is_source' => true, 'status' => 'inactive', 'display_order' => 14],
            ['iso2' => 'NG', 'iso3' => 'NGA', 'name' => 'Nigeria', 'slug' => 'nigeria', 'default_currency' => 'NGN', 'is_destination' => false, 'is_source' => true, 'status' => 'inactive', 'display_order' => 15],
            ['iso2' => 'GH', 'iso3' => 'GHA', 'name' => 'Ghana', 'slug' => 'ghana', 'default_currency' => 'GHS', 'is_destination' => false, 'is_source' => true, 'status' => 'inactive', 'display_order' => 16],
        ];
        foreach ($rows as $r) {
            DB::table('countries')->updateOrInsert(['iso2' => $r['iso2']], $r);
        }
    }

    private function destinationSettings(): void
    {
        $gb = $this->countryId('GB');
        $fact = fn (int $minor) => ['amount_minor' => $minor, 'currency' => 'GBP', 'period' => 'per_month', 'max_months' => 9,
            'source_url' => 'https://www.gov.uk/student-visa/money', 'verified_at' => '2026-11-19'];
        DB::table('destination_settings')->updateOrInsert(['country_id' => $gb], [
            'supported_english_tests' => '{ielts_academic,ielts_ukvi,pte_academic,toefl_ibt,duolingo,cambridge}',
            'living_cost_guidance' => json_encode(['ukvi_maintenance' => ['london' => $fact(152_900), 'outside_london' => $fact(117_100)]]),
            'visa_guidance_url' => 'https://www.gov.uk/student-visa',
            'features' => json_encode(['pre_cas_interview' => true, 'ukvi_interview' => true]),
        ]);
    }

    private function featureFlags(): void
    {
        foreach ([
            'mvp.interview' => true,        // core product
            'mvp.payments' => false,        // Phase 6
            'mvp.debrief' => false,         // Phase 5 (M-8)
        ] as $key => $enabled) {
            DB::table('feature_flags')->insertOrIgnore(['key' => $key, 'enabled' => $enabled]);
        }
    }

    private function interviewTypes(): void
    {
        $gb = $this->countryId('GB');
        $rows = [
            ['code' => 'uk_pre_cas', 'name' => 'Pre-CAS credibility interview', 'run_by' => 'Your university, before it issues your CAS', 'display_order' => 1,
                'description' => 'A university checks you are a genuine student before issuing your CAS. Often a recorded video interview on a platform such as Enroly CAS Shield, sometimes a live call.'],
            ['code' => 'uk_ukvi', 'name' => 'UKVI credibility interview', 'run_by' => 'UK Visas and Immigration (Home Office)', 'display_order' => 2,
                'description' => 'After you apply for a Student visa, a Home Office officer may interview you about your intentions, course, funding and plans.'],
        ];
        foreach ($rows as $r) {
            DB::table('interview_types')->updateOrInsert(['code' => $r['code']], $r + ['country_id' => $gb]);
        }
        // The free demo is a 4-question template of either type (M-3, 2026-11-30), not a separate interview type.
        DB::table('interview_types')->where('code', 'warm_up')->update(['is_active' => false]);
    }

    private function topics(): void
    {
        $topics = [
            'intro' => 'Introduction', 'why_uk' => 'Why the UK', 'why_university' => 'Why this university',
            'university_knowledge' => 'Knowledge of the university', 'why_course' => 'Why this course', 'course_content' => 'Course content',
            'application_research' => 'Research before applying', 'academic_background' => 'Academic background', 'study_gap' => 'Study gap',
            'work_experience' => 'Work experience', 'english' => 'English language', 'career_plans' => 'Career plans',
            'post_study_plans' => 'Plans after the course', 'ties_home' => 'Ties to home', 'family_background' => 'Family background',
            'finances' => 'Tuition and finances', 'sponsor' => 'Sponsor and funding', 'living_costs' => 'Living costs',
            'accommodation' => 'Accommodation and arrival', 'immigration_history' => 'Immigration history', 'visa_rules' => 'Visa rules and responsibilities',
            'dependants' => 'Family and dependants', 'working_in_uk' => 'Working in the UK', 'travel_plans' => 'Travel plans',
        ];
        $i = 0;
        foreach ($topics as $code => $label) {
            DB::table('interview_topics')->updateOrInsert(['code' => $code], ['label' => $label, 'display_order' => ++$i]);
        }
    }

    /** Universities whose published guidance is a question source (M-6). */
    private function universities(): void
    {
        $rows = [
            ['slug' => 'university-of-lincoln', 'name' => 'University of Lincoln', 'city' => 'Lincoln', 'website_url' => 'https://www.lincoln.ac.uk'],
            ['slug' => 'university-college-birmingham', 'name' => 'University College Birmingham', 'city' => 'Birmingham', 'website_url' => 'https://www.ucb.ac.uk'],
            ['slug' => 'london-metropolitan-university', 'name' => 'London Metropolitan University', 'city' => 'London', 'website_url' => 'https://www.londonmet.ac.uk'],
            ['slug' => 'university-of-the-west-of-scotland', 'name' => 'University of the West of Scotland', 'city' => null, 'website_url' => 'https://www.uws.ac.uk'],
        ];
        foreach ($rows as $r) {
            DB::table('universities')->insertOrIgnore($r + ['public_id' => (string) Str::ulid(), 'country_id' => $this->countryId('GB')]);
        }
    }

    private function rubric(): void
    {
        // 12 §8.2. Weights are proposed and get calibrated in Phase 4.
        $criteria = [
            ['key' => 'relevance', 'label' => 'Relevance', 'weight' => 0.15, 'measures' => 'Answers the question that was asked'],
            ['key' => 'knowledge', 'label' => 'Course and university knowledge', 'weight' => 0.20, 'measures' => 'Accurate modules, facts, fees and living costs matching the application and verified facts'],
            ['key' => 'specificity', 'label' => 'Specificity and depth', 'weight' => 0.15, 'measures' => 'Concrete reasons and examples rather than generic statements'],
            ['key' => 'consistency', 'label' => 'Consistency', 'weight' => 0.20, 'measures' => 'No contradictions with the application or earlier answers'],
            ['key' => 'structure', 'label' => 'Structure and clarity', 'weight' => 0.10, 'measures' => 'Clear point, reason and example'],
            ['key' => 'communication', 'label' => 'English communication', 'weight' => 0.10, 'measures' => 'Comprehensibility to a listener. Never accent (rule 14)'],
            ['key' => 'delivery', 'label' => 'Organisation and delivery', 'weight' => 0.10, 'measures' => 'Uses the time well; not too short or too long'],
        ];
        DB::table('evaluation_rubrics')->updateOrInsert(['code' => 'uk_credibility', 'version' => 2], ['criteria' => json_encode($criteria), 'is_active' => true]);
    }

    private function products(): void
    {
        DB::table('products')->updateOrInsert(['code' => 'interview_credit'], [
            'name' => 'Mock interview', 'description' => 'One full Pre-CAS or UKVI mock interview with AI feedback',
            'credit_type' => 'interview', 'credits_granted' => 1, 'is_active' => true,
        ]);
        $productId = DB::table('products')->where('code', 'interview_credit')->value('id');
        if (! DB::table('prices')->where(['product_id' => $productId, 'currency' => 'NPR'])->exists()) {
            DB::table('prices')->insert(['product_id' => $productId, 'currency' => 'NPR',
                'amount_minor' => self::INTERVIEW_PRICE_NPR_MINOR, 'active_from' => '2026-11-30 00:00:00+00']);
        }
    }

    /** MVP staff roles (12 §11.1, names from 03 §1). Guards are wired in Phase 1. */
    private function rolesAndPermissions(): void
    {
        $permissions = [
            'users.view_any', 'users.view', 'users.update', 'users.suspend', 'users.export', 'users.erase', 'roles.manage',
            'interview_content.manage', 'question_sources.verify', 'debriefs.moderate',
            'evaluations.review', 'recordings.view_flagged', 'credits.adjust',
            'products.manage', 'payments.view', 'refunds.create',
            'analytics.view', 'feature_flags.manage', 'audit_logs.view', 'ai_config.manage',
            'consultancies.manage', 'revenue.view',   // tenants and revenue (docs/spec/15): super_admin; revenue also finance
        ];
        $matrix = [
            'super_admin' => $permissions,
            'content_manager' => ['interview_content.manage', 'question_sources.verify', 'debriefs.moderate', 'analytics.view'],
            'support_staff' => ['users.view_any', 'users.view', 'users.suspend', 'users.export', 'evaluations.review', 'recordings.view_flagged', 'credits.adjust', 'payments.view'],
            'finance_admin' => ['products.manage', 'payments.view', 'refunds.create', 'credits.adjust', 'analytics.view', 'revenue.view'],
        ];
        foreach ($permissions as $p) {
            DB::table('permissions')->insertOrIgnore(['name' => $p, 'guard_name' => 'admin', 'created_at' => now(), 'updated_at' => now()]);
        }
        DB::table('roles')->insertOrIgnore(['name' => 'student', 'guard_name' => 'api', 'created_at' => now(), 'updated_at' => now()]);
        foreach ($matrix as $role => $perms) {
            DB::table('roles')->insertOrIgnore(['name' => $role, 'guard_name' => 'admin', 'created_at' => now(), 'updated_at' => now()]);
            $roleId = DB::table('roles')->where(['name' => $role, 'guard_name' => 'admin'])->value('id');
            $permIds = DB::table('permissions')->where('guard_name', 'admin')->whereIn('name', $perms)->pluck('id');
            DB::table('role_has_permissions')->insertOrIgnore($permIds->map(fn ($id) => ['permission_id' => $id, 'role_id' => $roleId])->all());
        }
    }

    private function countryId(string $iso2): int
    {
        return (int) DB::table('countries')->where('iso2', $iso2)->value('id');
    }
}
