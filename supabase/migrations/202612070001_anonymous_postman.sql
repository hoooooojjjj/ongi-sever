-- Register only browser-generated anonymous postman actors when their first
-- claim, event or receipt is stored. Existing demo actors remain valid.
create function service_register_anonymous_postman()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_id text;
begin
  if tg_table_name = 'service_claims' then
    actor_id := new.data->>'postmanId';
  else
    actor_id := new.data->>'actor';
  end if;

  if actor_id ~* '^anonymous-postman:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    insert into service_actors(id, role, name)
    values (actor_id, 'postman', '익명 우체부')
    on conflict (id) do nothing;
  end if;
  return new;
end;
$$;

create trigger service_claims_anonymous_postman
before insert or update on service_claims
for each row execute function service_register_anonymous_postman();

create trigger service_events_anonymous_postman
before insert or update on service_events
for each row execute function service_register_anonymous_postman();

create trigger service_receipts_anonymous_postman
before insert or update on service_receipts
for each row execute function service_register_anonymous_postman();

revoke all on function service_register_anonymous_postman() from public, anon, authenticated;
