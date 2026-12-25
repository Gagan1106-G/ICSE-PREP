-- ============================================================================
-- Phase 4: Model Papers (2027 Blueprint + Difficulty Levels), Timed Test Mode,
-- Reports & Mark Disputes
-- ============================================================================

create table if not exists public.model_papers (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  created_by uuid references public.users(id) on delete set null,
  title text not null,
  subtitle text not null default '',
  difficulty text not null default 'medium'
    check (difficulty in ('easy', 'medium', 'hard')),
  paper_mode text not null default 'ai_pattern_paper'
    check (paper_mode in ('official_compiled', 'ai_pattern_paper')),
  content_origin text not null default 'ai_practice'
    check (content_origin in ('official_cisce', 'ai_practice')),
  total_marks numeric(5,1) not null default 80,
  duration_mins integer not null default 120,
  total_papers_analyzed integer not null default 0,
  reference_blueprint_title text not null default '',
  overall_competency_pct integer not null default 50,
  sections_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_model_papers_subject_created
  on public.model_papers(subject_id, created_at desc);

create table if not exists public.test_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  model_paper_id uuid references public.model_papers(id) on delete set null,
  paper_title text not null,
  difficulty text not null default 'medium'
    check (difficulty in ('easy', 'medium', 'hard')),
  content_origin text not null default 'ai_practice',
  total_marks numeric(5,1) not null default 80,
  duration_mins integer not null default 120,
  time_taken_secs integer not null default 0,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'submitted', 'graded')),
  paper_snapshot_json jsonb not null default '[]'::jsonb,
  answers_json jsonb not null default '{}'::jsonb,
  grading_json jsonb not null default '{}'::jsonb,
  score_obtained numeric(5,1) not null default 0,
  percentage numeric(5,1) not null default 0,
  started_at timestamptz not null default now(),
  submitted_at timestamptz
);

create index if not exists idx_test_attempts_user_started
  on public.test_attempts(user_id, started_at desc);

create table if not exists public.mark_disputes (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.test_attempts(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  question_id text not null,
  question_number text not null,
  question_text text not null,
  student_answer text not null default '',
  awarded_marks numeric(5,1) not null default 0,
  max_marks numeric(5,1) not null default 1,
  student_reason text not null,
  status text not null default 're_evaluated'
    check (status in ('open', 're_evaluated', 'resolved')),
  ai_review_notes text,
  revised_marks numeric(5,1),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_mark_disputes_attempt
  on public.mark_disputes(attempt_id, created_at desc);
