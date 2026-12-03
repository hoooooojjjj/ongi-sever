-- Supabase pgvector knowledge base for high-risk letter analysis (reference-only RAG).
-- Supports 3 source tiers: official_guideline, academic_case, and future staff_confirmed_case.
begin;

create schema if not exists extensions;
create extension if not exists vector with schema extensions;

create table if not exists public.risk_knowledge_chunks (
  id text primary key,
  source_type text not null check (
    source_type in (
      'official_guideline',
      'academic_case',
      'staff_confirmed_case'
    )
  ),
  risk_domain text not null,
  polarity text not null check (
    polarity in ('risk_indicator', 'boundary_non_risk')
  ),
  title text not null,
  source_org text not null,
  source_title text not null,
  source_url text,
  summary text not null,
  decision_point text not null,
  example_expressions jsonb not null default '[]'::jsonb check (
    jsonb_typeof(example_expressions) = 'array'
  ),
  counter_examples jsonb not null default '[]'::jsonb check (
    jsonb_typeof(counter_examples) = 'array'
  ),
  content_hash text not null,
  embedding extensions.vector(768) not null,
  status text not null default 'active' check (
    status in ('active', 'archived', 'pending_review')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists risk_knowledge_chunks_embedding_hnsw
  on public.risk_knowledge_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

create index if not exists risk_knowledge_chunks_active_source
  on public.risk_knowledge_chunks (status, source_type);

alter table public.risk_knowledge_chunks enable row level security;
revoke all on public.risk_knowledge_chunks from public, anon, authenticated;
grant all on public.risk_knowledge_chunks to service_role;

create or replace function public.match_risk_knowledge_chunks(
  p_query_embedding extensions.vector(768),
  p_match_threshold double precision default 0.60,
  p_match_count integer default 4,
  p_allowed_source_types text[] default array[
    'official_guideline',
    'academic_case',
    'staff_confirmed_case'
  ]
)
returns table (
  id text,
  source_type text,
  risk_domain text,
  polarity text,
  title text,
  source_org text,
  source_title text,
  source_url text,
  summary text,
  decision_point text,
  example_expressions jsonb,
  counter_examples jsonb,
  similarity double precision
)
language sql
stable
set search_path = public, extensions
as $$
  select
    c.id,
    c.source_type,
    c.risk_domain,
    c.polarity,
    c.title,
    c.source_org,
    c.source_title,
    c.source_url,
    c.summary,
    c.decision_point,
    c.example_expressions,
    c.counter_examples,
    (1 - (c.embedding <=> p_query_embedding))::double precision as similarity
  from public.risk_knowledge_chunks c
  where c.status = 'active'
    and c.source_type = any(p_allowed_source_types)
    and (1 - (c.embedding <=> p_query_embedding)) >= p_match_threshold
  order by c.embedding <=> p_query_embedding asc
  limit greatest(1, least(coalesce(p_match_count, 4), 20));
$$;

revoke all on function public.match_risk_knowledge_chunks(
  extensions.vector(768),
  double precision,
  integer,
  text[]
) from public, anon, authenticated;

grant execute on function public.match_risk_knowledge_chunks(
  extensions.vector(768),
  double precision,
  integer,
  text[]
) to service_role;

commit;
