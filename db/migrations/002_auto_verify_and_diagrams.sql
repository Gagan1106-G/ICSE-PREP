-- =============================================================================
-- Migration 002: Auto-Verification Flags & Diagram Bounding Box Metadata
-- Safe to run on top of 001_phase1_postgres.sql (idempotent)
-- =============================================================================

alter table public.questions
  add column if not exists validation_flags jsonb not null default '[]'::jsonb;

alter table public.questions
  add column if not exists auto_verified boolean not null default false;

alter table public.questions
  add column if not exists diagram_bbox jsonb;
