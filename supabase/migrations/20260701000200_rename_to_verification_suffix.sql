-- Rename tables created in the initial migration to use _verification suffix.
-- Run this if you already ran 20260701000100 against the shared QR Supabase.

-- Drop the old function first (it references guideline_chunks)
drop function if exists match_guideline_chunks(vector, int, text[]);

-- Rename tables
alter table if exists guideline_chunks      rename to guideline_chunks_verification;
alter table if exists verification_jobs     rename to verification_jobs_verification;
alter table if exists verification_reports  rename to verification_reports_verification;

-- Rename the indexes to match
alter index if exists guideline_chunks_program_idx       rename to guideline_chunks_verification_program_idx;
alter index if exists guideline_chunks_embedding_hnsw    rename to guideline_chunks_verification_embedding_hnsw;
alter index if exists verification_jobs_loan_id_idx      rename to verification_jobs_verification_loan_id_idx;
alter index if exists verification_jobs_run_by_idx       rename to verification_jobs_verification_run_by_idx;
alter index if exists verification_reports_loan_id_idx   rename to verification_reports_verification_loan_id_idx;

-- Re-create the RPC pointing at the renamed table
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
