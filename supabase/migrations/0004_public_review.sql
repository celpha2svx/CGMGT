-- Atomic public review writes. Route handlers perform validation and rate limiting;
-- these functions recheck batch state and row ownership at the write boundary.

create or replace function public.confirm_batch_student(
  p_batch_id uuid,
  p_batch_student_id uuid
) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.export_batch_students e
     set confirmed_at = coalesce(e.confirmed_at, now())
   where e.id = p_batch_student_id
     and e.batch_id = p_batch_id
     and exists (
       select 1 from public.export_batches b
       where b.id = p_batch_id
         and b.status = 'pending_review'
         and b.link_open
     );

  if found then
    return true;
  end if;

  if exists (
    select 1 from public.export_batches b
    where b.id = p_batch_id
      and b.status = 'pending_review'
      and b.link_open
  ) then
    return false;
  end if;

  raise exception 'LINK_CLOSED';
end $$;

create or replace function public.submit_review_flag(
  p_batch_id uuid,
  p_kind text,
  p_batch_student_id uuid,
  p_proposed_name text,
  p_proposed_matric_no text,
  p_comment text,
  p_submitter_ip_hash text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_flag_id uuid;
begin
  if not exists (
    select 1 from public.export_batches b
    where b.id = p_batch_id
      and b.status = 'pending_review'
      and b.link_open
  ) then
    raise exception 'LINK_CLOSED';
  end if;

  if p_kind = 'row' then
    if p_batch_student_id is null or not exists (
      select 1 from public.export_batch_students e
      where e.id = p_batch_student_id and e.batch_id = p_batch_id
    ) then
      raise exception 'NOT_FOUND';
    end if;
  elsif p_kind <> 'missing' then
    raise exception 'VALIDATION_FAILED';
  end if;

  insert into public.batch_flags (
    batch_id,
    kind,
    batch_student_id,
    proposed_name,
    proposed_matric_no,
    comment,
    submitter_ip_hash
  ) values (
    p_batch_id,
    p_kind,
    p_batch_student_id,
    p_proposed_name,
    p_proposed_matric_no,
    p_comment,
    p_submitter_ip_hash
  ) returning id into v_flag_id;

  return v_flag_id;
end $$;

revoke all on function public.confirm_batch_student(uuid, uuid) from public, anon, authenticated;
revoke all on function public.submit_review_flag(uuid, text, uuid, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.confirm_batch_student(uuid, uuid) to service_role;
grant execute on function public.submit_review_flag(uuid, text, uuid, text, text, text, text)
  to service_role;