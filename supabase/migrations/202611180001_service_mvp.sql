create table service_actors(id text primary key,role text not null check(role in ('staff','volunteer','postman','system')),name text not null);
insert into service_actors values ('staff','staff','시연 직원'),('volunteer','volunteer','시연 봉사자'),('시연 우체부 가','postman','시연 우체부 가'),('시연 우체부 나','postman','시연 우체부 나'),('시연 우체부 다','postman','시연 우체부 다'),('system','system','처리 Worker');
alter table service_actors enable row level security;
revoke all on service_actors from public,anon,authenticated;
grant select on service_actors to service_role;
-- Additive MVP business storage; independent of expiring ocr_* / analysis_* jobs.
-- JSON holds versioned feature payloads; generated FK/index columns enforce relationships.
create table service_folders (id uuid primary key, revision integer not null default 1 check(revision>0), data jsonb not null check(jsonb_typeof(data)='object' and data->>'id'=id::text));
alter table service_folders enable row level security;
revoke all on service_folders from public,anon,authenticated;
grant all on service_folders to service_role;
create table service_letters (id uuid primary key, revision integer not null default 1 check(revision>0), data jsonb not null check(jsonb_typeof(data)='object' and data->>'id'=id::text), folder_id uuid generated always as ((data->>'folderId')::uuid) stored references service_folders(id));
alter table service_letters enable row level security;
revoke all on service_letters from public,anon,authenticated;
grant all on service_letters to service_role;
create table service_claims (id uuid primary key, revision integer not null default 1 check(revision>0), data jsonb not null check(jsonb_typeof(data)='object' and data->>'id'=id::text), letter_id uuid generated always as ((data->>'letterId')::uuid) stored references service_letters(id), status text generated always as (data->>'status') stored not null);
alter table service_claims enable row level security;
revoke all on service_claims from public,anon,authenticated;
grant all on service_claims to service_role;
create table service_replies (id uuid primary key, revision integer not null default 1 check(revision>0), data jsonb not null check(jsonb_typeof(data)='object' and data->>'id'=id::text), letter_id uuid generated always as ((data->>'letterId')::uuid) stored references service_letters(id), claim_id uuid generated always as ((data->>'claimId')::uuid) stored references service_claims(id));
alter table service_replies enable row level security;
revoke all on service_replies from public,anon,authenticated;
grant all on service_replies to service_role;
create table service_documents (id uuid primary key, revision integer not null default 1 check(revision>0), data jsonb not null check(jsonb_typeof(data)='object' and data->>'id'=id::text), letter_id uuid generated always as ((data->>'letterId')::uuid) stored references service_letters(id), reply_id uuid generated always as ((data->>'replyId')::uuid) stored references service_replies(id), version integer generated always as ((data->>'version')::integer) stored not null, check ((letter_id is null) <> (reply_id is null)));
alter table service_documents enable row level security;
revoke all on service_documents from public,anon,authenticated;
grant all on service_documents to service_role;
create table service_reply_versions (id uuid primary key, revision integer not null default 1 check(revision>0), data jsonb not null check(jsonb_typeof(data)='object' and data->>'id'=id::text), reply_id uuid generated always as ((data->>'replyId')::uuid) stored references service_replies(id), document_id uuid generated always as ((data->>'documentId')::uuid) stored references service_documents(id), version integer generated always as ((data->>'version')::integer) stored not null, unique(reply_id,version));
alter table service_reply_versions enable row level security;
revoke all on service_reply_versions from public,anon,authenticated;
grant all on service_reply_versions to service_role;
create table service_runs (id uuid primary key, revision integer not null default 1 check(revision>0), data jsonb not null check(jsonb_typeof(data)='object' and data->>'id'=id::text), document_id uuid generated always as ((data->>'documentId')::uuid) stored references service_documents(id), original_document_id uuid generated always as ((data->>'originalDocumentId')::uuid) stored references service_documents(id), status text generated always as (data->>'status') stored not null, kind text generated always as (data->>'kind') stored not null);
alter table service_runs enable row level security;
revoke all on service_runs from public,anon,authenticated;
grant all on service_runs to service_role;
create table service_events (id uuid primary key, revision integer not null default 1 check(revision>0), data jsonb not null check(jsonb_typeof(data)='object' and data->>'id'=id::text));
alter table service_events enable row level security;
revoke all on service_events from public,anon,authenticated;
grant all on service_events to service_role;
create table service_meetings (id uuid primary key, revision integer not null default 1 check(revision>0), data jsonb not null check(jsonb_typeof(data)='object' and data->>'id'=id::text));
alter table service_meetings enable row level security;
revoke all on service_meetings from public,anon,authenticated;
grant all on service_meetings to service_role;
create table service_receipts (id uuid primary key, revision integer not null default 1 check(revision>0), data jsonb not null check(jsonb_typeof(data)='object' and data->>'id'=id::text), actor text generated always as (data->>'actor') stored unique not null);
alter table service_receipts enable row level security;
revoke all on service_receipts from public,anon,authenticated;
grant all on service_receipts to service_role;
create unique index service_one_active_claim on service_claims(letter_id) where status in ('active','submitted','revision');
create unique index service_letter_document_version on service_documents(letter_id,version) where letter_id is not null;
create unique index service_reply_document_version on service_documents(reply_id,version) where reply_id is not null;
create unique index service_one_open_meeting on service_meetings((true)) where data->>'finishedAt' is null;
create index service_run_queue on service_runs(status,kind);
create index service_letter_folder on service_letters(folder_id);
create index service_reply_letter on service_replies(letter_id);
create table service_assets(id uuid primary key,revision integer not null default 1,data jsonb not null check(data->>'id'=id::text));
alter table service_assets enable row level security;
revoke all on service_assets from public,anon,authenticated;
grant all on service_assets to service_role;
create table service_requests(id uuid primary key,revision integer not null default 1,data jsonb not null check(data->>'id'=id::text));
alter table service_requests enable row level security;
revoke all on service_requests from public,anon,authenticated;
grant all on service_requests to service_role;
create table service_control(id boolean primary key default true check(id),maintenance boolean not null default false);
insert into service_control(id) values(true);
alter table service_control enable row level security;
revoke all on service_control from public,anon,authenticated;
grant all on service_control to service_role;
create table service_run_attempts(id uuid primary key,revision integer not null default 1,data jsonb not null check(data->>'id'=id::text),run_id uuid generated always as ((data->>'runId')::uuid) stored references service_runs(id));
alter table service_run_attempts enable row level security;
revoke all on service_run_attempts from public,anon,authenticated;
grant all on service_run_attempts to service_role;
alter table service_claims add column postman_id text generated always as (data->>'postmanId') stored not null references service_actors(id);
alter table service_receipts add foreign key(actor) references service_actors(id);
alter table service_events add column actor text generated always as (data->>'actor') stored not null references service_actors(id);
alter table service_documents add column original_document_id uuid generated always as ((data->>'originalDocumentId')::uuid) stored references service_documents(id);
create unique index service_letter_code on service_letters((data->>'code'));
alter table service_claims add check(status in ('active','submitted','revision','released','rejected','completed'));
alter table service_runs add check(status in ('queued','running','completed','failed','blocked'));
alter table service_runs add check(kind in ('ocr','risk','replyNecessity','rewrite'));
create function service_snapshot() returns jsonb language sql stable security invoker set search_path=public as $$
select jsonb_build_object(
'run_attempts',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_run_attempts),'[]'::jsonb),
'assets',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_assets),'[]'::jsonb),
'requests',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_requests),'[]'::jsonb),
'folders',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_folders),'[]'::jsonb),
'letters',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_letters),'[]'::jsonb),
'claims',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_claims),'[]'::jsonb),
'replies',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_replies),'[]'::jsonb),
'documents',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_documents),'[]'::jsonb),
'reply_versions',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_reply_versions),'[]'::jsonb),
'runs',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_runs),'[]'::jsonb),
'events',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_events),'[]'::jsonb),
'meetings',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_meetings),'[]'::jsonb),
'receipts',coalesce((select jsonb_agg(jsonb_build_object('id',id,'revision',revision,'data',data) order by id) from service_receipts),'[]'::jsonb)); $$;
create function service_commit(p_reads jsonb,p_writes jsonb) returns void language plpgsql security invoker set search_path=public as $$
declare item jsonb; actual integer; allowed text[]:=array['assets','run_attempts','requests','folders','letters','claims','replies','documents','reply_versions','runs','events','meetings','receipts'];
begin
 perform 1 from service_control where id for share;
 if (select maintenance from service_control where id) then raise exception 'MVP_MAINTENANCE'; end if;
 -- Stable lock order prevents deadlocks; absent-row advisory locks cover inserts.
 for item in select value from jsonb_array_elements(p_reads) order by value->>'table',value->>'id' loop
  if not(item->>'table'=any(allowed)) then raise exception 'invalid table'; end if;
  perform pg_advisory_xact_lock(hashtextextended((item->>'table')||':'||(item->>'id'),0));
 end loop;
 for item in select value from jsonb_array_elements(p_reads) loop
  actual:=null;
  execute format('select revision from service_%I where id=$1',item->>'table') into actual using (item->>'id')::uuid;
  if coalesce(actual,0)<>(item->>'revision')::integer then raise exception 'MVP_VERSION_CONFLICT' using errcode='40001'; end if;
 end loop;
 for item in select value from jsonb_array_elements(p_writes) loop
  if not(item->>'table'=any(allowed)) or not exists(select 1 from jsonb_array_elements(p_reads) r where r->>'table'=item->>'table' and r->>'id'=item->>'id') then raise exception 'missing read'; end if;
  if item->>'table' in ('reply_versions','events','run_attempts') and exists(select 1 from jsonb_array_elements(p_reads) r where r->>'table'=item->>'table' and r->>'id'=item->>'id' and (r->>'revision')::integer>0) then raise exception 'immutable history'; end if;
  if item->>'table'='documents' and exists(select 1 from service_documents d where d.id=(item->>'id')::uuid and d.data->>'status'='completed' and d.data<>(item->'data')) then raise exception 'immutable document';end if;
  execute format('insert into service_%I(id,data) values($1,$2) on conflict(id) do update set data=excluded.data,revision=service_%I.revision+1',item->>'table',item->>'table') using (item->>'id')::uuid,item->'data';
 end loop;
end; $$;
revoke all on function service_snapshot(),service_commit(jsonb,jsonb) from public,anon,authenticated;
grant execute on function service_snapshot(),service_commit(jsonb,jsonb) to service_role;
-- Provision the separate PRIVATE bucket manually using the setup instructions.

create function service_cleanup_preview() returns jsonb language sql stable security invoker set search_path=public as $$
select jsonb_build_object('token',md5(service_snapshot()::text),'counts',(select jsonb_object_agg(key,jsonb_array_length(value)) from jsonb_each(service_snapshot())),'maintenance',(select maintenance from service_control where id)); $$;
create function service_cleanup_begin(p_token text) returns void language plpgsql security invoker set search_path=public as $$
begin
 perform 1 from service_control where id for update;
 if md5(service_snapshot()::text)<>p_token then raise exception 'MVP_CLEANUP_PLAN_CHANGED' using errcode='40001';end if;
 update service_control set maintenance=true where id;
end; $$;
create function service_cleanup_finish() returns void language plpgsql security invoker set search_path=public as $$
begin
 perform 1 from service_control where id for update;
 if not (select maintenance from service_control where id) then raise exception 'MVP_NOT_IN_MAINTENANCE';end if;
 truncate service_run_attempts,service_assets,service_folders,service_letters,service_claims,service_replies,service_documents,service_reply_versions,service_runs,service_events,service_meetings,service_receipts,service_requests;
 update service_control set maintenance=false where id;
end; $$;
revoke all on function service_cleanup_preview(),service_cleanup_begin(text),service_cleanup_finish() from public,anon,authenticated;
grant execute on function service_cleanup_preview(),service_cleanup_begin(text),service_cleanup_finish() to service_role;

-- One business-model call at a time even if two API processes share the DB.
create unique index service_one_running_analysis on service_runs((true)) where status='running' and kind<>'ocr';
