-- Enable pgvector if not already enabled
create extension if not exists vector;

-- ── guideline_chunks_verification ────────────────────────────────────────────
-- One row per ~800-token chunk from a guideline PDF.
create table if not exists guideline_chunks_verification (
  id            uuid        primary key default gen_random_uuid(),
  program       text        not null,   -- e.g. 'fha', 'conforming'
  section       text,
  page          int,
  content       text        not null,
  embedding     vector(1536),           -- text-embedding-3-small
  created_at    timestamptz default now()
);

create index if not exists guideline_chunks_verification_program_idx
  on guideline_chunks_verification(program);

create index if not exists guideline_chunks_verification_embedding_hnsw
  on guideline_chunks_verification using hnsw (embedding vector_cosine_ops)
  with (m = 16, ef_construction = 64);

-- ── match_guideline_chunks_verification RPC ───────────────────────────────────
create or replace function match_guideline_chunks_verification(
  query_embedding vector(1536),
  match_count     int     default 8,
  filter_programs text[]  default null
)
returns table (
  id        uuid,
  program   text,
  section   text,
  page      int,
  content   text,
  similarity float
)
language plpgsql
as $$
begin
  return query
  select
    gc.id,
    gc.program,
    gc.section,
    gc.page,
    gc.content,
    1 - (gc.embedding <=> query_embedding) as similarity
  from guideline_chunks_verification gc
  where
    gc.embedding is not null
    and (filter_programs is null or gc.program = any(filter_programs))
  order by gc.embedding <=> query_embedding
  limit match_count;
end;
$$;

-- ── verification_jobs_verification ────────────────────────────────────────────
create table if not exists verification_jobs_verification (
  id            uuid        primary key default gen_random_uuid(),
  loan_id       text        not null,
  status        text        not null default 'pending',
  step          text,
  report_json   jsonb,
  error         text,
  run_by        uuid        references auth.users(id),
  created_at    timestamptz default now(),
  completed_at  timestamptz
);

create index if not exists verification_jobs_verification_loan_id_idx
  on verification_jobs_verification(loan_id);

create index if not exists verification_jobs_verification_run_by_idx
  on verification_jobs_verification(run_by);

-- ── verification_reports_verification ────────────────────────────────────────
create table if not exists verification_reports_verification (
  id            uuid        primary key default gen_random_uuid(),
  loan_id       text        not null,
  run_by        uuid        references auth.users(id),
  verdict       text        not null,
  program_key   text        not null,
  report_json   jsonb       not null,
  created_at    timestamptz default now()
);

create index if not exists verification_reports_verification_loan_id_idx
  on verification_reports_verification(loan_id);
