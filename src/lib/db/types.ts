export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ApplicationStatus =
  | "not_applying"
  | "not_started"
  | "researching"
  | "in_progress"
  | "submitted"
  | "offer_received"
  | "waitlisted"
  | "rejected";

export type PortalType = "direct_portal" | "centralized_system" | "email_other";
export type EligibilityTag = "likely_eligible" | "borderline" | "verify_manually";
export type LinkStatus = "verified" | "needs_manual_link" | "unreachable";
export type DegreeLevel =
  | "foundation"
  | "diploma"
  | "certificate"
  | "bachelor"
  | "master"
  | "phd"
  | "other";
export type RecordSource =
  | "seed_ror"
  | "seed_hipo"
  | "seed_ror_hipo"
  | "ai_city_scan"
  | "ai_lookup"
  | "manual";
export type TuitionCategory = "domestic" | "eu_eea" | "international" | "unknown";
export type EnglishTestType =
  | "ielts_academic"
  | "toefl_ibt"
  | "pte_academic"
  | "duolingo"
  | "cambridge"
  | "other"
  | "none";
export type ChecklistItemKey =
  | "sop"
  | "cv"
  | "transcripts"
  | "lor"
  | "english_test"
  | "fee_paid"
  | "portal_reference_id"
  | "custom";
export type AiOperation =
  | "university_refresh"
  | "university_lookup"
  | "city_scan"
  | "country_guide"
  | "city_guide"
  | "visa_assessment";
export type AiCallOutcome = "reserved" | "success" | "partial" | "failed" | "timeout";
export type DocumentCategory =
  | "cv_resume"
  | "transcript"
  | "sop"
  | "lor"
  | "english_test"
  | "passport_id"
  | "other";

export interface Database {
  public: {
    Tables: {
      allowed_users: {
        Row: {
          user_id: string;
          slot: number;
          created_at: string;
        };
        Insert: {
          user_id: string;
          slot: number;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          slot?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      countries: {
        Row: {
          id: string;
          name: string;
          name_norm: string;
          aliases: string[];
          search_doc: string;
          currency_code: string | null;
          continent_code: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          name: string;
          name_norm?: string;
          aliases?: string[];
          search_doc?: string;
          currency_code?: string | null;
          continent_code?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          name_norm?: string;
          aliases?: string[];
          search_doc?: string;
          currency_code?: string | null;
          continent_code?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      cities: {
        Row: {
          id: string;
          country_id: string;
          name: string;
          name_norm: string;
          admin1_code: string | null;
          admin1_name: string | null;
          aliases: string[];
          search_doc: string;
          geonames_id: number | null;
          latitude: number | null;
          longitude: number | null;
          source: RecordSource;
          created_by: string | null;
          image_url: string | null;
          image_source: string | null;
          image_fetched_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          country_id: string;
          name: string;
          name_norm?: string;
          admin1_code?: string | null;
          admin1_name?: string | null;
          aliases?: string[];
          search_doc?: string;
          geonames_id?: number | null;
          latitude?: number | null;
          longitude?: number | null;
          source?: RecordSource;
          created_by?: string | null;
          image_url?: string | null;
          image_source?: string | null;
          image_fetched_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          country_id?: string;
          name?: string;
          name_norm?: string;
          admin1_code?: string | null;
          admin1_name?: string | null;
          aliases?: string[];
          search_doc?: string;
          geonames_id?: number | null;
          latitude?: number | null;
          longitude?: number | null;
          source?: RecordSource;
          created_by?: string | null;
          image_url?: string | null;
          image_source?: string | null;
          image_fetched_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cities_country_id_fkey";
            columns: ["country_id"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["id"];
          },
        ];
      };
      user_profiles: {
        Row: {
          user_id: string;
          display_name: string;
          passport_country_id: string | null;
          residence_country_id: string | null;
          current_degree_level: DegreeLevel | null;
          current_degree_name: string | null;
          current_institution: string | null;
          gpa: number | null;
          gpa_scale_min: number | null;
          gpa_scale_max: number | null;
          gpa_higher_is_better: boolean;
          gpa_scale_label: string | null;
          target_degree_level: DegreeLevel | null;
          target_fields: string[];
          english_test_type: EnglishTestType | null;
          english_overall_score: number | null;
          english_subscores: Json | null;
          english_test_date: string | null;
          english_valid_until: string | null;
          max_annual_tuition: number | null;
          living_budget_monthly: number | null;
          budget_currency: string | null;
          reference_currency: string;
          profile_version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          display_name: string;
          passport_country_id?: string | null;
          residence_country_id?: string | null;
          current_degree_level?: DegreeLevel | null;
          current_degree_name?: string | null;
          current_institution?: string | null;
          gpa?: number | null;
          gpa_scale_min?: number | null;
          gpa_scale_max?: number | null;
          gpa_higher_is_better?: boolean;
          gpa_scale_label?: string | null;
          target_degree_level?: DegreeLevel | null;
          target_fields?: string[];
          english_test_type?: EnglishTestType | null;
          english_overall_score?: number | null;
          english_subscores?: Json | null;
          english_test_date?: string | null;
          english_valid_until?: string | null;
          max_annual_tuition?: number | null;
          living_budget_monthly?: number | null;
          budget_currency?: string | null;
          reference_currency?: string;
          profile_version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          display_name?: string;
          passport_country_id?: string | null;
          residence_country_id?: string | null;
          current_degree_level?: DegreeLevel | null;
          current_degree_name?: string | null;
          current_institution?: string | null;
          gpa?: number | null;
          gpa_scale_min?: number | null;
          gpa_scale_max?: number | null;
          gpa_higher_is_better?: boolean;
          gpa_scale_label?: string | null;
          target_degree_level?: DegreeLevel | null;
          target_fields?: string[];
          english_test_type?: EnglishTestType | null;
          english_overall_score?: number | null;
          english_subscores?: Json | null;
          english_test_date?: string | null;
          english_valid_until?: string | null;
          max_annual_tuition?: number | null;
          living_budget_monthly?: number | null;
          budget_currency?: string | null;
          reference_currency?: string;
          profile_version?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      universities: {
        Row: {
          id: string;
          name: string;
          name_norm: string;
          aliases: string[];
          search_doc: string;
          country_id: string;
          city_id: string | null;
          website_url: string | null;
          domains: string[];
          ror_id: string | null;
          source: RecordSource;
          created_by: string | null;
          admissions_url: string | null;
          admissions_url_status: LinkStatus | null;
          admissions_url_checked_at: string | null;
          portal_type: PortalType | null;
          centralized_portal_name: string | null;
          intakes: Json | null;
          application_fee_amount: number | null;
          application_fee_currency: string | null;
          source_urls: string[];
          last_fetched_at: string | null;
          verified_fields: Json;
          pending_ai_update: Json | null;
          image_url: string | null;
          image_source: string | null;
          image_fetched_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          name_norm?: string;
          aliases?: string[];
          search_doc?: string;
          country_id: string;
          city_id?: string | null;
          website_url?: string | null;
          domains?: string[];
          ror_id?: string | null;
          source: RecordSource;
          created_by?: string | null;
          admissions_url?: string | null;
          admissions_url_status?: LinkStatus | null;
          admissions_url_checked_at?: string | null;
          portal_type?: PortalType | null;
          centralized_portal_name?: string | null;
          intakes?: Json | null;
          application_fee_amount?: number | null;
          application_fee_currency?: string | null;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          image_url?: string | null;
          image_source?: string | null;
          image_fetched_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          name_norm?: string;
          aliases?: string[];
          search_doc?: string;
          country_id?: string;
          city_id?: string | null;
          website_url?: string | null;
          domains?: string[];
          ror_id?: string | null;
          source?: RecordSource;
          created_by?: string | null;
          admissions_url?: string | null;
          admissions_url_status?: LinkStatus | null;
          admissions_url_checked_at?: string | null;
          portal_type?: PortalType | null;
          centralized_portal_name?: string | null;
          intakes?: Json | null;
          application_fee_amount?: number | null;
          application_fee_currency?: string | null;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          image_url?: string | null;
          image_source?: string | null;
          image_fetched_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "universities_city_fk";
            columns: ["city_id", "country_id"];
            isOneToOne: false;
            referencedRelation: "cities";
            referencedColumns: ["id", "country_id"];
          },
          {
            foreignKeyName: "universities_country_id_fkey";
            columns: ["country_id"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["id"];
          },
        ];
      };
      university_programs: {
        Row: {
          id: string;
          university_id: string;
          name: string;
          name_norm: string;
          degree_level: DegreeLevel | null;
          field_of_study: string | null;
          language_of_instruction: string | null;
          duration_months: number | null;
          program_url: string | null;
          program_url_status: LinkStatus | null;
          is_custom: boolean;
          created_by: string | null;
          source_urls: string[];
          last_fetched_at: string | null;
          verified_fields: Json;
          pending_ai_update: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          university_id: string;
          name: string;
          name_norm?: string;
          degree_level?: DegreeLevel | null;
          field_of_study?: string | null;
          language_of_instruction?: string | null;
          duration_months?: number | null;
          program_url?: string | null;
          program_url_status?: LinkStatus | null;
          is_custom?: boolean;
          created_by?: string | null;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          university_id?: string;
          name?: string;
          name_norm?: string;
          degree_level?: DegreeLevel | null;
          field_of_study?: string | null;
          language_of_instruction?: string | null;
          duration_months?: number | null;
          program_url?: string | null;
          program_url_status?: LinkStatus | null;
          is_custom?: boolean;
          created_by?: string | null;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      university_profile_assessments: {
        Row: {
          id: string;
          university_id: string;
          user_id: string;
          best_matching_programs: Json | null;
          tuition_category: TuitionCategory | null;
          tuition_annual_amount: number | null;
          tuition_currency: string | null;
          gpa_requirement: string | null;
          english_requirement: string | null;
          nationality_requirement: string | null;
          credential_evaluation: string | null;
          eligibility_tag: EligibilityTag | null;
          eligibility_rationale: string | null;
          profile_version_used: number | null;
          source_urls: string[];
          last_fetched_at: string | null;
          verified_fields: Json;
          pending_ai_update: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          university_id: string;
          user_id: string;
          best_matching_programs?: Json | null;
          tuition_category?: TuitionCategory | null;
          tuition_annual_amount?: number | null;
          tuition_currency?: string | null;
          gpa_requirement?: string | null;
          english_requirement?: string | null;
          nationality_requirement?: string | null;
          credential_evaluation?: string | null;
          eligibility_tag?: EligibilityTag | null;
          eligibility_rationale?: string | null;
          profile_version_used?: number | null;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          university_id?: string;
          user_id?: string;
          best_matching_programs?: Json | null;
          tuition_category?: TuitionCategory | null;
          tuition_annual_amount?: number | null;
          tuition_currency?: string | null;
          gpa_requirement?: string | null;
          english_requirement?: string | null;
          nationality_requirement?: string | null;
          credential_evaluation?: string | null;
          eligibility_tag?: EligibilityTag | null;
          eligibility_rationale?: string | null;
          profile_version_used?: number | null;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      country_relocation_guides: {
        Row: {
          country_id: string;
          local_currency: string | null;
          psw_permit_name: string | null;
          psw_duration_months: number | null;
          psw_eligibility: string | null;
          psw_job_search_rules: string | null;
          work_hours_term_weekly: number | null;
          work_hours_break_weekly: number | null;
          work_rights_notes: string | null;
          student_wage_hourly_min: number | null;
          student_wage_hourly_typical: number | null;
          pr_min_years: number | null;
          pr_requirements: string | null;
          citizenship_min_years: number | null;
          citizenship_requirements: string | null;
          dual_citizenship_allowed: boolean | null;
          healthcare_summary: string | null;
          dependent_visa_rules: string | null;
          field_provenance: Json;
          source_urls: string[];
          last_fetched_at: string | null;
          verified_fields: Json;
          pending_ai_update: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          country_id: string;
          local_currency?: string | null;
          psw_permit_name?: string | null;
          psw_duration_months?: number | null;
          psw_eligibility?: string | null;
          psw_job_search_rules?: string | null;
          work_hours_term_weekly?: number | null;
          work_hours_break_weekly?: number | null;
          work_rights_notes?: string | null;
          student_wage_hourly_min?: number | null;
          student_wage_hourly_typical?: number | null;
          pr_min_years?: number | null;
          pr_requirements?: string | null;
          citizenship_min_years?: number | null;
          citizenship_requirements?: string | null;
          dual_citizenship_allowed?: boolean | null;
          healthcare_summary?: string | null;
          dependent_visa_rules?: string | null;
          field_provenance?: Json;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          country_id?: string;
          local_currency?: string | null;
          psw_permit_name?: string | null;
          psw_duration_months?: number | null;
          psw_eligibility?: string | null;
          psw_job_search_rules?: string | null;
          work_hours_term_weekly?: number | null;
          work_hours_break_weekly?: number | null;
          work_rights_notes?: string | null;
          student_wage_hourly_min?: number | null;
          student_wage_hourly_typical?: number | null;
          pr_min_years?: number | null;
          pr_requirements?: string | null;
          citizenship_min_years?: number | null;
          citizenship_requirements?: string | null;
          dual_citizenship_allowed?: boolean | null;
          healthcare_summary?: string | null;
          dependent_visa_rules?: string | null;
          field_provenance?: Json;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      city_relocation_guides: {
        Row: {
          city_id: string;
          cost_currency: string | null;
          rent_shared_room_monthly: number | null;
          rent_studio_monthly: number | null;
          groceries_monthly: number | null;
          transit_pass_monthly: number | null;
          insurance_monthly: number | null;
          local_language_for_jobs: string | null;
          graduate_job_market: string | null;
          safety_summary: string | null;
          climate_summary: string | null;
          field_provenance: Json;
          source_urls: string[];
          last_fetched_at: string | null;
          verified_fields: Json;
          pending_ai_update: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          city_id: string;
          cost_currency?: string | null;
          rent_shared_room_monthly?: number | null;
          rent_studio_monthly?: number | null;
          groceries_monthly?: number | null;
          transit_pass_monthly?: number | null;
          insurance_monthly?: number | null;
          local_language_for_jobs?: string | null;
          graduate_job_market?: string | null;
          safety_summary?: string | null;
          climate_summary?: string | null;
          field_provenance?: Json;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          city_id?: string;
          cost_currency?: string | null;
          rent_shared_room_monthly?: number | null;
          rent_studio_monthly?: number | null;
          groceries_monthly?: number | null;
          transit_pass_monthly?: number | null;
          insurance_monthly?: number | null;
          local_language_for_jobs?: string | null;
          graduate_job_market?: string | null;
          safety_summary?: string | null;
          climate_summary?: string | null;
          field_provenance?: Json;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      country_visa_assessments: {
        Row: {
          id: string;
          country_id: string;
          user_id: string;
          passport_country_id: string | null;
          student_visa_name: string | null;
          visa_rules_summary: string | null;
          financial_proof_amount: number | null;
          financial_proof_currency: string | null;
          financial_proof_period: string | null;
          financial_proof_method: string | null;
          visa_fee_amount: number | null;
          visa_fee_currency: string | null;
          processing_days_min: number | null;
          processing_days_max: number | null;
          required_documents: string[];
          scholarship_eligibility: string | null;
          profile_version_used: number | null;
          field_provenance: Json;
          source_urls: string[];
          last_fetched_at: string | null;
          verified_fields: Json;
          pending_ai_update: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          country_id: string;
          user_id: string;
          passport_country_id?: string | null;
          student_visa_name?: string | null;
          visa_rules_summary?: string | null;
          financial_proof_amount?: number | null;
          financial_proof_currency?: string | null;
          financial_proof_period?: string | null;
          financial_proof_method?: string | null;
          visa_fee_amount?: number | null;
          visa_fee_currency?: string | null;
          processing_days_min?: number | null;
          processing_days_max?: number | null;
          required_documents?: string[];
          scholarship_eligibility?: string | null;
          profile_version_used?: number | null;
          field_provenance?: Json;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          country_id?: string;
          user_id?: string;
          passport_country_id?: string | null;
          student_visa_name?: string | null;
          visa_rules_summary?: string | null;
          financial_proof_amount?: number | null;
          financial_proof_currency?: string | null;
          financial_proof_period?: string | null;
          financial_proof_method?: string | null;
          visa_fee_amount?: number | null;
          visa_fee_currency?: string | null;
          processing_days_min?: number | null;
          processing_days_max?: number | null;
          required_documents?: string[];
          scholarship_eligibility?: string | null;
          profile_version_used?: number | null;
          field_provenance?: Json;
          source_urls?: string[];
          last_fetched_at?: string | null;
          verified_fields?: Json;
          pending_ai_update?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      city_plans: {
        Row: {
          id: string;
          country_id: string;
          city_id: string;
          priority_rank: number | null;
          shared_notes: string | null;
          campus_transit_notes: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          country_id: string;
          city_id: string;
          priority_rank?: number | null;
          shared_notes?: string | null;
          campus_transit_notes?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          country_id?: string;
          city_id?: string;
          priority_rank?: number | null;
          shared_notes?: string | null;
          campus_transit_notes?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      shortlist_items: {
        Row: {
          id: string;
          city_plan_id: string;
          university_id: string;
          added_by: string | null;
          priority_rank: number | null;
          shared_notes: string | null;
          campus_distance_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          city_plan_id: string;
          university_id: string;
          added_by?: string | null;
          priority_rank?: number | null;
          shared_notes?: string | null;
          campus_distance_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          city_plan_id?: string;
          university_id?: string;
          added_by?: string | null;
          priority_rank?: number | null;
          shared_notes?: string | null;
          campus_distance_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_applications: {
        Row: {
          id: string;
          shortlist_item_id: string;
          user_id: string;
          status: ApplicationStatus;
          status_changed_at: string;
          program_id: string | null;
          program_url: string | null;
          program_url_status: LinkStatus | null;
          portal_url: string | null;
          portal_url_status: LinkStatus | null;
          portal_type: PortalType | null;
          portal_reference_id: string | null;
          target_intake: string | null;
          deadline: string | null;
          shared_notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          shortlist_item_id: string;
          user_id?: string;
          status?: ApplicationStatus;
          status_changed_at?: string;
          program_id?: string | null;
          program_url?: string | null;
          program_url_status?: LinkStatus | null;
          portal_url?: string | null;
          portal_url_status?: LinkStatus | null;
          portal_type?: PortalType | null;
          portal_reference_id?: string | null;
          target_intake?: string | null;
          deadline?: string | null;
          shared_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          shortlist_item_id?: string;
          user_id?: string;
          status?: ApplicationStatus;
          status_changed_at?: string;
          program_id?: string | null;
          program_url?: string | null;
          program_url_status?: LinkStatus | null;
          portal_url?: string | null;
          portal_url_status?: LinkStatus | null;
          portal_type?: PortalType | null;
          portal_reference_id?: string | null;
          target_intake?: string | null;
          deadline?: string | null;
          shared_notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      application_checklists: {
        Row: {
          id: string;
          application_id: string;
          user_id: string;
          item_key: ChecklistItemKey;
          label: string;
          is_done: boolean;
          done_at: string | null;
          due_date: string | null;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          application_id: string;
          user_id?: string;
          item_key: ChecklistItemKey;
          label: string;
          is_done?: boolean;
          done_at?: string | null;
          due_date?: string | null;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          application_id?: string;
          user_id?: string;
          item_key?: ChecklistItemKey;
          label?: string;
          is_done?: boolean;
          done_at?: string | null;
          due_date?: string | null;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      application_private_notes: {
        Row: {
          application_id: string;
          user_id: string;
          body: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          application_id: string;
          user_id?: string;
          body?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          application_id?: string;
          user_id?: string;
          body?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      fx_rates: {
        Row: {
          currency: string;
          rate_per_usd: number;
          as_of: string;
          source: "open.er-api.com" | "fawazahmed0/currency-api";
          updated_at: string;
        };
        Insert: {
          currency: string;
          rate_per_usd: number;
          as_of: string;
          source: "open.er-api.com" | "fawazahmed0/currency-api";
          updated_at?: string;
        };
        Update: {
          currency?: string;
          rate_per_usd?: number;
          as_of?: string;
          source?: "open.er-api.com" | "fawazahmed0/currency-api";
          updated_at?: string;
        };
        Relationships: [];
      };
      ai_usage_log: {
        Row: {
          id: number;
          user_id: string;
          operation: AiOperation;
          target_ref: string | null;
          usage_month: string;
          grounded_queries: number;
          prompt_tokens: number | null;
          output_tokens: number | null;
          outcome: AiCallOutcome;
          error_code: string | null;
          created_at: string;
          completed_at: string | null;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [];
      };
      user_documents: {
        Row: {
          id: string;
          user_id: string;
          category: DocumentCategory;
          title: string;
          file_name: string;
          file_path: string;
          mime_type: string;
          file_size_bytes: number;
          is_shared_with_partner: boolean;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          category: DocumentCategory;
          title: string;
          file_name: string;
          file_path: string;
          mime_type: string;
          file_size_bytes: number;
          is_shared_with_partner?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          category?: DocumentCategory;
          title?: string;
          file_name?: string;
          file_path?: string;
          mime_type?: string;
          file_size_bytes?: number;
          is_shared_with_partner?: boolean;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      my_active_applications: {
        Row: {
          id: string;
          shortlist_item_id: string;
          user_id: string;
          status: ApplicationStatus;
          status_changed_at: string;
          program_id: string | null;
          program_url: string | null;
          program_url_status: LinkStatus | null;
          portal_url: string | null;
          portal_url_status: LinkStatus | null;
          portal_type: PortalType | null;
          portal_reference_id: string | null;
          target_intake: string | null;
          deadline: string | null;
          shared_notes: string | null;
          created_at: string;
          updated_at: string;
          university_id: string;
          city_plan_id: string;
          university_name: string;
          country_id: string;
          city_id: string;
        };
        Relationships: [];
      };
    };
    Functions: {
      is_allowed_user: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      normalize_text: {
        Args: { input: string };
        Returns: string | null;
      };
      shortlist_university: {
        Args: {
          p_university_id: string;
          p_priority_rank?: number | null;
          p_shared_notes?: string | null;
        };
        Returns: {
          shortlist_item_id: string;
          city_plan_id: string;
          application_id: string;
        }[];
      };
      ai_quota_limits: {
        Args: Record<PropertyKey, never>;
        Returns: {
          max_calls: number;
          max_grounded_queries: number;
        }[];
      };
      ai_quota_status: {
        Args: Record<PropertyKey, never>;
        Returns: {
          usage_month: string;
          calls_used: number;
          calls_cap: number;
          grounded_queries_used: number;
          grounded_queries_cap: number;
        }[];
      };
      reserve_ai_call: {
        Args: {
          p_operation: AiOperation;
          p_target_ref?: string | null;
          p_estimated_queries?: number;
        };
        Returns: number;
      };
      complete_ai_call: {
        Args: {
          p_id: number;
          p_outcome: AiCallOutcome;
          p_grounded_queries: number;
          p_prompt_tokens?: number | null;
          p_output_tokens?: number | null;
          p_error_code?: string | null;
        };
        Returns: undefined;
      };
      set_city_cover: {
        Args: {
          p_city_id: string;
          p_image_url: string | null;
          p_image_source: string | null;
          p_fetched_at?: string | null;
        };
        Returns: boolean;
      };
    };
    Enums: {
      application_status: ApplicationStatus;
      portal_type: PortalType;
      eligibility_tag: EligibilityTag;
      link_status: LinkStatus;
      degree_level: DegreeLevel;
      record_source: RecordSource;
      tuition_category: TuitionCategory;
      english_test_type: EnglishTestType;
      checklist_item_key: ChecklistItemKey;
      ai_operation: AiOperation;
      ai_call_outcome: AiCallOutcome;
    };
    CompositeTypes: Record<string, never>;
  };
}
