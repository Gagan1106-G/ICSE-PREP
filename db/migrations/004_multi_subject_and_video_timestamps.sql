-- =============================================================================
-- Migration 004: Multi-Subject ICSE Class 10 Unlock & Video Chapter Timestamps
-- Safe to run on top of 001, 002, 003 (idempotent)
-- =============================================================================

-- 1. Add real YouTube chapter timestamp columns to topic_videos
alter table public.topic_videos
  add column if not exists chapters_json jsonb not null default '[]'::jsonb;

alter table public.topic_videos
  add column if not exists matched_start_seconds integer;

alter table public.topic_videos
  add column if not exists matched_chapter_label text;

-- 2. Unlock core ICSE Class 10 subjects (preserving existing Physics row)
insert into public.subjects (slug, name, cisce_code, is_active)
values
  ('physics', 'Physics', '52-1', true),
  ('chemistry', 'Chemistry', '52-2', true),
  ('biology', 'Biology', '52-3', true),
  ('mathematics', 'Mathematics', '51', true),
  ('computer-applications', 'Computer Applications', '86', true),
  ('english-language', 'English Language', '01-1', true),
  ('english-literature', 'English Literature', '01-2', true),
  ('history-civics', 'History & Civics', '50-1', true),
  ('geography', 'Geography', '50-2', true)
on conflict (slug)
do update set
  name = excluded.name,
  is_active = true;
