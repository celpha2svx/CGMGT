-- supabase/seed/reps.sql
-- Replace the placeholders below with the real Supabase Auth user UUIDs and emails
-- before running against a live environment. Do NOT commit real IDs or emails.

insert into public.course_reps (user_id, email, role)
values
  ('00000000-0000-0000-0000-000000000001', 'rep@example.com', 'rep'),
  ('00000000-0000-0000-0000-000000000002', 'assistant@example.com', 'assistant')
on conflict (user_id) do update
  set email = excluded.email,
      role  = excluded.role;
