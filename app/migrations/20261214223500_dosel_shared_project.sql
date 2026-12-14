create table public.dosel_members (
  user_id text primary key,
  role text not null unique check (role in ('planner', 'field'))
);
alter table public.dosel_members enable row level security;
grant select on public.dosel_members to authenticated;
create policy dosel_read_own_membership on public.dosel_members for select to authenticated
  using (user_id = (select auth.uid())::text);

create table public.dosel_events (
  revision integer primary key,
  request_id uuid not null unique,
  expected_revision integer not null,
  actor_id text not null,
  kind text not null check (kind in ('plan', 'inspection')),
  sites text[],
  site text,
  available boolean,
  reason text,
  created_at timestamptz not null,
  check (
    (kind = 'plan' and sites is not null and cardinality(sites) = 2 and
      sites[1] is not null and sites[2] is not null and sites[1] <> sites[2] and
      sites <@ array['P01','P02','P03','P04','P05'] and
      site is null and available is null and reason is null)
    or
    (kind = 'inspection' and sites is null and
      site is not null and site in ('P01','P02','P03','P04','P05') and
      available is not null and reason is not null and length(btrim(reason)) between 1 and 300)
  )
);

alter table public.dosel_events enable row level security;
grant select on public.dosel_events to authenticated;
grant insert (request_id, expected_revision, kind, sites, site, available, reason)
  on public.dosel_events to authenticated;

create policy dosel_read_events on public.dosel_events for select to authenticated
  using (exists (select 1 from public.dosel_members where user_id = (select auth.uid())::text));

create policy dosel_write_events on public.dosel_events for insert to authenticated
  with check (actor_id = (select auth.uid())::text and exists (
    select 1 from public.dosel_members
    where user_id = (select auth.uid())::text and (
      (role = 'planner' and kind = 'plan') or (role = 'field' and kind = 'inspection')
    )
  ));

create function public.dosel_validate_event() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  membership text;
  current_revision integer;
begin
  new.actor_id := auth.uid()::text;
  select role into membership from public.dosel_members where user_id = new.actor_id;
  if not coalesce((membership = 'planner' and new.kind = 'plan') or
                  (membership = 'field' and new.kind = 'inspection'), false) then
    raise exception using errcode = '42501', message = 'Acción fuera de los permisos de tu perfil';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(12481257);
  select coalesce(max(revision), 0) into current_revision from public.dosel_events;
  if new.expected_revision <> current_revision then
    raise exception using errcode = 'PT409', message = 'El proyecto cambió. Actualiza y revisa la propuesta';
  end if;

  if new.kind = 'plan' and exists (
    select 1 from (
      select distinct on (site) site, available
      from public.dosel_events
      where kind = 'inspection' and site = any(new.sites)
      order by site, revision desc
    ) as inspections where not available
  ) then
    raise exception using errcode = 'PT409', message = 'El plan incluye un sitio que no está disponible';
  end if;

  new.revision := current_revision + 1;
  new.created_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function public.dosel_validate_event() from public;
create trigger dosel_validate_event before insert on public.dosel_events
for each row execute function public.dosel_validate_event();
