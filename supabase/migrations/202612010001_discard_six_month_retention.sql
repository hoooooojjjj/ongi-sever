-- Extend staff-confirmed discard retention to six calendar months in UTC.
-- Only staff-confirmed discards with an explicit timestamp are eligible.
-- Storage objects are removed by the worker before the transactional database purge.
create or replace function public.service_expired_discard_candidates()
returns jsonb language sql stable security invoker set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id,
    'paths', coalesce((
      select jsonb_agg(distinct page->>'path')
      from service_documents d
      cross join lateral jsonb_array_elements(d.data->'pages') page
      where d.letter_id=l.id and page->>'path' is not null
    ), '[]'::jsonb)
  )), '[]'::jsonb)
  from (
    select id, data from service_letters
    where data->>'status'='discarded' and data->>'decision'='discard'
      and data->>'discardedAt' is not null
      and timezone('UTC', timezone('UTC', (data->>'discardedAt')::timestamptz) + interval '6 months') <= now()
      and not exists(select 1 from service_replies r where r.letter_id=service_letters.id)
      and not exists(select 1 from service_claims c where c.letter_id=service_letters.id)
      and not exists(select 1 from service_meetings m where m.data->'letterIds' ? service_letters.id::text)
      and not exists(select 1 from service_documents d join service_runs r on r.document_id=d.id where d.letter_id=service_letters.id and r.status in ('queued','running'))
    order by id limit 20
  ) l;
$$;

create or replace function public.service_purge_expired_discard(p_id uuid)
returns boolean language plpgsql security invoker set search_path=public as $$
declare v_letter service_letters%rowtype;
begin
  select * into v_letter from service_letters where id=p_id for update;
  if not found then return false; end if;
  if v_letter.data->>'status'<>'discarded' or v_letter.data->>'decision'<>'discard'
    or v_letter.data->>'discardedAt' is null
    or timezone('UTC', timezone('UTC', (v_letter.data->>'discardedAt')::timestamptz) + interval '6 months') > now()
    or exists(select 1 from service_replies where letter_id=p_id)
    or exists(select 1 from service_claims where letter_id=p_id)
    or exists(select 1 from service_meetings m where m.data->'letterIds' ? p_id::text)
    or exists(select 1 from service_documents d join service_runs r on r.document_id=d.id where d.letter_id=p_id and r.status in ('queued','running'))
  then return false; end if;
  delete from service_run_attempts where run_id in (
    select r.id from service_runs r join service_documents d on r.document_id=d.id where d.letter_id=p_id
  );
  delete from service_runs where document_id in (select id from service_documents where letter_id=p_id);
  delete from service_assets where data->>'documentId' in (select id::text from service_documents where letter_id=p_id);
  delete from service_documents where letter_id=p_id;
  delete from service_events where data->>'entityId'=p_id::text;
  delete from service_letters where id=p_id;
  delete from service_folders f where f.id=(v_letter.data->>'folderId')::uuid and not exists(select 1 from service_letters l where l.folder_id=f.id);
  return true;
end;
$$;
revoke all on function public.service_expired_discard_candidates(), public.service_purge_expired_discard(uuid) from public, anon, authenticated;
grant execute on function public.service_expired_discard_candidates(), public.service_purge_expired_discard(uuid) to service_role;
