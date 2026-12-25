export type UserRole = "student" | "admin" | "parent" | "teacher";

export type DocType =
  | "syllabus"
  | "board_paper"
  | "specimen_paper"
  | "pupil_performance";

export type ExtractionStatus =
  | "uploaded"
  | "extracting"
  | "needs_review"
  | "published"
  | "failed";

export type QuestionType =
  | "mcq"
  | "short_answer"
  | "numerical"
  | "diagram"
  | "give_reason"
  | "structured"
  | "assertion_reason";

export type ContentOrigin = "official" | "ai_practice";

export type SolutionOrigin =
  | "none"
  | "official_cisce"
  | "ai_unverified"
  | "admin_verified";

export type ReviewStatus = "draft" | "in_review" | "published" | "rejected";

export interface Profile {
  id: string;
  role: UserRole;
  display_name: string;
  target_exam_year: number;
}

export interface Subject {
  id: string;
  slug: string;
  name: string;
  cisce_code: string;
  is_active: boolean;
}

export interface ValidationSummary {
  total_questions: number;
  auto_verified_count: number;
  needs_attention_count: number;
  diagrams_cropped_count: number;
  solutions_generated_count: number;
  topics_identified_count?: number;
  extracted_marks_sum: number;
}

export interface PaperMeta {
  total_marks?: number;
  duration_mins?: number;
  reading_time_mins?: number;
  section_rules?: Array<{
    section: string;
    compulsory: boolean;
    instructions: string;
    marks?: number;
  }>;
  validation_summary?: ValidationSummary;
}

export interface DocumentRecord {
  id: string;
  subject_id: string;
  subject_name?: string;
  subject_slug?: string;
  doc_type: DocType;
  exam_year: number;
  title: string;
  storage_path: string;
  file_size_bytes: number | null;
  page_count: number | null;
  extraction_status: ExtractionStatus;
  extraction_error: string | null;
  paper_meta: PaperMeta;
  uploaded_by: string | null;
  published_at: string | null;
  created_at: string;
}

export interface ChapterRecord {
  id: string;
  subject_id: string;
  syllabus_doc_id: string | null;
  chapter_number: number;
  name: string;
  official_notes: string | null;
  review_status: "draft" | "published";
  sort_order: number;
}

export interface TopicRecord {
  id: string;
  chapter_id: string;
  name: string;
  subtopics: string[];
  learning_outcomes: string | null;
  review_status: "draft" | "published";
  sort_order: number;
}

export interface MarkingSchemeStep {
  step: number;
  marks: number;
  expected_point: string;
  examiner_tip?: string;
}

export interface QuestionRecord {
  id: string;
  document_id: string | null;
  subject_id: string;
  chapter_id: string | null;
  topic_id: string | null;
  content_origin: ContentOrigin;
  exam_year: number;
  section: string;
  question_number: string;
  page_number: number | null;
  question_text: string;
  diagram_paths: string[];
  has_diagram: boolean;
  diagram_bbox?: number[] | null;
  marks: number;
  question_type: QuestionType;
  is_competency_based: boolean;
  options: string[];
  correct_answer: string | null;
  marking_scheme_steps: MarkingSchemeStep[];
  solution_origin: SolutionOrigin;
  examiner_comments: string | null;
  validation_flags?: string[];
  auto_verified?: boolean;
  review_status: ReviewStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  sort_order: number;
}

// =============================================================================
// Phase 2: AI Tutor & Approved YouTube Safe Videos Types
// =============================================================================

export interface StudentTopicMastery {
  id: string;
  user_id: string;
  subject_id: string;
  chapter_id: string;
  topic_id: string;
  diagnostic_score: number | null;
  mastery_score: number;
  current_stage: number;
  weak_areas: string[];
  completed_stages: number[];
  last_practiced_at: string;
}

export interface TutorDiagnosticQuestion {
  id: number;
  skill_tag: "recall" | "conceptual" | "application" | "numerical";
  sub_concept: string;
  question: string;
  options: string[];
  correct_index: number;
  explanation: string;
}

export interface TutorLessonPack {
  stage1_concept: {
    title: string;
    summary: string;
    intuition_analogy: string;
    key_definitions: Array<{ term: string; definition: string }>;
    formulas_and_units: Array<{ formula: string; meaning: string; si_unit: string }>;
    syllabus_scope_note: string;
  };
  stage2_worked_example: {
    question_text: string;
    marks: number;
    steps: MarkingSchemeStep[];
    final_answer: string;
    common_pitfalls: string[];
  };
  stage3_guided_practice: {
    prompt: string;
    marks: number;
    hint: string;
    expected_key_points: string[];
    model_answer: string;
  };
  stage4_checkpoint: Array<{
    id: number;
    question: string;
    options: string[];
    correct_index: number;
    explanation: string;
  }>;
}

export interface TutorChatMessage {
  role: "student" | "tutor";
  content: string;
  created_at: string;
}

export interface VideoChapterTimestamp {
  seconds: number;
  time_label: string;
  label: string;
}

export interface TopicVideoRecord {
  id: string;
  subject_id: string;
  chapter_id: string | null;
  topic_id: string;
  youtube_video_id: string;
  title: string;
  channel_id: string;
  channel_title: string;
  thumbnail_url: string;
  duration_text: string | null;
  description: string | null;
  chapters_json?: VideoChapterTimestamp[];
  matched_start_seconds?: number | null;
  matched_chapter_label?: string | null;
  approval_status: "pending" | "approved" | "rejected";
  created_at: string;
}

export interface ApprovedYoutubeChannelRecord {
  id: string;
  channel_id: string;
  channel_title: string;
  notes: string | null;
  created_at: string;
}
