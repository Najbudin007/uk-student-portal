<?php

namespace App\Models;

use App\Casts\PgTextArray;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/** One per university and course a student applies to (docs/spec/12 §5.2–5.3). */
class ApplicationProfile extends Model
{
    use SoftDeletes;

    /** Fields a student may write; everything else is server-controlled. */
    public const FIELDS = [
        'study_level', 'university_name', 'course_name', 'city', 'intake_year', 'intake_month', 'course_length_months', 'modules',
        'currency', 'tuition_minor', 'deposit_paid_minor', 'scholarship_minor', 'funding_source', 'sponsor_relation', 'sponsor_occupation',
        'previous_qualification', 'previous_institution', 'previous_grade', 'completed_year', 'gap_explanation', 'work_experience',
        'english_test', 'accommodation_plan', 'career_goal', 'other_universities', 'previous_refusals', 'refusal_details',
        'family_in_uk', 'plans_dependants',
    ];

    protected $fillable = self::FIELDS;

    protected function casts(): array
    {
        return [
            'modules' => PgTextArray::class,
            'intake_year' => 'integer', 'intake_month' => 'integer', 'course_length_months' => 'integer', 'completed_year' => 'integer',
            'tuition_minor' => 'integer', 'deposit_paid_minor' => 'integer', 'scholarship_minor' => 'integer',
            'previous_refusals' => 'boolean', 'family_in_uk' => 'boolean', 'plans_dependants' => 'boolean',
            'last_used_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
