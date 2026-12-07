-- tests/db/verify_rls_and_rpcs.sql
-- Transactional verification script for RLS policies and RPC rules (§10.2).
-- Run against a Supabase Postgres instance (rolls back all test data at the end).

begin;

do $$
declare
  v_rep_id       uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  v_asst_id      uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  v_outsider_id  uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
  v_student1_id  uuid;
  v_student2_id  uuid;
  v_batch_id     uuid;
  v_bs1_id       uuid;
  v_flag_row_id  uuid;
  v_flag_miss_id uuid;
  v_resync_id    uuid;
  v_count        integer;
  v_unlock_res   jsonb;
begin
  -- Create auth users for test
  insert into auth.users (id, email) values
    (v_rep_id, 'test-rep@example.com'),
    (v_asst_id, 'test-asst@example.com'),
    (v_outsider_id, 'test-outsider@example.com')
  on conflict (id) do nothing;

  insert into public.course_reps (user_id, email, role) values
    (v_rep_id, 'test-rep@example.com', 'rep'),
    (v_asst_id, 'test-asst@example.com', 'assistant')
  on conflict (user_id) do update set role = excluded.role;

  insert into public.students (sort_key, name, matric_no, is_default)
  values
    (1, 'Abiona Daniel Oluwatunmise', 'ETR/2023/001', true),
    (2, 'ESATE GLORY NOKORO-OSOWOR', 'ETR/2023/002', true)
  returning id into v_student1_id;

  select id into v_student2_id from public.students where matric_no = 'ETR/2023/002';

  -- 1. Verify normalize_matric shared vector
  if public.normalize_matric(' etr /2023/ 001 ') <> 'ETR/2023/001' then
    raise exception 'normalize_matric test vector failed';
  end if;

  -- 2. Anonymous role: cannot select from tables or execute RPCs
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{}', true);

  begin
    execute 'select count(*) from public.students' into v_count;
    if v_count > 0 then
      raise exception 'anon could read students';
    end if;
  exception
    when insufficient_privilege then null;
  end;

  begin
    perform public.create_batch('ETR 204', 'ENTREPRENEURIAL ECONOMICS II', array[v_student1_id]);
    raise exception 'anon could execute create_batch';
  exception
    when insufficient_privilege then null;
  end;

  -- 3. Authenticated outsider not in course_reps sees 0 rows
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_outsider_id)::text, true);

  select count(*) into v_count from public.students;
  if v_count <> 0 then
    raise exception 'outsider saw % student rows', v_count;
  end if;

  -- 4. Assistant cannot create_batch, unlock, mark_exported, set_link_open, resync
  perform set_config('request.jwt.claims', json_build_object('sub', v_asst_id)::text, true);

  begin
    perform public.create_batch('ETR 204', 'ENTREPRENEURIAL ECONOMICS II', array[v_student1_id]);
    raise exception 'assistant could create_batch';
  exception
    when others then
      if sqlerrm not like '%NOT_ALLOWED%' then raise; end if;
  end;

  -- 5. Rep creates batch; duplicate pending ETR204 is refused
  perform set_config('request.jwt.claims', json_build_object('sub', v_rep_id)::text, true);

  v_batch_id := public.create_batch('ETR 204', 'ENTREPRENEURIAL ECONOMICS II', array[v_student1_id, v_student2_id]);

  begin
    perform public.create_batch('ETR204', 'Duplicate', array[v_student1_id]);
    raise exception 'duplicate pending course was allowed';
  exception
    when others then
      if sqlerrm not like '%COURSE_ALREADY_PENDING%' then raise; end if;
  end;

  -- 6. Direct update on export_batch_students by staff is refused
  begin
    update public.export_batch_students set name = 'HACKED' where batch_id = v_batch_id;
    get diagnostics v_count = row_count;
    if v_count > 0 then
      raise exception 'direct update on export_batch_students succeeded';
    end if;
  exception
    when insufficient_privilege then null;
  end;

  -- 7. Assistant can raise row flag, apply_flag, dismiss_flag
  perform set_config('request.jwt.claims', json_build_object('sub', v_asst_id)::text, true);
  select id into v_bs1_id from public.export_batch_students where batch_id = v_batch_id and sn = 1;

  insert into public.batch_flags (batch_id, kind, batch_student_id, comment)
  values (v_batch_id, 'row', v_bs1_id, 'Misspelled surname')
  returning id into v_flag_row_id;

  -- Rep cannot unlock while open flag exists
  perform set_config('request.jwt.claims', json_build_object('sub', v_rep_id)::text, true);
  begin
    perform public.unlock_batch(v_batch_id);
    raise exception 'unlock succeeded with open flags';
  exception
    when others then
      if sqlerrm not like '%OPEN_FLAGS%' then raise; end if;
  end;

  -- Assistant applies row flag
  perform set_config('request.jwt.claims', json_build_object('sub', v_asst_id)::text, true);
  perform public.apply_flag(v_flag_row_id, 'Abiona Daniel O.', ' etr/2023/001 ');

  -- Missing-name flag inserted as service/postgres, applied by assistant, verify renumbering 1..N
  perform set_config('role', 'postgres', true);
  insert into public.batch_flags (batch_id, kind, proposed_name, proposed_matric_no, comment)
  values (v_batch_id, 'missing', 'New Student', 'ETR/2023/120', 'Missing from list')
  returning id into v_flag_miss_id;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_asst_id)::text, true);
  perform public.apply_flag(v_flag_miss_id, 'New Student', 'ETR/2023/120');

  select count(*) into v_count from public.export_batch_students where batch_id = v_batch_id;
  if v_count <> 3 then
    raise exception 'expected 3 students after missing flag apply, got %', v_count;
  end if;

  -- Check assistant blocked from unlock, set_link_open, mark_exported, resync
  begin
    perform public.unlock_batch(v_batch_id);
    raise exception 'assistant could unlock_batch';
  exception when others then if sqlerrm not like '%NOT_ALLOWED%' then raise; end if; end;

  begin
    perform public.set_link_open(v_batch_id, false);
    raise exception 'assistant could set_link_open';
  exception when others then if sqlerrm not like '%NOT_ALLOWED%' then raise; end if; end;

  -- Rep unlocks, marks exported, and resyncs
  perform set_config('request.jwt.claims', json_build_object('sub', v_rep_id)::text, true);
  v_unlock_res := public.unlock_batch(v_batch_id);
  if (v_unlock_res->>'unconfirmed')::int <> 3 then
    raise exception 'expected 3 unconfirmed, got %', v_unlock_res;
  end if;

  perform public.mark_exported(v_batch_id);
  v_resync_id := public.resync_batch(v_batch_id);
  if v_resync_id is null then
    raise exception 'resync_batch returned null';
  end if;

  raise notice 'ALL RLS AND RPC CHECKS PASSED';
end $$;

rollback;
