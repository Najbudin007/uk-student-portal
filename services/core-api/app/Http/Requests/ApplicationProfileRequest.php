<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Validation for application profiles (docs/spec/12 §5.3). Money is integer minor units (rule 11). */
class ApplicationProfileRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $money = ['nullable', 'integer', 'min:0', 'max:100000000'];   // up to 1,000,000.00

        return [
            'study_level' => ['required', Rule::in(['undergraduate', 'postgraduate'])],
            'university_name' => ['required', 'string', 'max:200'],
            // A listed university (public id). Loads its interview patterns; the name is then taken from the record.
            'university' => ['nullable', 'string', 'size:26', Rule::exists('universities', 'public_id')->whereNull('deleted_at')->where('is_active', true)],
            'course_name' => ['required', 'string', 'max:200'],
            'city' => ['required', 'string', 'max:100'],
            'intake_year' => ['required', 'integer', 'between:2024,2100'],
            'intake_month' => ['required', 'integer', 'between:1,12'],
            'course_length_months' => ['nullable', 'integer', 'between:1,96'],
            'modules' => ['present', 'array', 'max:6'],
            'modules.*' => ['string', 'max:120'],
            'currency' => ['required', 'string', 'size:3', Rule::exists('currencies', 'code')],
            'tuition_minor' => ['required', 'integer', 'min:1', 'max:100000000'],
            'deposit_paid_minor' => $money,
            'scholarship_minor' => $money,
            'funding_source' => ['required', Rule::in(['family', 'self', 'loan', 'scholarship', 'mixed'])],
            'sponsor_relation' => ['nullable', 'string', 'max:60', 'required_if:funding_source,family,mixed'],
            'sponsor_occupation' => ['nullable', 'string', 'max:100'],
            'previous_qualification' => ['required', 'string', 'max:150'],
            'previous_institution' => ['required', 'string', 'max:200'],
            'previous_grade' => ['nullable', 'string', 'max:40'],
            'completed_year' => ['required', 'integer', 'between:1970,2100'],
            'gap_explanation' => ['nullable', 'string', 'max:1000'],
            'work_experience' => ['nullable', 'string', 'max:1000'],
            'english_test' => ['nullable', 'string', 'max:60'],
            'accommodation_plan' => ['nullable', 'string', 'max:500'],
            'career_goal' => ['required', 'string', 'max:1000'],
            'other_universities' => ['nullable', 'string', 'max:500'],
            'previous_refusals' => ['required', 'boolean'],
            'refusal_details' => ['nullable', 'string', 'max:300', 'prohibited_if:previous_refusals,false'],
            'family_in_uk' => ['required', 'boolean'],
            'plans_dependants' => ['required', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'sponsor_relation.required_if' => 'Tell us who is paying, for example father or mother.',
            'refusal_details.prohibited_if' => 'Only add refusal details if you have had a refusal.',
            'tuition_minor.min' => 'Enter your first-year tuition fee.',
        ];
    }
}
