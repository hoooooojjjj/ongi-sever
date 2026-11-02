-- Run once after the two OCR migrations. No guideline or AI judgment is seeded.
begin;
create table public.analysis_jobs (
 id uuid primary key default gen_random_uuid(), principal text not null,
 mode text not null check(mode in ('pre_reply','post_reply')),
 request_hash text not null, inputs jsonb not null check(jsonb_typeof(inputs)='array'),
 incoming_ocr_job_id uuid not null references public.ocr_jobs(id) on delete cascade,
 reply_ocr_job_id uuid references public.ocr_jobs(id) on delete cascade,
 created_at timestamptz not null default now(), expires_at timestamptz not null,
 check ((mode='pre_reply' and reply_ocr_job_id is null) or (mode='post_reply' and reply_ocr_job_id is not null)),
 unique(principal,request_hash)
);
create table public.analysis_tasks (
 job_id uuid not null references public.analysis_jobs(id) on delete cascade,
 kind text not null check(kind in ('risk','replyNecessity','rewrite')),
 status text not null check(status in ('queued','running','completed','failed','blocked')),
 spec jsonb, result jsonb, reason_code text, error_code text,
 attempts integer not null default 0 check(attempts>=0),
 lease_token uuid, lease_until timestamptz,
 available_at timestamptz not null default now(), started_at timestamptz, completed_at timestamptz,
 primary key(job_id,kind),
 check((status='completed')=(result is not null))
);
create index analysis_work on public.analysis_tasks(available_at) where status in ('queued','running');
create index analysis_incoming on public.analysis_jobs(incoming_ocr_job_id);
create index analysis_reply on public.analysis_jobs(reply_ocr_job_id);
alter table public.analysis_jobs enable row level security;
alter table public.analysis_tasks enable row level security;
revoke all on public.analysis_jobs,public.analysis_tasks from public,anon,authenticated;
grant all on public.analysis_jobs,public.analysis_tasks to service_role;

create function public.analysis_reserve(p_principal text,p_mode text,p_hash text,p_inputs jsonb,p_tasks jsonb)
returns jsonb language plpgsql set search_path=public as $$
declare inp jsonb; src ocr_jobs; incoming_id uuid; reply_id uuid; expiry timestamptz; j analysis_jobs; fresh boolean:=false;
begin
 if p_mode not in ('pre_reply','post_reply') or jsonb_typeof(p_inputs)<>'array' or jsonb_typeof(p_tasks)<>'array' then raise exception 'INVALID_ANALYSIS_REQUEST'; end if;
 if jsonb_array_length(p_inputs)<>(case when p_mode='pre_reply' then 1 else 2 end) then raise exception 'INVALID_ANALYSIS_INPUTS'; end if;
 if (select array_agg(x->>'kind' order by x->>'kind') from jsonb_array_elements(p_tasks) x)
   is distinct from (case when p_mode='pre_reply' then array['replyNecessity','risk'] else array['rewrite'] end) then raise exception 'INVALID_ANALYSIS_TASKS'; end if;
 -- Lock inputs against deletion/version mutation while creating the durable references.
 for inp in select * from jsonb_array_elements(p_inputs) loop
  select * into src from ocr_jobs where id=(inp->>'ocrJobId')::uuid and principal=p_principal and not deleting and uploaded_at is not null and expires_at>now() and status='completed' and result_version=(inp->>'resultVersion')::integer for share;
  if not found then return jsonb_build_object('errorCode','OCR_INPUT_NOT_AVAILABLE'); end if;
  if inp->>'role'='incoming' and src.document_type='incoming_letter' and incoming_id is null then incoming_id:=src.id;
  elsif inp->>'role'='reply' and src.document_type='reply_letter' and reply_id is null then reply_id:=src.id;
  else raise exception 'INVALID_ANALYSIS_INPUT_ROLE'; end if;
  expiry:=least(expiry,src.expires_at);
 end loop;
 if incoming_id is null or (p_mode='post_reply' and reply_id is null) then raise exception 'INVALID_ANALYSIS_INPUT_ROLE'; end if;
 insert into analysis_jobs(principal,mode,request_hash,inputs,incoming_ocr_job_id,reply_ocr_job_id,expires_at)
 values(p_principal,p_mode,p_hash,p_inputs,incoming_id,reply_id,expiry)
 on conflict(principal,request_hash) do nothing returning * into j;
 if found then
  fresh:=true;
  insert into analysis_tasks(job_id,kind,status,spec,reason_code,completed_at)
   select j.id,x->>'kind',case when x->'spec' is null or x->'spec'='null'::jsonb then 'blocked' else 'queued' end,
    nullif(x->'spec','null'::jsonb),case when x->'spec' is null or x->'spec'='null'::jsonb then 'GUIDELINE_NOT_CONFIGURED' end,
    case when x->'spec' is null or x->'spec'='null'::jsonb then now() end
   from jsonb_array_elements(p_tasks) x;
 else select * into j from analysis_jobs where principal=p_principal and request_hash=p_hash; end if;
 return jsonb_build_object('id',j.id,'reused',not fresh);
end $$;

create function public.analysis_claim(p_limit integer,p_lease integer,p_max integer)
returns setof public.analysis_tasks language plpgsql set search_path=public as $$
declare t analysis_tasks;
begin
 if p_limit<1 or p_limit>2 or p_lease<1 or p_max<1 then raise exception 'INVALID_ANALYSIS_LIMIT'; end if;
 -- Finish exhausted crashed tasks independently; never invalidate completed siblings.
 for t in select a.* from analysis_tasks a join analysis_jobs j on j.id=a.job_id
  where a.status in ('queued','running') and a.attempts>=p_max and (a.lease_until is null or a.lease_until<now())
  for update of a skip locked loop
  update analysis_tasks set status='failed',error_code=coalesce(error_code,'ANALYSIS_LEASE_EXHAUSTED'),lease_token=null,lease_until=null,completed_at=now()
   where job_id=t.job_id and kind=t.kind;
 end loop;
 for t in select a.* from analysis_tasks a join analysis_jobs j on j.id=a.job_id
  where j.expires_at>now() and a.attempts<p_max and a.available_at<=now()
   and (a.status='queued' or (a.status='running' and a.lease_until<now()))
   and not exists(select 1 from ocr_jobs o where o.id in (j.incoming_ocr_job_id,j.reply_ocr_job_id) and (o.deleting or o.expires_at<=now()))
  order by j.created_at,a.kind limit p_limit for update of a skip locked loop
  update analysis_tasks set status='running',attempts=attempts+1,lease_token=gen_random_uuid(),lease_until=now()+make_interval(secs=>p_lease),started_at=coalesce(started_at,now()),completed_at=null
   where job_id=t.job_id and kind=t.kind returning * into t;
  return next t;
 end loop;
end $$;

create function public.analysis_renew(p_job uuid,p_kind text,p_token uuid,p_lease integer)
returns boolean language plpgsql set search_path=public as $$
begin
 update analysis_tasks a set lease_until=now()+make_interval(secs=>p_lease)
 where a.job_id=p_job and a.kind=p_kind and a.lease_token=p_token and a.lease_until>now() and a.status='running'
 and exists(select 1 from analysis_jobs j where j.id=a.job_id and j.expires_at>now()
  and not exists(select 1 from ocr_jobs o where o.id in (j.incoming_ocr_job_id,j.reply_ocr_job_id) and (o.deleting or o.expires_at<=now())));
 return found;
end $$;

create function public.analysis_save(p_job uuid,p_kind text,p_token uuid,p_status text,p_result jsonb,p_code text,p_retry boolean,p_delay integer,p_max integer)
returns boolean language plpgsql set search_path=public as $$
declare t analysis_tasks; again boolean;
begin
 if p_status not in ('completed','failed','blocked') or (p_status='completed')<>(p_result is not null and p_result<>'null'::jsonb) then raise exception 'INVALID_ANALYSIS_RESULT'; end if;
 select a.* into t from analysis_tasks a join analysis_jobs j on j.id=a.job_id
 where a.job_id=p_job and a.kind=p_kind and a.status='running' and a.lease_token=p_token and a.lease_until>now() and j.expires_at>now()
 and not exists(select 1 from ocr_jobs o where o.id in (j.incoming_ocr_job_id,j.reply_ocr_job_id) and (o.deleting or o.expires_at<=now())) for update of a;
 if not found then return false; end if;
 again:=p_status='failed' and p_retry and t.attempts<p_max;
 update analysis_tasks set status=case when again then 'queued' else p_status end,result=p_result,
  reason_code=case when p_status='blocked' then p_code end,error_code=case when p_status='failed' then p_code end,
  available_at=case when again then now()+make_interval(secs=>p_delay) else available_at end,
  lease_token=null,lease_until=null,completed_at=case when again then null else now() end
 where job_id=p_job and kind=p_kind;
 return true;
end $$;

do $$ declare f record; begin
 for f in select oid::regprocedure as signature from pg_proc where pronamespace='public'::regnamespace and proname like 'analysis_%' loop
  execute format('revoke all on function %s from public,anon,authenticated',f.signature);
  execute format('grant execute on function %s to service_role',f.signature);
 end loop;
end $$;
commit;
