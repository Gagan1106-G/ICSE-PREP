-- ============================================================================
-- Phase 5 Upgrade: Interactive Topic Flashcards & Two-Way Voice Viva Logs
-- ============================================================================

create table if not exists public.topic_flashcards (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references public.topics(id) on delete cascade,
  cards_json jsonb not null default '[]'::jsonb,
  content_origin text not null default 'ai_practice',
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (topic_id)
);

create table if not exists public.voice_viva_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  student_utterance text not null,
  tutor_reply text not null,
  comprehension_status text not null default 'partial'
    check (comprehension_status in ('understood', 'partial', 'needs_help')),
  focus_note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_voice_viva_user_topic
  on public.voice_viva_logs(user_id, topic_id, created_at desc);
