-- ============================================================================
-- Final Release: Dedicated Full-Screen AI Study Chatbot (/chat)
-- ============================================================================

create table if not exists public.ai_chat_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  title text not null default 'New Study Chat',
  mode text not null default 'explain' check (
    mode in ('explain', 'quick_revision', 'step_by_step', 'board_keywords')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_chat_threads_user_updated
  on public.ai_chat_threads(user_id, updated_at desc);

create table if not exists public.ai_chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.ai_chat_threads(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  attachment_name text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_chat_messages_thread_created
  on public.ai_chat_messages(thread_id, created_at asc);
