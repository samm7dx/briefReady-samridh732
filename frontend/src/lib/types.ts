export type FindingCategory = "confirmed" | "unclear" | "missing";

export type FindingState = "verified" | "needs_review" | "user_edited";

export type EvidenceKind = "source_quote" | "catalogue";

export interface Evidence {
  kind: EvidenceKind;
  quote: string | null;
  start: number | null;
  end: number | null;
  source: "original_request" | "catalogue";
}

export interface Finding {
  id: string;
  category: FindingCategory;
  state: FindingState;
  field_id: string;
  title: string;
  description: string;
  rationale: string;
  evidence: Evidence[];
  conflict_group_id: string | null;
}

export interface Deliverable {
  id: string;
  title: string;
  description: string;
  source_finding_ids: string[];
  kind: "confirmed_scope" | "clarification_task";
  initial_checked: boolean;
}

export interface ClientQuestion {
  id: string;
  text: string;
  linked_finding_ids: string[];
  priority: "P1" | "P2" | "P3" | null;
  priority_reason: string | null;
}

export interface EditableBriefField {
  id: string;
  label: string;
  value: string;
  status: "confirmed" | "to_be_confirmed" | "user_edited";
  source_finding_ids: string[];
}

export interface EditableBrief {
  title: string;
  draft_label: "Draft — review before sharing";
  fields: EditableBriefField[];
  deliverable_ids: string[];
  question_ids: string[];
}

export interface ReviewItem {
  id: string;
  code:
    | "EVIDENCE_NOT_FOUND"
    | "AMBIGUOUS_SPAN"
    | "SEMANTIC_REVIEW"
    | "OUTPUT_DROPPED";
  message: string;
  related_finding_id: string | null;
}

export interface GenerateBriefRequest {
  request_text: string;
  client_language: string;
  output_language: string;
  question_language: string;
  guided_answers?: GuidedAnswers;
  workflow_resolutions?: WorkflowResolution[];
}

export interface WorkflowResolution {
  conflict_id: string;
  quote: string;
  start: number;
  end: number;
  previous_alternative?: string;
}

export interface GuidedAnswers {
  version: 1;
  answers: { question_id: string; question: string; answer: string }[];
}

export interface GenerateBriefResponse {
  contract_version: "1.0.0";
  original_request: string;
  client_language: string;
  output_language: string;
  question_language: string;
  findings: Finding[];
  editable_brief: EditableBrief;
  deliverables: Deliverable[];
  client_questions: ClientQuestion[];
  review_items: ReviewItem[];
}

export interface ApiErrorDetail {
  code: string;
  message: string;
  retryable: boolean;
  request_id: string;
}

export interface ApiErrorEnvelope {
  error: ApiErrorDetail;
}

export interface LocalFinding extends Finding {
  edited?: boolean;
  originalCategory?: FindingCategory;
}

export interface LocalDeliverable extends Deliverable {
  checked: boolean;
}

export interface LocalWorkspaceState {
  originalRequest: string;
  clientLanguage: string;
  outputLanguage: string;
  questionLanguage: string;
  briefTitle: string;
  draftLabel: "Draft — review before sharing";
  fields: EditableBriefField[];
  findings: LocalFinding[];
  deliverables: LocalDeliverable[];
  questions: ClientQuestion[];
  reviewItems: ReviewItem[];
}
