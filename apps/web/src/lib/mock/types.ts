/**
 * Mock types mirror the API resources in docs/spec/04 §5.4 and §6.2 (snake_case, minor-unit money,
 * provenance on every fact). When packages/api-client exists these are replaced by generated types.
 */
export type VerificationStatus = "unverified" | "verified" | "stale" | "disputed";
export type UniversityType = "public" | "private" | "college" | "other";
export type DegreeLevel =
  | "foundation" | "undergraduate" | "integrated_masters" | "postgraduate_taught"
  | "postgraduate_research" | "pre_masters" | "diploma" | "other";
export type StudyMode = "full_time" | "part_time" | "distance" | "blended";
export type FeeType = "tuition_international" | "tuition_home" | "deposit" | "application" | "bench" | "lab" | "placement" | "other";
export type FeePeriod = "per_year" | "total" | "per_module" | "one_off" | "per_semester";
export type EnglishTest = "ielts_academic" | "ielts_ukvi" | "pte_academic" | "toefl_ibt" | "duolingo";
export type AccommodationType = "university_halls" | "private_halls" | "shared_house" | "homestay" | "studio" | "other";
export type Skill = "listening" | "reading" | "writing" | "speaking";
export type EligibilityStatus = "meets" | "gap" | "unknown" | "not_provided";

export interface Provenance {
  source_url: string;
  academic_year: string;
  effective_from?: string;
  effective_to?: string;
  verified_at: string;
  status: VerificationStatus;
}

export interface Ranking { publisher: string; year: number; rank: number; source_url: string; sample: true }

export interface Campus { name: string; city: string; postcode: string; lat: number; lng: number }

export interface RoomType { room_type: string; weekly_minor: number; contract_weeks: number }
export interface AccommodationOption {
  id: string; name: string; type: AccommodationType; distance_text: string;
  room_types: RoomType[]; bills_included: boolean; currency: "GBP"; provenance: Provenance;
}

export interface Scholarship {
  id: string; name: string; amount_text: string; is_automatic: boolean; deadline: string | null;
  url: string; eligible_nationalities: string[] | null; degree_levels: DegreeLevel[]; provenance: Provenance;
}

export interface University {
  id: string; slug: string; name: string; short_name: string; type: UniversityType;
  logo: { initials: string; hue: number };
  city: string; city_slug: string; region: string; region_slug: string; nation: string;
  website_url: string; overview: string; founded: number; student_population: number; international_pct: number;
  rankings: Ranking[]; campuses: Campus[];
  accommodation: AccommodationOption[]; scholarships: Scholarship[];
  living_cost_guidance: { city: string; amount_minor: number; period: "per_month"; currency: "GBP"; source_url: string; verified_at: string };
  general_english: { test: EnglishTest; overall: number; min_component: number; provenance: Provenance } | null;
  country_iso2: string; status: "published" | "archived"; sample: true;
}

export interface Intake {
  id: string; month: number; year: number; start_date: string;
  application_deadline: string | null; deposit_deadline: string | null; cas_deadline: string | null;
  provenance: Provenance;
}

export interface Fee {
  type: FeeType; period: FeePeriod; amount_minor: number; currency: "GBP"; notes: string | null; provenance: Provenance;
}

export interface EnglishRequirement {
  test: EnglishTest; overall: number; components: Record<Skill, number>; provenance: Provenance;
}
export interface AcademicRequirement {
  description: string; source_country: string | null; min_grade_normalised?: number; provenance: Provenance;
}
export interface OtherRequirement { kind: "work_experience" | "portfolio" | "interview" | "other"; description: string; is_mandatory: boolean; provenance: Provenance }

export interface Module { name: string; credits: number; core: boolean }

export interface Course {
  id: string; slug: string; title: string; award: string;
  degree_level: DegreeLevel; study_mode: StudyMode; duration_months: number;
  has_placement: boolean; placement_duration_months: number | null;
  summary: string; description: string; modules: Module[]; career_outcomes: string; course_url: string;
  university_slug: string; campus: Campus;
  subjects: { slug: string; name: string; parent: string }[];
  intakes: Intake[]; fees: Fee[];
  requirements: { english: EnglishRequirement[]; academic: AcademicRequirement[]; other: OtherRequirement[] };
  scholarship_ids: string[];
  status: "published" | "draft" | "archived";
  published_at: string;
}

/** Row shape of GET /api/v1/search/courses (04 §5.4). */
export interface CourseSearchItem {
  course: Pick<Course, "id" | "slug" | "title" | "award" | "degree_level" | "study_mode" | "duration_months" | "has_placement">;
  university: { slug: string; name: string; type: UniversityType; logo: University["logo"]; ranking: { publisher: string; year: number; rank: number } | null };
  location: { city: string; city_slug: string; region: string; region_slug: string };
  intake: { id: string; month: number; year: number; application_deadline: string | null } | null;
  intakes: { month: number; year: number }[];
  tuition: { amount_minor: number; currency: "GBP"; period: FeePeriod; academic_year: string; verified_at: string; verification_status: VerificationStatus } | null;
  english: {
    ielts: { overall: number; min_component: number; components: Record<Skill, number> } | null;
    pte: { overall: number; min_component: number; components: Record<Skill, number> } | null;
    general_guidance: boolean;
    student_status?: EligibilityStatus;
  };
  accommodation: { available: boolean; from_weekly_minor: number | null; types: AccommodationType[]; currency: "GBP" };
  has_scholarship: boolean;
  facts_verified: boolean;
  oldest_verified_at: string;
  published_at: string;
}

export interface TestScore { test: "ielts_academic" | "pte_academic"; overall: number; components: Record<Skill, number>; is_official: boolean; test_date?: string }

export interface StudentUser {
  id: string; first_name: string; last_name: string; phone_masked: string; email: string | null;
  country: { iso2: string; name: string }; timezone: string;
  sign_in_methods: ("phone" | "google")[];
  test_scores: TestScore[];
  preferences: {
    subjects: string[]; degree_level: DegreeLevel | null; budget_tuition_max_minor: number | null;
    intake_month: number | null; intake_year: number | null; cities: string[];
    qualification: { name: string; grade_text: string; grade_normalised: number } | null;
  };
}
