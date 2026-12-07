-- 0003_functions.sql
-- Business logic helpers and SECURITY DEFINER RPC functions

create or replace function public.normalize_matric(p text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(
           regexp_replace(upper(trim(p)), '\s*/\s*', '/', 'g'),
           '\s+', ' ', 'g');
$$;

create or replace function public.consume_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_hits int;
begin
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update set
    window_start = case
      when r.window_start < now() - make_interval(secs => p_window_seconds)
      then now()
      else r.window_start
    end,
    hits = case
      when r.window_start < now() - make_interval(secs => p_window_seconds)
      then 1
      else r.hits + 1
    end
  returning hits into v_hits;

  return v_hits <= p_limit;
end $$;

create or replace function public.create_batch(
  p_course_code text,
  p_course_title text,
  p_student_ids uuid[]
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_code       text := regexp_replace(trim(coalesce(p_course_code, '')), '\s+', ' ', 'g');
  v_title      text := trim(coalesce(p_course_title, ''));
  v_course_key text;
  v_batch_id   uuid;
  v_count      integer;
begin
  if not public.is_rep() then
    raise exception 'NOT_ALLOWED';
  end if;

  if v_code = '' or v_title = '' or char_length(v_code) > 40 or char_length(v_title) > 200 then
    raise exception 'VALIDATION_FAILED';
  end if;

  if p_student_ids is null or coalesce(array_length(p_student_ids, 1), 0) = 0 then
    raise exception 'EMPTY_BATCH';
  end if;

  v_course_key := upper(regexp_replace(v_code, '\s+', '', 'g'));

  if exists (
    select 1 from public.export_batches
    where course_key = v_course_key and status = 'pending_review'
  ) then
    raise exception 'COURSE_ALREADY_PENDING';
  end if;

  select count(*) into v_count
  from public.students
  where id = any(p_student_ids) and archived_at is null;

  if v_count = 0 then
    raise exception 'EMPTY_BATCH';
  end if;

  insert into public.export_batches (course_code, course_title, created_by)
  values (v_code, v_title, auth.uid())
  returning id into v_batch_id;

  insert into public.export_batch_students (batch_id, student_id, sort_key, sn, name, matric_no)
  select
    v_batch_id,
    s.id,
    s.sort_key,
    row_number() over (order by s.sort_key, s.id),
    s.name,
    s.matric_no
  from public.students s
  where s.id = any(p_student_ids)
    and s.archived_at is null
  order by s.sort_key, s.id;

  insert into public.audit_log (actor_id, action, batch_id, detail)
  values (
    auth.uid(),
    'batch.created',
    v_batch_id,
    jsonb_build_object('student_count', v_count)
  );

  return v_batch_id;
exception
  when unique_violation then
    raise exception 'COURSE_ALREADY_PENDING';
end $$;

create or replace function public.resync_batch(p_source_batch_id uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_src      public.export_batches%rowtype;
  v_batch_id uuid;
  v_count    integer;
begin
  if not public.is_rep() then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into v_src from public.export_batches where id = p_source_batch_id;
  if not found or v_src.status <> 'exported' then
    raise exception 'BATCH_NOT_EXPORTED';
  end if;

  if exists (
    select 1 from public.export_batches
    where course_key = v_src.course_key and status = 'pending_review'
  ) then
    raise exception 'COURSE_ALREADY_PENDING';
  end if;

  select count(*) into v_count
  from public.export_batch_students e
  join public.students s on s.id = e.student_id
  where e.batch_id = p_source_batch_id
    and s.archived_at is null;

  if v_count = 0 then
    raise exception 'EMPTY_BATCH';
  end if;

  insert into public.export_batches (course_code, course_title, source_batch_id, created_by)
  values (v_src.course_code, v_src.course_title, v_src.id, auth.uid())
  returning id into v_batch_id;

  insert into public.export_batch_students (batch_id, student_id, sort_key, sn, name, matric_no)
  select
    v_batch_id,
    s.id,
    s.sort_key,
    row_number() over (order by s.sort_key, s.id),
    s.name,
    s.matric_no
  from public.export_batch_students e
  join public.students s on s.id = e.student_id
  where e.batch_id = p_source_batch_id
    and s.archived_at is null
  order by s.sort_key, s.id;

  insert into public.audit_log (actor_id, action, batch_id, detail)
  values (
    auth.uid(),
    'batch.resynced',
    v_batch_id,
    jsonb_build_object('source_batch_id', p_source_batch_id, 'student_count', v_count)
  );

  return v_batch_id;
exception
  when unique_violation then
    raise exception 'COURSE_ALREADY_PENDING';
end $$;

create or replace function public.set_link_open(p_batch_id uuid, p_open boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_batch public.export_batches%rowtype;
begin
  if not public.is_rep() then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into v_batch from public.export_batches where id = p_batch_id for update;
  if not found then
    raise exception 'BATCH_NOT_PENDING';
  end if;

  if p_open and v_batch.status <> 'pending_review' then
    raise exception 'BATCH_NOT_PENDING';
  end if;

  update public.export_batches
     set link_open = p_open
   where id = p_batch_id;

  insert into public.audit_log (actor_id, action, batch_id, detail)
  values (
    auth.uid(),
    'batch.link_updated',
    p_batch_id,
    jsonb_build_object('link_open', p_open)
  );
end $$;

create or replace function public.apply_flag(p_flag_id uuid, p_name text, p_matric_no text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  f         public.batch_flags%rowtype;
  b         public.export_batches%rowtype;
  v_row     public.export_batch_students%rowtype;
  v_name    text := trim(coalesce(p_name, ''));
  v_matric  text := public.normalize_matric(coalesce(p_matric_no, ''));
  v_key     integer;
  v_student uuid;
begin
  if not public.is_staff() then
    raise exception 'NOT_ALLOWED';
  end if;

  if v_name = '' or v_matric = '' or char_length(v_name) > 120 or char_length(v_matric) > 20 then
    raise exception 'VALIDATION_FAILED';
  end if;

  select * into f from public.batch_flags where id = p_flag_id for update;
  if not found or f.status <> 'open' then
    raise exception 'FLAG_NOT_OPEN';
  end if;

  select * into b from public.export_batches where id = f.batch_id for update;
  if b.status <> 'pending_review' then
    raise exception 'BATCH_NOT_PENDING';
  end if;

  if f.kind = 'row' then
    select * into v_row from public.export_batch_students where id = f.batch_student_id;
    if v_row.student_id is null then
      raise exception 'VALIDATION_FAILED';
    end if;

    if exists (
      select 1 from public.students
      where matric_no = v_matric and archived_at is null and id <> v_row.student_id
    ) then
      raise exception 'MATRIC_EXISTS';
    end if;

    update public.students
       set name = v_name, matric_no = v_matric, updated_at = now()
     where id = v_row.student_id;

    update public.export_batch_students
       set name = v_name, matric_no = v_matric, confirmed_at = null   -- BR-05
     where id = v_row.id;

  else  -- missing: a new student, appended to the end (A-03)
    if exists (
      select 1 from public.students where matric_no = v_matric and archived_at is null
    ) then
      raise exception 'MATRIC_EXISTS';
    end if;

    select coalesce(max(sort_key), 0) + 1 into v_key from public.students;

    insert into public.students (sort_key, name, matric_no, is_default)
    values (v_key, v_name, v_matric, true)
    returning id into v_student;

    insert into public.export_batch_students (batch_id, student_id, sort_key, sn, name, matric_no)
    values (f.batch_id, v_student, v_key, 0, v_name, v_matric);
  end if;

  -- Renumber S/N by sort_key within the batch (BR-01, D-03)
  update public.export_batch_students e
     set sn = r.rn
    from (
      select id, row_number() over (order by sort_key, id) as rn
      from public.export_batch_students
      where batch_id = f.batch_id
    ) r
   where e.id = r.id;

  update public.batch_flags
     set status = 'resolved', resolved_at = now(), resolved_by = auth.uid()
   where id = p_flag_id;

  insert into public.audit_log (actor_id, action, batch_id, detail)
  values (
    auth.uid(),
    'flag.applied',
    f.batch_id,
    jsonb_build_object('flag_id', p_flag_id, 'kind', f.kind)
  );
end $$;

create or replace function public.dismiss_flag(p_flag_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  f public.batch_flags%rowtype;
  b public.export_batches%rowtype;
begin
  if not public.is_staff() then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into f from public.batch_flags where id = p_flag_id for update;
  if not found or f.status <> 'open' then
    raise exception 'FLAG_NOT_OPEN';
  end if;

  select * into b from public.export_batches where id = f.batch_id;
  if b.status <> 'pending_review' then
    raise exception 'BATCH_NOT_PENDING';
  end if;

  update public.batch_flags
     set status = 'dismissed', resolved_at = now(), resolved_by = auth.uid()
   where id = p_flag_id;

  insert into public.audit_log (actor_id, action, batch_id, detail)
  values (
    auth.uid(),
    'flag.dismissed',
    f.batch_id,
    jsonb_build_object('flag_id', p_flag_id, 'kind', f.kind)
  );
end $$;

create or replace function public.unlock_batch(p_batch_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  b             public.export_batches%rowtype;
  v_unconfirmed integer;
begin
  if not public.is_rep() then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into b from public.export_batches where id = p_batch_id for update;
  if not found or b.status <> 'pending_review' then
    raise exception 'BATCH_NOT_PENDING';
  end if;

  if exists (
    select 1 from public.batch_flags
    where batch_id = p_batch_id and status = 'open'
  ) then
    raise exception 'OPEN_FLAGS';
  end if;

  select count(*) into v_unconfirmed
  from public.export_batch_students
  where batch_id = p_batch_id and confirmed_at is null;

  update public.export_batches
     set status = 'ready',
         link_open = false,
         unlocked_at = now()
   where id = p_batch_id;

  insert into public.audit_log (actor_id, action, batch_id, detail)
  values (
    auth.uid(),
    'batch.unlocked',
    p_batch_id,
    jsonb_build_object('unconfirmed', v_unconfirmed)
  );

  return jsonb_build_object('unconfirmed', v_unconfirmed);
end $$;

create or replace function public.mark_exported(p_batch_id uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.export_batches%rowtype;
begin
  if not public.is_rep() then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into b from public.export_batches where id = p_batch_id for update;
  if not found or b.status not in ('ready', 'exported') then
    raise exception 'BATCH_NOT_READY';
  end if;

  update public.export_batches
     set status = 'exported',
         link_open = false,
         exported_at = coalesce(exported_at, now())
   where id = p_batch_id;

  insert into public.audit_log (actor_id, action, batch_id, detail)
  values (
    auth.uid(),
    'batch.exported',
    p_batch_id,
    jsonb_build_object('already_exported', b.exported_at is not null)
  );
end $$;

-- Function privilege hardening (§5.2)
revoke all on function public.normalize_matric(text) from public, anon;
revoke all on function public.consume_rate_limit(text, int, int) from public, anon, authenticated;
revoke all on function public.create_batch(text, text, uuid[]) from public, anon;
revoke all on function public.resync_batch(uuid) from public, anon;
revoke all on function public.set_link_open(uuid, boolean) from public, anon;
revoke all on function public.apply_flag(uuid, text, text) from public, anon;
revoke all on function public.dismiss_flag(uuid) from public, anon;
revoke all on function public.unlock_batch(uuid) from public, anon;
revoke all on function public.mark_exported(uuid) from public, anon;

grant execute on function public.normalize_matric(text) to authenticated, service_role;
grant execute on function public.consume_rate_limit(text, int, int) to service_role;
grant execute on function public.create_batch(text, text, uuid[]) to authenticated;
grant execute on function public.resync_batch(uuid) to authenticated;
grant execute on function public.set_link_open(uuid, boolean) to authenticated;
grant execute on function public.apply_flag(uuid, text, text) to authenticated;
grant execute on function public.dismiss_flag(uuid) to authenticated;
grant execute on function public.unlock_batch(uuid) to authenticated;
grant execute on function public.mark_exported(uuid) to authenticated;
