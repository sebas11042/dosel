alter table public.dosel_events
  add column inspection_state text,
  add column inspected_on date,
  add constraint dosel_inspection_details check (
    (kind = 'plan' and inspection_state is null and inspected_on is null)
    or
    (kind = 'inspection' and (inspection_state is null or (
      inspection_state in ('viable', 'inconclusive', 'excluded')
      and available = (inspection_state <> 'excluded') and inspected_on is not null
    )))
  );

grant insert (inspection_state, inspected_on) on public.dosel_events to authenticated;
