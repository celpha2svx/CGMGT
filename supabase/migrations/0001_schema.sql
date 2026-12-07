-- 0001_schema.sql
-- Luminaries Course Management — Score Sheet Generator Schema

create table public.course_reps (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  role       text not null check (role in ('rep', 'assistant')),
  created_at timestamptz not null default now()
);

create table public.students (
  id          uuid primary key default gen_random_uuid(),
  sort_key    integer not null,                 -- position on the comprehensive list (D-03)
  name        text not null check (length(trim(name)) > 0),   -- D-23: as listed
  matric_no   text not null,                    -- normalized (BR-08)
  is_default  boolean not null default true,    -- base vs outstanding
  archived_at timestamptz,                      -- soft delete (ACT-01)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index students_matric_active
  on public.students (matric_no) where archived_at is null;

create table public.export_batches (
  id              uuid primary key default gen_random_uuid(),
  course_code     text not null,                -- as typed, trimmed (D-15)
  course_key      text generated always as
                    (upper(regexp_replace(course_code, '\s+', '', 'g'))) stored,
  course_title    text not null,
  status          text not null default 'pending_review'
                    check (status in ('pending_review', 'ready', 'exported')),
  link_open       boolean not null default true,
  source_batch_id uuid references public.export_batches(id),   -- resync lineage
  created_by      uuid not null references auth.users(id),
  created_at      timestamptz not null default now(),
  unlocked_at     timestamptz,
  exported_at     timestamptz
);

-- BR-02: one pending batch per course
create unique index one_pending_per_course
  on public.export_batches (course_key) where status = 'pending_review';

create table public.export_batch_students (
  id           uuid primary key default gen_random_uuid(),
  batch_id     uuid not null references public.export_batches(id) on delete cascade,
  student_id   uuid references public.students(id) on delete set null,
  sort_key     integer not null,
  sn           integer not null,
  name         text not null,
  matric_no    text not null,
  confirmed_at timestamptz,
  constraint batch_sn_unique unique (batch_id, sn) deferrable initially deferred
);

create index export_batch_students_batch_idx
  on public.export_batch_students (batch_id, sn);

create table public.batch_flags (
  id                 uuid primary key default gen_random_uuid(),
  batch_id           uuid not null references public.export_batches(id) on delete cascade,
  kind               text not null check (kind in ('row', 'missing')),
  batch_student_id   uuid references public.export_batch_students(id) on delete set null,
  proposed_name      text,
  proposed_matric_no text,
  comment            text check (char_length(comment) <= 500),
  status             text not null default 'open'
                       check (status in ('open', 'resolved', 'dismissed')),
  submitter_ip_hash  text,
  created_at         timestamptz not null default now(),
  resolved_at        timestamptz,
  resolved_by        uuid references auth.users(id),
  constraint flag_shape check (
       (kind = 'row'     and batch_student_id is not null)
    or (kind = 'missing' and proposed_name is not null)
  )
);

create index batch_flags_batch_status_idx
  on public.batch_flags (batch_id, status);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  actor_id   uuid,
  action     text not null,
  batch_id   uuid,
  detail     jsonb,                              -- ids and counts only, never names or matric numbers
  created_at timestamptz not null default now()
);

create table public.rate_limits (
  key          text primary key,
  window_start timestamptz not null,
  hits         integer not null default 0
);
