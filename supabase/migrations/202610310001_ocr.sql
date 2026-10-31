-- Server-only schema: no browser/anon/authenticated access, including RPCs.
create table public.ocr_jobs (
 id uuid primary key, principal text not null, idempotency_hash text not null,
 request_hash text not null, document_id text not null, document_type text not null check(document_type in ('incoming_letter','reply_letter')),
 provider text not null check(provider in ('mock','clova')), pipeline_version text not null default 'safe-orientation-v1', result_version integer not null default 1,
 status text not null default 'queued' check(status in ('queued','processing','completed','partial_failed','failed')),
 created_at timestamptz not null default now(), started_at timestamptz, completed_at timestamptz,
 expires_at timestamptz not null, upload_until timestamptz not null, uploaded_at timestamptz,
 upload_token uuid not null, deleting boolean not null default false,
 lease_token uuid, lease_until timestamptz, attempts integer not null default 0,
 available_at timestamptz not null default now(), unique(principal,idempotency_hash)
);
create table public.ocr_pages (
 id uuid primary key, job_id uuid not null references public.ocr_jobs(id) on delete cascade,
 page_key text not null, position integer not null check(position >= 0),
 original_path text not null, processed_path text not null,
 image_info jsonb not null, status text not null default 'pending' check(status in ('pending','completed','failed')),
 result jsonb, error_code text, unique(job_id,position), unique(job_id,page_key)
);
create index ocr_work on public.ocr_jobs(available_at) where not deleting and uploaded_at is not null;
create index ocr_page_job on public.ocr_pages(job_id);
alter table public.ocr_jobs enable row level security;
alter table public.ocr_pages enable row level security;
revoke all on public.ocr_jobs, public.ocr_pages from public, anon, authenticated;
grant all on public.ocr_jobs, public.ocr_pages to service_role;

create function public.ocr_reserve(p_job jsonb, p_pages jsonb) returns jsonb language plpgsql set search_path=public as $$
declare j ocr_jobs; fresh boolean := false;
begin
 insert into ocr_jobs(id,principal,idempotency_hash,request_hash,document_id,document_type,provider,expires_at,upload_until,upload_token)
 values ((p_job->>'id')::uuid,p_job->>'principal',p_job->>'idempotency_hash',p_job->>'request_hash',p_job->>'document_id',p_job->>'document_type',p_job->>'provider',(p_job->>'expires_at')::timestamptz,(p_job->>'upload_until')::timestamptz,(p_job->>'upload_token')::uuid)
 on conflict(principal,idempotency_hash) do nothing returning * into j;
 if found then
  fresh := true;
  insert into ocr_pages(id,job_id,page_key,position,original_path,processed_path,image_info)
   select (x->>'id')::uuid,j.id,x->>'page_key',(x->>'position')::integer,x->>'original_path',x->>'processed_path',x->'image_info' from jsonb_array_elements(p_pages) x;
 else
  select * into j from ocr_jobs where principal=p_job->>'principal' and idempotency_hash=p_job->>'idempotency_hash';
 end if;
 return jsonb_build_object('id',j.id,'fresh',fresh,'request_hash',j.request_hash,'uploaded',j.uploaded_at is not null,'deleting',j.deleting);
end $$;
create function public.ocr_uploaded(p_id uuid,p_token uuid) returns boolean language plpgsql set search_path=public as $$
begin
 update ocr_jobs set uploaded_at=now() where id=p_id and upload_token=p_token and not deleting and uploaded_at is null and upload_until>now();
 return found;
end $$;

-- SKIP LOCKED permits multiple workers. Lease tokens fence every write.
create function public.ocr_claim(p_lease integer,p_max integer,p_provider text) returns jsonb language plpgsql set search_path=public as $$
declare j ocr_jobs;
begin
 -- Recover exhausted workers; never leave processing jobs stranded.
 for j in select * from ocr_jobs where not deleting and uploaded_at is not null and provider=p_provider and attempts>=p_max and status in ('queued','processing') and (lease_until is null or lease_until<now()) for update skip locked loop
  update ocr_pages set status='failed',error_code='WORKER_LEASE_EXHAUSTED' where job_id=j.id and status='pending';
  update ocr_jobs set status=case when not exists(select 1 from ocr_pages where job_id=j.id and status='failed') then 'completed' when exists(select 1 from ocr_pages where job_id=j.id and status='completed') then 'partial_failed' else 'failed' end,completed_at=now(),lease_token=null,lease_until=null where id=j.id;
 end loop;
 select * into j from ocr_jobs where not deleting and uploaded_at is not null and expires_at>now() and provider=p_provider and attempts<p_max and available_at<=now() and (status='queued' or (status='processing' and lease_until<now())) order by created_at for update skip locked limit 1;
 if not found then return null; end if;
 update ocr_jobs set status='processing',attempts=attempts+1,started_at=coalesce(started_at,now()),lease_token=gen_random_uuid(),lease_until=now()+make_interval(secs=>p_lease) where id=j.id returning * into j;
 return to_jsonb(j);
end $$;
create function public.ocr_renew(p_id uuid,p_token uuid,p_lease integer) returns boolean language plpgsql set search_path=public as $$
begin
 update ocr_jobs set lease_until=now()+make_interval(secs=>p_lease) where id=p_id and lease_token=p_token and lease_until>now() and not deleting and status='processing'; return found;
end $$;
create function public.ocr_save_page(p_id uuid,p_token uuid,p_page uuid,p_result jsonb,p_error text,p_retry boolean) returns boolean language plpgsql set search_path=public as $$
begin
 perform 1 from ocr_jobs where id=p_id and lease_token=p_token and lease_until>now() and not deleting and status='processing' for update;
 if not found then return false; end if;
 update ocr_pages set result=p_result,error_code=p_error,status=case when p_result is not null then 'completed' when p_retry then 'pending' else 'failed' end where id=p_page and job_id=p_id and status='pending'; return found;
end $$;
create function public.ocr_finish(p_id uuid,p_token uuid,p_max integer,p_delay integer) returns boolean language plpgsql set search_path=public as $$
declare j ocr_jobs; pending integer; ok integer; bad integer;
begin
 select * into j from ocr_jobs where id=p_id and lease_token=p_token and lease_until>now() and not deleting and status='processing' for update;
 if not found then return false; end if;
 if j.attempts>=p_max then update ocr_pages set status='failed',error_code=coalesce(error_code,'RETRIES_EXHAUSTED') where job_id=p_id and status='pending'; end if;
 select count(*) filter(where status='pending'),count(*) filter(where status='completed'),count(*) filter(where status='failed') into pending,ok,bad from ocr_pages where job_id=p_id;
 update ocr_jobs set status=case when pending>0 then 'queued' when bad=0 then 'completed' when ok=0 then 'failed' else 'partial_failed' end,
 completed_at=case when pending=0 then now() else null end,available_at=now()+make_interval(secs=>p_delay),lease_token=null,lease_until=null where id=p_id; return true;
end $$;
create function public.ocr_cleanup_candidates() returns setof public.ocr_jobs language sql set search_path=public as $$
 update ocr_jobs set deleting=true,lease_token=null,lease_until=null where id in (
 select id from ocr_jobs where deleting or expires_at<now() or (uploaded_at is null and upload_until<now()-interval '60 seconds') order by created_at for update skip locked limit 50
 ) returning *;
$$;
-- PostgreSQL grants EXECUTE to PUBLIC by default. Revoke all OCR RPCs explicitly.
do $$ declare f record; begin
 for f in select oid::regprocedure as signature from pg_proc where pronamespace='public'::regnamespace and proname like 'ocr_%' loop
  execute format('revoke all on function %s from public, anon, authenticated',f.signature);
  execute format('grant execute on function %s to service_role',f.signature);
 end loop;
end $$;
-- No SELECT/INSERT policies: ONLY server service_role bypasses RLS.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('ocr-private','ocr-private',false,10485760,array['image/jpeg','image/png'])
 on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
-- No storage.objects policies are created: browser roles cannot access this bucket.
