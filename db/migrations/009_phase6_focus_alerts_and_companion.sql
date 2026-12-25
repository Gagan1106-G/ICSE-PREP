-- ============================================================================
-- Phase 6.1: Live Parent Focus Notifications & Interactive Study Companion
-- ============================================================================

create table if not exists public.study_focus_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  session_id text not null default '',
  event_type text not null check (
    event_type in ('session_start', 'tab_switch', 'idle_warning', 'returned_focus', 'session_end')
  ),
  page_path text not null default '/',
  context_label text not null default 'Study Session',
  away_seconds integer not null default 0,
  tab_switch_count integer not null default 0,
  focused_minutes integer not null default 0,
  details text not null default '',
  alert_sent_channels jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_study_focus_user_created
  on public.study_focus_events(user_id, created_at desc);

create table if not exists public.parent_alert_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  parent_email text not null default '',
  telegram_chat_id text not null default '',
  notify_on_start boolean not null default true,
  notify_on_distraction boolean not null default true,
  notify_on_end boolean not null default true,
  distraction_threshold integer not null default 2,
  companion_avatar text not null default 'robot' check (companion_avatar in ('robot', 'doll')),
  companion_voice_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
