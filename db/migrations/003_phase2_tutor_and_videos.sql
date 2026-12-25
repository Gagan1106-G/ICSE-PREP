-- =============================================================================
-- Migration 003: Phase 2 — AI Tutor Mastery, Sessions & Safe YouTube Videos
-- Safe to run on top of 001 & 002 (idempotent)
-- =============================================================================

create table if not exists public.student_topic_mastery (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  diagnostic_score numeric(5,2),
  mastery_score numeric(5,2) not null default 0,
  current_stage integer not null default 0 check (current_stage between 0 and 4),
  weak_areas jsonb not null default '[]'::jsonb,
  completed_stages jsonb not null default '[]'::jsonb,
  last_practiced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, topic_id)
);

create index if not exists idx_mastery_user_subject
  on public.student_topic_mastery(user_id, subject_id);

create table if not exists public.tutor_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  stage integer not null default 0,
  messages jsonb not null default '[]'::jsonb,
  lesson_cache jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, topic_id)
);

create table if not exists public.approved_youtube_channels (
  id uuid primary key default gen_random_uuid(),
  channel_id text not null unique,
  channel_title text not null,
  notes text,
  added_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.topic_videos (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  youtube_video_id text not null,
  title text not null,
  channel_id text not null,
  channel_title text not null,
  thumbnail_url text not null,
  duration_text text,
  description text,
  approval_status text not null default 'approved'
    check (approval_status in ('pending', 'approved', 'rejected')),
  fetched_by uuid references public.users(id) on delete set null,
  approved_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (topic_id, youtube_video_id)
);

create index if not exists idx_topic_videos_topic_status
  on public.topic_videos(topic_id, approval_status);
