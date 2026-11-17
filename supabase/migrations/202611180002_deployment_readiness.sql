-- Read-only readiness contract. No data mutation, deletion, or AI calls.
create function public.service_deployment_ready() returns boolean
language plpgsql stable security invoker set search_path=public as $$
declare required text;
begin
 foreach required in array array['actors','assets','folders','letters','claims','replies','documents','reply_versions','runs','run_attempts','events','meetings','receipts','requests','control'] loop
  if to_regclass('public.service_'||required) is null then return false;end if;
 end loop;
 if to_regprocedure('public.service_snapshot()') is null or to_regprocedure('public.service_commit(jsonb,jsonb)') is null then return false;end if;
 return not (select maintenance from public.service_control where id);
end; $$;
revoke all on function public.service_deployment_ready() from public,anon,authenticated;
grant execute on function public.service_deployment_ready() to service_role;
