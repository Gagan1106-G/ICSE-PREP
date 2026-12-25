-- ============================================================================
-- Phase 5: Kannada Subject Unlock + Mistake Notebook (1/3/7/21d Spaced
-- Repetition), Study Planner & One-Page Revision Sheets
-- ============================================================================

-- 1. Unlock Kannada (ICSE Class 10 Second Language) alongside the 9 core subjects
insert into public.subjects (slug, name, cisce_code, is_active)
values ('kannada', 'Kannada', '07', true)
on conflict (slug)
do update set
  name = excluded.name,
  cisce_code = excluded.cisce_code,
  is_active = true;

-- 2. Mistake Notebook with 1 / 3 / 7 / 21-day spaced repetition
create table if not exists public.mistake_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  attempt_id uuid references public.test_attempts(id) on delete set null,
  chapter_name text not null default 'General',
  topic_name text not null default '',
  question_number text not null default '',
  question_text text not null,
  student_answer text not null default '',
  correct_answer text not null default '',
  mistake_reason text not null default 'Conceptual gap',
  marks_lost numeric(5,1) not null default 1,
  -- 0 = 1d, 1 = 3d, 2 = 7d, 3 = 21d, 4 = mastered
  review_stage integer not null default 0 check (review_stage between 0 and 4),
  next_review_at timestamptz not null default (now() + interval '1 day'),
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_mistake_entries_user_due
  on public.mistake_entries(user_id, review_stage, next_review_at asc);

-- 3. Personalized Study Plans
create table if not exists public.study_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  exam_date date not null,
  daily_hours numeric(3,1) not null default 3.0,
  focus_subject_ids jsonb not null default '[]'::jsonb,
  plan_days_json jsonb not null default '[]'::jsonb,
  completed_task_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_study_plans_user_created
  on public.study_plans(user_id, created_at desc);

-- 4. One-Page Revision Sheets (cached per subject + chapter)
create table if not exists public.revision_sheets (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_name text not null,
  title text not null,
  content_origin text not null default 'ai_practice',
  sheet_json jsonb not null default '{}'::jsonb,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (subject_id, chapter_name)
);

create index if not exists idx_revision_sheets_subject
  on public.revision_sheets(subject_id, chapter_name asc);
