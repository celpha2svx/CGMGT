create table public.export_events (
  id            uuid primary key default gen_random_uuid(),
  batch_id      uuid not null references public.export_batches(id) on delete cascade,
  format        text not null check (format in ('docx', 'xlsx')),
  downloaded_by uuid not null references auth.users(id),
  created_at    timestamptz not null default now()
);

create index export_events_batch_created_idx
  on public.export_events (batch_id, created_at desc);

alter table public.export_events enable row level security;

create policy rep_read_export_events on public.export_events for select to authenticated
  using (public.is_rep());

revoke all on public.export_events from anon, authenticated;
grant select on public.export_events to authenticated;

create or replace function public.record_export(p_batch_id uuid, p_format text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  b            public.export_batches%rowtype;
  v_event_id   uuid;
begin
  if not public.is_rep() then
    raise exception 'NOT_ALLOWED';
  end if;

  if p_format not in ('docx', 'xlsx') then
    raise exception 'VALIDATION_FAILED';
  end if;

  select * into b from public.export_batches where id = p_batch_id for update;
  if not found or b.status not in ('ready', 'exported') then
    raise exception 'BATCH_NOT_READY';
  end if;

  insert into public.export_events (batch_id, format, downloaded_by)
  values (p_batch_id, p_format, auth.uid())
  returning id into v_event_id;

  insert into public.audit_log (actor_id, action, batch_id, detail)
  values (
    auth.uid(),
    'batch.downloaded',
    p_batch_id,
    jsonb_build_object('export_event_id', v_event_id)
  );
end $$;

revoke all on function public.record_export(uuid, text) from public, anon;
grant execute on function public.record_export(uuid, text) to authenticated;