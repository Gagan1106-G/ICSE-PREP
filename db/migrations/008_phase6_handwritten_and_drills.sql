-- ============================================================================
-- Phase 6: Handwritten Answer Sheet OCR Grading & Diagram/Map Labeling Drills
-- ============================================================================

create table if not exists public.handwritten_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_name text not null default 'General',
  question_text text not null default '',
  max_marks numeric(5,2) not null default 3,
  score_awarded numeric(5,2) not null default 0,
  percentage numeric(5,2) not null default 0,
  file_name text not null default '',
  transcribed_text text not null default '',
  feedback_json jsonb not null default '{}'::jsonb,
  content_origin text not null default 'ai_practice',
  created_at timestamptz not null default now()
);

create index if not exists idx_handwritten_user_created
  on public.handwritten_submissions(user_id, created_at desc);

create table if not exists public.diagram_drill_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  drill_id text not null,
  drill_title text not null,
  score integer not null default 0,
  total integer not null default 0,
  percentage numeric(5,2) not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_diagram_drills_user_created
  on public.diagram_drill_attempts(user_id, created_at desc);
