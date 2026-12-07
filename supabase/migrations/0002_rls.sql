-- 0002_rls.sql
-- Row Level Security policies and role helpers

create or replace function public.staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select r.role from public.course_reps r where r.user_id = auth.uid();
$$;

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.staff_role() is not null;
$$;

create or replace function public.is_rep() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.staff_role() = 'rep';
$$;

alter table public.course_reps           enable row level security;
alter table public.students              enable row level security;
alter table public.export_batches        enable row level security;
alter table public.export_batch_students enable row level security;
alter table public.batch_flags           enable row level security;
alter table public.audit_log             enable row level security;
alter table public.rate_limits           enable row level security;

create policy self_read_role on public.course_reps for select to authenticated
  using (user_id = (select auth.uid()));

create policy staff_all_students on public.students for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy staff_read_batches on public.export_batches for select to authenticated
  using (public.is_staff());

create policy staff_read_snapshot on public.export_batch_students for select to authenticated
  using (public.is_staff());

create policy staff_read_flags on public.batch_flags for select to authenticated
  using (public.is_staff());

-- Staff may raise a row flag, only on a pending batch, only for a row of that batch.
create policy staff_raise_row_flag on public.batch_flags for insert to authenticated
  with check (
    public.is_staff()
    and kind = 'row'
    and status = 'open'
    and exists (
      select 1 from public.export_batches b
      where b.id = batch_flags.batch_id and b.status = 'pending_review'
    )
    and exists (
      select 1 from public.export_batch_students e
      where e.id = batch_flags.batch_student_id
        and e.batch_id = batch_flags.batch_id
    )
  );

create policy rep_read_audit on public.audit_log for select to authenticated
  using (public.is_rep());

-- No client policies on rate_limits. Service role only.
revoke all on public.rate_limits from anon, authenticated;
revoke all on public.audit_log from anon;

-- Helper function grants
revoke all on function public.staff_role() from public, anon;
revoke all on function public.is_staff() from public, anon;
revoke all on function public.is_rep() from public, anon;

grant execute on function public.staff_role() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_rep() to authenticated;
