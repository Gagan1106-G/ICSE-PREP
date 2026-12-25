-- =============================================================================
-- ICSE Class 10 Board Prep — Phase 1 Standalone PostgreSQL Schema
-- Core rule: Official material comes strictly from uploaded documents.
-- Zero invented questions, syllabus topics, or marking schemes.
-- =============================================================================

create extension if not exists pgcrypto;

-- Enable pgvector automatically if installed on the PostgreSQL server
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'vector') then
    create extension if not exists vector;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 1. Users (Minimal Personal Data + Roles)
-- -----------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  role text not null default 'student' check (role in ('student', 'admin', 'parent', 'teacher')),
  display_name text not null default '',
  target_exam_year int not null default 2027,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 2. Subjects (Seeded with Physics only; zero invented syllabus/questions)
-- -----------------------------------------------------------------------------
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null unique,
  cisce_code text not null default '52',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.subjects (slug, name, cisce_code, is_active)
values ('physics', 'Physics', '52', true)
on conflict (slug) do nothing;

-- -----------------------------------------------------------------------------
-- 3. Official Documents (Syllabus, Board Papers 2023-2026, 2027 Specimen, Pupil Performance)
-- -----------------------------------------------------------------------------
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  doc_type text not null check (doc_type in ('syllabus', 'board_paper', 'specimen_paper', 'pupil_performance')),
  exam_year int not null check (exam_year between 2020 and 2030),
  title text not null,
  storage_path text not null,
  file_size_bytes bigint,
  page_count int,
  extraction_status text not null default 'uploaded'
    check (extraction_status in ('uploaded', 'extracting', 'needs_review', 'published', 'failed')),
  extraction_error text,
  paper_meta jsonb not null default '{}'::jsonb,
  uploaded_by uuid references public.users(id) on delete set null,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_documents_subject_type_year
  on public.documents (subject_id, doc_type, exam_year desc);

-- -----------------------------------------------------------------------------
-- 4. Official Syllabus Taxonomy (Chapters & Topics extracted from syllabus PDF)
-- -----------------------------------------------------------------------------
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  syllabus_doc_id uuid references public.documents(id) on delete set null,
  chapter_number int not null,
  name text not null,
  official_notes text,
  review_status text not null default 'draft' check (review_status in ('draft', 'published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (subject_id, chapter_number)
);

create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  name text not null,
  subtopics jsonb not null default '[]'::jsonb,
  learning_outcomes text,
  review_status text not null default 'draft' check (review_status in ('draft', 'published')),
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  unique (chapter_id, name)
);

create index if not exists idx_topics_chapter on public.topics (chapter_id, sort_order);

-- -----------------------------------------------------------------------------
-- 5. Document Chunks + Vector / Embedding Storage (Ready for Phase 2 RAG)
-- -----------------------------------------------------------------------------
create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  page_number int,
  chunk_type text not null default 'syllabus'
    check (chunk_type in ('syllabus', 'examiner_comment', 'marking_scheme', 'paper_context')),
  content text not null,
  embedding_json jsonb,
  created_at timestamptz not null default now()
);

-- Add native pgvector column & HNSW index when pgvector extension is present
do $$
begin
  if exists (select 1 from pg_extension where extname = 'vector') then
    if not exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'document_chunks' and column_name = 'embedding'
    ) then
      alter table public.document_chunks add column embedding vector(768);
    end if;
    execute 'create index if not exists idx_document_chunks_embedding on public.document_chunks using hnsw (embedding vector_cosine_ops)';
  end if;
end $$;

create index if not exists idx_document_chunks_doc on public.document_chunks (document_id);

-- -----------------------------------------------------------------------------
-- 6. Extracted Questions & Step-Wise Marking Schemes
-- -----------------------------------------------------------------------------
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references public.documents(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  topic_id uuid references public.topics(id) on delete set null,
  content_origin text not null default 'official' check (content_origin in ('official', 'ai_practice')),
  exam_year int not null,
  section text not null default 'Section A',
  question_number text not null,
  page_number int,
  question_text text not null,
  diagram_paths text[] not null default '{}',
  has_diagram boolean not null default false,
  marks numeric(4,1) not null default 1.0 check (marks > 0),
  question_type text not null default 'short_answer'
    check (question_type in (
      'mcq',
      'short_answer',
      'numerical',
      'diagram',
      'give_reason',
      'structured',
      'assertion_reason'
    )),
  is_competency_based boolean not null default false,
  options jsonb not null default '[]'::jsonb,
  correct_answer text,
  marking_scheme_steps jsonb not null default '[]'::jsonb,
  solution_origin text not null default 'none'
    check (solution_origin in ('none', 'official_cisce', 'ai_unverified', 'admin_verified')),
  examiner_comments text,
  review_status text not null default 'draft'
    check (review_status in ('draft', 'in_review', 'published', 'rejected')),
  reviewed_by uuid references public.users(id) on delete set null,
  reviewed_at timestamptz,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_questions_doc on public.questions (document_id, sort_order);
create index if not exists idx_questions_filters
  on public.questions (subject_id, review_status, exam_year, chapter_id, topic_id);
