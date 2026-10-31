-- Run once after 202610310001_ocr.sql; existing jobs/results remain unchanged.
begin;
alter table public.ocr_jobs drop constraint ocr_jobs_provider_check;
alter table public.ocr_jobs add constraint ocr_jobs_provider_check
  check (provider in ('mock', 'clova', 'clova_gemini'));

create or replace function public.ocr_reserve(p_job jsonb, p_pages jsonb) returns jsonb language plpgsql set search_path=public as $$
declare j ocr_jobs; fresh boolean := false;
begin
 insert into ocr_jobs(id,principal,idempotency_hash,request_hash,document_id,document_type,provider,pipeline_version,expires_at,upload_until,upload_token)
 values ((p_job->>'id')::uuid,p_job->>'principal',p_job->>'idempotency_hash',p_job->>'request_hash',p_job->>'document_id',p_job->>'document_type',p_job->>'provider',case when p_job->>'provider'='clova_gemini' then 'clova-gemini-handwriting-v1' else 'safe-orientation-v1' end,(p_job->>'expires_at')::timestamptz,(p_job->>'upload_until')::timestamptz,(p_job->>'upload_token')::uuid)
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
-- CREATE OR REPLACE keeps the existing server-only function privileges.
commit;
