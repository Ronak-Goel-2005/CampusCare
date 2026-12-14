export type UserRole = "student" | "finance_officer" | "admin" | "welfare_coordinator";

export type ApplicationStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "needs_information"
  | "resubmitted"
  | "approved"
  | "rejected"
  | "withdrawn";

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  full_name: string;
  student_id?: string | null;
  college?: string | null;
  degree?: string | null;
  branch?: string | null;
  enrolled: boolean;
}

export interface ProfileData extends AuthUser {
  phone?: string | null;
  academic_year?: string | null;
  current_semester?: number | null;
  annual_family_income?: number | null;
  outstanding_fees?: number | null;
  already_received_benefit: boolean;
  completion_percentage: number;
  missing_fields: { key: string; label: string }[];
  updated_at: string;
}

export interface RequiredDocumentSpec {
  key: string;
  label: string;
  required: boolean;
}

export interface ServiceFieldSpec {
  id?: string;
  field_key: string;
  label: string;
  field_type: string;
  required: boolean;
  options: string[];
  help_text?: string | null;
  sort_order?: number;
}

export interface EligibilityCriteriaItem {
  rule_key: string;
  field_key: string;
  operator: string;
  expected_value: unknown;
  description: string;
  failure_message: string;
}

interface ServiceGuideItem {
  title: string;
  detail: string;
}

export interface ServiceGuide {
  reasons: ServiceGuideItem[];
  preparation: string[];
  steps: ServiceGuideItem[];
  questions: ServiceGuideItem[];
}

export interface ServicePolicy {
  title: string;
  version: string;
  text: string;
}

export interface ServiceItem {
  id: string;
  slug: string;
  name: string;
  short_summary: string;
  description: string;
  category: string;
  processing_time: string;
  deadline_date?: string | null;
  max_amount_inr?: number | null;
  required_documents: RequiredDocumentSpec[];
  declaration_text?: string;
  is_active: boolean;
  active_rule_set_version?: number | null;
  fields?: ServiceFieldSpec[];
  eligibility_criteria?: EligibilityCriteriaItem[];
  guide?: ServiceGuide | null;
  policy?: ServicePolicy | null;
  latest_eligibility_check?: {
    id: string;
    eligible: boolean;
    rule_set_version: number;
    is_stale: boolean;
    stale_at?: string | null;
    created_at: string;
  } | null;
}

export interface ConditionEval {
  rule_key: string;
  field_key: string;
  actual_value: unknown;
  expected_value: unknown;
  operator: string;
  message: string;
}

export interface AlternativeServiceItem {
  service_id: string;
  service_slug: string;
  service_name: string;
  short_summary: string;
  processing_time: string;
  max_amount_inr?: number | null;
  rule_set_version: number;
  passed_conditions: string[];
  result_message: string;
}

export interface EligibilityResult {
  check_id?: string | null;
  service_slug: string;
  service_name: string;
  eligible: boolean;
  rule_set_id: string;
  rule_set_version: number;
  passed_conditions: ConditionEval[];
  failed_conditions: ConditionEval[];
  reasons: string[];
  result_message: string;
  alternative_services?: AlternativeServiceItem[];
  welfare_office_contact?: string;
}

export interface ApplicationDoc {
  id: string;
  document_type: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
}

export interface InformationRequestItem {
  id: string;
  reason: string;
  requested_items: string[];
  status: "open" | "resolved";
  student_response_note?: string | null;
  requested_by_name?: string;
  resolved_at?: string | null;
  created_at: string;
}

export interface TimelineEvent {
  id: string;
  action: string;
  title: string;
  from_status?: string | null;
  to_status: string;
  note?: string | null;
  actor_name: string;
  actor_role: string;
  created_at: string;
}

export interface ApplicationDetail {
  id: string;
  reference_number: string;
  student_id: string;
  service_id: string;
  service_slug: string;
  service_name: string;
  required_documents: RequiredDocumentSpec[];
  declaration_text: string;
  service_fields: ServiceFieldSpec[];
  status: ApplicationStatus;
  version: number;
  status_label: string;
  status_headline: string;
  next_action: string;
  form_data: Record<string, unknown>;
  declaration_accepted: boolean;
  declaration_accepted_at?: string | null;
  eligibility_check_id?: string | null;
  eligibility_passed?: boolean | null;
  eligibility_stale?: boolean;
  eligibility_stale_at?: string | null;
  submitted_at?: string | null;
  decided_at?: string | null;
  max_amount_inr?: number | null;
  approved_amount_inr?: number | null;
  created_at: string;
  updated_at: string;
  documents: ApplicationDoc[];
  information_requests: InformationRequestItem[];
  open_information_request?: {
    id: string;
    reason: string;
    requested_items: string[];
    created_at: string;
  } | null;
  timeline: TimelineEvent[];
  student?: ProfileData & { email?: string | null };
  eligibility_detail?: {
    rule_set_version: number;
    eligible: boolean;
    passed_conditions: string[];
    failed_conditions: string[];
    result_message: string;
    checked_at: string;
  };
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  link_url?: string | null;
  read_at?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface PolicyCitation {
  chunk_id: string;
  document_id: string;
  title: string;
  source_name: string;
  version_label: string;
  excerpt: string;
  score: number;
}

export interface AssistantResponse {
  session_id?: string | null;
  answer: string;
  abstained: boolean;
  citations: PolicyCitation[];
  provider: string;
  human_support_contact: string;
}
