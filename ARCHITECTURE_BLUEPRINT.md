# Score Sheet Generator: Architecture Blueprint

**Version:** 1.0, ready for build
**Based on:** REQUIREMENTS.md v0.1, DECISIONS_v0.2.md, roster_seed.csv, ETR_204_Score_sheet.docx (layout reference)
**Model:** BTDM (Build, Test, Deploy, Monitor), with Security, Frontend, API contract, and Backend sections

**How to use:** Build in the milestone order in §10. Each milestone has a Done definition. Requirement IDs appear in brackets, for example [REV-03]. If this blueprint and another document disagree, this blueprint wins, then DECISIONS, then REQUIREMENTS.

---

## 1. Decisions Applied

| Source | Decision | Architecture effect |
|---|---|---|
| D-01 | No score entry | Export is a blank template; no score storage |
| D-02 | Grade bands A 70+, B 60–69, C 50–59, D 45–49, E 40–44, F below 40; PASSED = E and above | Used by the .xlsx Gr formula and the summary logic |
| D-03 | S/N follows the order of the comprehensive list | Each student has a `sort_key`. S/N is assigned by `sort_key` |
| D-04 | Two accounts: Course Rep (full rights) and Assistant (see §2.1) | `course_reps.role` = `rep` or `assistant` |
| D-05 | Email + password, with password reset | Supabase Auth, password sign-in |
| D-06 | No student login | Public review route, server-side validated |
| D-18 | Nothing deleted automatically | No retention job. Archive is soft delete |
| D-23 | Names stored exactly as listed (trimmed only) | No case conversion |
| D-24 | Seed only the 110 names. Outstanding students are added at export prep (ACT-02). ETR/2023/095 not added | Seed from `roster_seed.csv` |

## 2. Assumptions to Confirm

These are interpretations made for the build. Each is reversible with a small change.

- **A-01 Assistant rights.** The assistant can add, edit, and archive students, toggle outstanding status, raise flags on rows, and apply or dismiss flags. The assistant cannot create batches, create or close review links, unlock, export, or resync. The rep does all of those.
- **A-02 Link lifecycle.** The review link closes automatically at unlock and at export. The rep can reopen it only while the batch is `pending_review`.
- **A-03 Missing-name students.** A student added from a "My name isn't here" flag is appended to the end of the order, and is added to the roster as a default student.
- **A-04 Gr column.** The v0.1 spec defined formulas for Total and the summary only. This blueprint also adds the Gr formula, so the Gr column is not left blank in the .xlsx.
- **A-05 Roster seed.** Only the 110 names are seeded. Outstanding students such as `GLY/2019/051` are added at export prep. `ETR/2023/095` (Ibukun Omolola Elizabeth) is not seeded.
- **A-06 Decimal scores.** Grades use lower-bound thresholds, so 69.5 is B and 39.5 is F. Confirm whether the department rounds scores before grading.
- **A-07 Resync.** Resync builds a new pending batch from the exported batch's student set, reading the current names and matric numbers from the roster. Students archived since then are dropped.
- **A-08 exported_at.** Set on the first export only. Re-downloads do not change it.

---

## 3. Architecture Overview

```
  Rep / Assistant browser                  Student phone browser
  ┌──────────────────────────┐             ┌──────────────────────────┐
  │ Next.js dashboard (SSR)  │             │ Next.js /review/[id]     │
  │ Server Actions           │             │ (noindex, mobile-first)  │
  │ Session cookie (SSR)     │             └────────────┬─────────────┘
  └───────────┬──────────────┘                          │ fetch (JSON)
              │ supabase-js (user JWT, RLS enforced)     ▼
              │                              ┌──────────────────────────┐
              │                              │ Route Handlers           │
              │                              │ /api/review/...         │
              │                              │ validate, rate-limit,    │
              │                              │ service role (server)    │
              │                              └────────────┬─────────────┘
              ▼                                           ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ Supabase                                                            │
  │  Auth (email+password)                                              │
  │  Postgres: tables + RLS + RPC functions (multi-step writes)         │
  └─────────────────────────────────────────────────────────────────────┘
              ▲
              │ export route (Node runtime): docx + exceljs
  Rep browser ┘  GET /api/batches/[id]/export?format=docx|xlsx
```

**Trust boundaries.** The browser is untrusted. Staff writes go through the user's session with RLS enforced, and multi-step writes go through RPC functions that check the role themselves. Student writes go through Route Handlers that use the service-role key on the server, validate every input, and check batch state before writing. The service-role key never reaches the browser.

### 3.1 Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js, App Router, TypeScript | Server Components, Server Actions, Route Handlers |
| Styling | Tailwind CSS | Mobile-first utilities |
| Validation | zod | Shared schemas for forms and route bodies |
| Auth and DB | Supabase (Auth, Postgres, RLS) | Session via `@supabase/ssr` |
| Client library | `@supabase/supabase-js` | |
| Word export | `docx` (npm) | Node runtime only |
| Excel export | `exceljs` (npm) | Node runtime only; writes formulas |
| Hosting | Vercel | Node runtime for export route |
| Rate limiting | Postgres function (`consume_rate_limit`) | No extra service |
| Tests | Vitest (unit), Playwright (E2E), pgTAP or SQL test scripts (RLS) | |

Pin exact versions in `package.json` at build time. Do not use floating tags.

### 3.2 Folder Structure

```
score-sheet/
  app/
    (auth)/login/page.tsx
    (auth)/reset-password/page.tsx
    auth/callback/route.ts
    (dashboard)/layout.tsx              # top bar, auth check, role
    (dashboard)/page.tsx                # roster + batch panel
    (dashboard)/batches/[id]/page.tsx   # flags, status, history
    review/[batchId]/page.tsx           # public, noindex
    api/review/[batchId]/route.ts       # GET snapshot
    api/review/[batchId]/confirm/route.ts
    api/review/[batchId]/flags/route.ts
    api/batches/[id]/export/route.ts    # GET docx|xlsx (rep only)
  components/                           # UI pieces
  lib/
    supabase/server.ts                  # session client (cookies)
    supabase/browser.ts
    supabase/admin.ts                   # service role; import "server-only"
    matric.ts                           # normalize and warn
    grades.ts                           # bands, single source
    validation.ts                       # zod schemas
    rate-limit.ts
    export/docx.ts
    export/xlsx.ts
    export/filename.ts
  middleware.ts
  supabase/
    migrations/0001_schema.sql
    migrations/0002_rls.sql
    migrations/0003_functions.sql
    seed/reps.sql                       # placeholders, filled per environment
  scripts/seed-roster.ts                # imports roster_seed.csv, idempotent
  tests/
    unit/  e2e/  db/
  next.config.ts                        # security headers
```

---

## 4. Data Model

### 4.1 Tables

```sql
-- 0001_schema.sql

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
```

### 4.2 Seed Data

- Import `roster_seed.csv` into `students` (110 rows, all base). `sort_key` comes from the file. The import is idempotent: upsert on `matric_no` where not archived.
- Insert the two `course_reps` rows once the auth users exist (see §8.3).

---

## 5. Security and Authorization

### 5.1 Capability Matrix

| Capability | Rep | Assistant | Student (link) | Anonymous |
|---|---|---|---|---|
| Sign in / reset password | ✔ | ✔ | — | — |
| Read dashboard, roster, batches | ✔ | ✔ | — | — |
| Add, edit, archive students | ✔ | ✔ | — | — |
| Toggle default / outstanding | ✔ | ✔ | — | — |
| Create batch (snapshot) | ✔ | — | — | — |
| Create, copy, close review link | ✔ | Copy only | — | — |
| Read review snapshot (open link) | ✔ | ✔ | ✔ | ✔ (with batch UUID) |
| Confirm own row | — | — | ✔ | ✔ (with batch UUID) |
| Flag own row, report missing name | — | — | ✔ | ✔ (with batch UUID) |
| Raise row flag | ✔ | ✔ | — | — |
| Apply or dismiss flags | ✔ | ✔ | — | — |
| Unlock batch | ✔ | — | — | — |
| Download .docx / .xlsx | ✔ | — | — | — |
| Mark exported | ✔ | — | — | — |
| Resync | ✔ | — | — | — |
| Read audit log | ✔ | — | — | — |

Note: "Anonymous" in the last column applies only to the public review routes. Those routes hold the batch UUID, and nothing else.

### 5.2 Row Level Security

RLS is enabled on every table. Anonymous users have no table policies, so they cannot read or write any table directly. The public review routes use the service role on the server and enforce their own checks (§5.4).

```sql
-- 0002_rls.sql

-- Helpers. SECURITY DEFINER with an empty search_path.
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

alter table public.course_reps        enable row level security;
alter table public.students           enable row level security;
alter table public.export_batches     enable row level security;
alter table public.export_batch_students enable row level security;
alter table public.batch_flags        enable row level security;
alter table public.audit_log          enable row level security;
alter table public.rate_limits        enable row level security;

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
    and exists (select 1 from public.export_batches b
                where b.id = batch_flags.batch_id and b.status = 'pending_review')
    and exists (select 1 from public.export_batch_students e
                where e.id = batch_flags.batch_student_id
                  and e.batch_id = batch_flags.batch_id)
  );

create policy rep_read_audit on public.audit_log for select to authenticated
  using (public.is_rep());

-- No client policies on rate_limits. Service role only.
revoke all on public.rate_limits from anon, authenticated;
revoke all on public.audit_log from anon;
```

**Writes to `export_batches`, `export_batch_students`, and resolution of `batch_flags` happen only through RPC functions (§6).** Those functions run as SECURITY DEFINER and check the role on their first line. This keeps status transitions and renumbering in one place.

**Function grants.** Revoke execute from `PUBLIC` and `anon` on every function, then grant execute to `authenticated` only for the RPC functions in §6. `consume_rate_limit` is granted to `service_role` only.

### 5.3 Route Guard (Middleware)

- Public paths: `/login`, `/reset-password`, `/auth/callback`, `/review/*`, `/api/review/*`.
- All other paths require a valid session (`supabase.auth.getUser()` in middleware, which also refreshes the session cookie).
- On the dashboard layout, the server looks up `course_reps` for the user. No row means the user is signed out and sent to `/login` with "This account is not authorized."
- Role-restricted UI and routes (rep-only buttons, `/api/batches/*/export`) are checked on the server. Hiding a button is not the control.

### 5.4 Public Route Controls

These checks run on every public request, in this order:

1. **Method and body.** Only the documented methods. Body parsed with zod. Unknown fields rejected.
2. **Batch exists and is open.** Load the batch by UUID. Missing or `link_open = false` returns `LINK_CLOSED` (no rows, no counts).
3. **Batch state.** Confirm and flag writes require `status = 'pending_review'`.
4. **Row ownership.** Any `batchStudentId` must belong to this batch (`where id = ? and batch_id = ?`).
5. **Honeypot.** The flag form includes a hidden `website` field. If it is filled, return `201 {ok:true}` and store nothing.
6. **Rate limit.** Keys are `flag:<ipHash>` (10 per 10 minutes), `flag-batch:<batchId>` (100 per hour), and `confirm:<ipHash>` (60 per 10 minutes). Exceeding a limit returns `429 RATE_LIMITED`.
7. **Input limits.** Comment at most 500 characters. Names at most 120. Matric at most 20. Text is stored as plain text and rendered by React, which escapes it.

**IP handling.** Store only `HMAC-SHA256(ip, IP_HASH_SALT)`. Never store raw IPs. Never log raw IPs.

**Snapshot response.** The review route returns only the snapshot columns (`id`, `sn`, `name`, `matric_no`, `confirmed`), plus course code, course title, status, and link state. It never queries `students` and never returns grades or other batches.

### 5.5 Headers and Cookies

Set in `next.config.ts` for all routes:
- `Content-Security-Policy`: `default-src 'self'`; `img-src 'self' data:`; `style-src 'self' 'unsafe-inline'`; `script-src 'self'` (plus Next.js requirements); `frame-ancestors 'none'`; `form-action 'self'`.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` (review routes), `Strict-Transport-Security`.
- Review routes add `X-Robots-Tag: noindex, nofollow` and `<meta name="robots" content="noindex">`.
- Auth cookies: `HttpOnly`, `Secure`, `SameSite=Lax` (set by `@supabase/ssr`).

### 5.6 Secrets

| Variable | Scope | Where |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Browser | Vercel env, all environments |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser | Vercel env, all environments |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only | Vercel env, Production and Preview only |
| `IP_HASH_SALT` | Server only | Vercel env, random 32+ bytes |
| `APP_URL` | Server | Vercel env, used in redirects |

`lib/supabase/admin.ts` begins with `import "server-only"` so the build fails if a client component imports it.

### 5.7 Threat Register

| Threat | Mitigation |
|---|---|
| Review link forwarded beyond the class | Unguessable UUID; link closes at unlock and export; noindex; no-referrer; data limited to the snapshot |
| Spam or fake flags | Honeypot, per-IP and per-batch rate limits, comment cap, rep review before any change |
| Batch enumeration | UUID v4 (122 random bits); route returns the same response shape for unknown and closed batches |
| Student changes data outside the batch | Public routes cannot write `students`; the only public writes are confirm and flag rows |
| Privilege escalation (assistant unlocks or exports) | RPC role checks, RLS write policies, and server-side route checks, all three |
| Direct table writes that skip rules | No client write policies on `export_batches`, `export_batch_students`, or flag resolution |
| SQL injection | Parameterized queries only; RPC arguments typed |
| XSS through names or comments | React escaping; no `dangerouslySetInnerHTML`; CSP |
| CSRF on staff actions | Server Actions (built-in origin checks); route handler GET for export is read-only |
| Brute-force login | Supabase Auth rate limits; public sign-up disabled |
| PII in logs | Structured logs carry ids and counts only; audit detail carries ids only |
| Stale snapshot after roster change | Snapshots are independent; roster edits do not change an open batch; resync is explicit |

---

## 6. Business Logic (Backend Contract)

### 6.1 Helper Functions

```sql
-- 0003_functions.sql

create or replace function public.normalize_matric(p text) returns text
language sql immutable as $$
  select regexp_replace(
           regexp_replace(upper(trim(p)), '\s*/\s*', '/', 'g'),
           '\s+', ' ', 'g');
$$;

create or replace function public.consume_rate_limit(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_hits int;
begin
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, now(), 1)
  on conflict (key) do update set
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds)
                        then now() else r.window_start end,
    hits         = case when r.window_start < now() - make_interval(secs => p_window_seconds)
                        then 1 else r.hits + 1 end
  returning hits into v_hits;
  return v_hits <= p_limit;
end $$;
```

Matric normalization in TypeScript (`lib/matric.ts`) must produce the same result as `normalize_matric`. Include a shared test vector: `" etr /2023/ 001 "` → `ETR/2023/001`.

### 6.2 RPC Functions

All functions below are SECURITY DEFINER with `search_path = ''`, check their role first, and write to `audit_log` with ids only.

| Function | Role | Behavior | Errors |
|---|---|---|---|
| `create_batch(p_course_code, p_course_title, p_student_ids uuid[]) → uuid` | rep | Insert batch as `pending_review`. Insert snapshot rows for the given active students, ordered by `sort_key`, with `sn = row_number()`. | `NOT_ALLOWED`, `VALIDATION_FAILED`, `COURSE_ALREADY_PENDING`, `EMPTY_BATCH` |
| `resync_batch(p_source_batch_id) → uuid` | rep | Source must be `exported`. Creates a new pending batch with the same course and the same student set, reading current names and matric numbers from `students`. Skips archived students. | `NOT_ALLOWED`, `BATCH_NOT_EXPORTED`, `COURSE_ALREADY_PENDING` |
| `set_link_open(p_batch_id, p_open) → void` | rep | Opening requires `pending_review`. Closing is always allowed. | `NOT_ALLOWED`, `BATCH_NOT_PENDING` |
| `apply_flag(p_flag_id, p_name, p_matric_no) → void` | staff | See 6.3. | `NOT_ALLOWED`, `FLAG_NOT_OPEN`, `BATCH_NOT_PENDING`, `MATRIC_EXISTS`, `VALIDATION_FAILED` |
| `dismiss_flag(p_flag_id) → void` | staff | Open → dismissed. Batch must be `pending_review`. | `NOT_ALLOWED`, `FLAG_NOT_OPEN` |
| `unlock_batch(p_batch_id) → jsonb` | rep | Requires `pending_review` and zero open flags. Sets `ready`, `link_open = false`, `unlocked_at = now()`. Returns `{unconfirmed: n}` so the UI can warn. | `NOT_ALLOWED`, `BATCH_NOT_PENDING`, `OPEN_FLAGS` |
| `mark_exported(p_batch_id) → void` | rep | Requires `ready` or `exported`. Sets `exported`, `link_open = false`, `exported_at = coalesce(exported_at, now())`. | `NOT_ALLOWED`, `BATCH_NOT_READY` |

Staff roster edits (students table) and raising row flags do not use RPCs. They use the session client and RLS (§5.2).

### 6.3 apply_flag

```sql
create or replace function public.apply_flag(p_flag_id uuid, p_name text, p_matric_no text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  f        public.batch_flags%rowtype;
  b        public.export_batches%rowtype;
  v_row    public.export_batch_students%rowtype;
  v_name   text := trim(p_name);
  v_matric text := public.normalize_matric(p_matric_no);
  v_key    integer;
  v_student uuid;
begin
  if not public.is_staff() then raise exception 'NOT_ALLOWED'; end if;
  if v_name = '' or v_matric = '' then raise exception 'VALIDATION_FAILED'; end if;

  select * into f from public.batch_flags where id = p_flag_id for update;
  if not found or f.status <> 'open' then raise exception 'FLAG_NOT_OPEN'; end if;

  select * into b from public.export_batches where id = f.batch_id;
  if b.status <> 'pending_review' then raise exception 'BATCH_NOT_PENDING'; end if;

  if f.kind = 'row' then
    select * into v_row from public.export_batch_students where id = f.batch_student_id;
    if v_row.student_id is null then raise exception 'VALIDATION_FAILED'; end if;
    if exists (select 1 from public.students
               where matric_no = v_matric and archived_at is null and id <> v_row.student_id)
      then raise exception 'MATRIC_EXISTS'; end if;

    update public.students
       set name = v_name, matric_no = v_matric, updated_at = now()
     where id = v_row.student_id;

    update public.export_batch_students
       set name = v_name, matric_no = v_matric, confirmed_at = null   -- BR-05
     where id = v_row.id;

  else  -- missing: a new student, appended to the end (A-03)
    if exists (select 1 from public.students where matric_no = v_matric and archived_at is null)
      then raise exception 'MATRIC_EXISTS'; end if;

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
    from (select id, row_number() over (order by sort_key, id) as rn
            from public.export_batch_students where batch_id = f.batch_id) r
   where e.id = r.id;

  update public.batch_flags
     set status = 'resolved', resolved_at = now(), resolved_by = auth.uid()
   where id = p_flag_id;

  insert into public.audit_log (actor_id, action, batch_id, detail)
  values (auth.uid(), 'flag.applied', f.batch_id,
          jsonb_build_object('flag_id', p_flag_id, 'kind', f.kind));
end $$;
```

### 6.4 Business Rule Enforcement Map

| Rule | Where enforced |
|---|---|
| BR-01 student exists once | Unique partial index on `students.matric_no` |
| BR-02 one pending batch per course | Partial unique index on `course_key` |
| BR-03 lifecycle and edits only when pending | RPC state checks; flag insert policy checks `pending_review` |
| BR-04 exported batches immutable | No RPC updates `exported` batches except `mark_exported`; resync creates a new batch |
| BR-05 correction clears confirmation | `apply_flag` sets `confirmed_at = null` |
| BR-06 grade from total | Formula (.xlsx) and grade function (`lib/grades.ts`) |
| BR-07 archived excluded from new batches | `create_batch` and `resync_batch` filter `archived_at is null` |
| BR-08 matric normalization | `normalize_matric` in SQL; `lib/matric.ts` in TypeScript; same test vector |

---

## 7. API Contract

### 7.1 Conventions

- Errors: `{ "error": { "code": "STRING_CODE", "message": "Human-readable" } }`.
- Dates in ISO 8601 UTC. The sheet date uses `Africa/Lagos` (D-17).
- Staff operations are Server Actions that wrap the RPCs above. They return `{ ok: true, data }` or `{ ok: false, error }`.
- Public endpoints are JSON Route Handlers.
- Every response from public routes sets `Cache-Control: no-store`.

### 7.2 Public Endpoints (Student)

**GET `/api/review/{batchId}`**

Response when open:
```json
{
  "batch": {
    "id": "uuid",
    "courseCode": "ETR 204",
    "courseTitle": "ENTREPRENEURIAL ECONOMICS II",
    "status": "pending_review",
    "linkOpen": true
  },
  "progress": { "confirmed": 42, "total": 110, "openFlags": 0 },
  "students": [
    { "id": "uuid", "sn": 1, "name": "Abiona Daniel Oluwatunmise",
      "matricNo": "ETR/2023/001", "confirmed": false }
  ]
}
```
Response when closed or unknown (same shape for both): `{ "batch": { "id": "uuid", "linkOpen": false }, "students": [] }`.

**POST `/api/review/{batchId}/confirm`**
Request: `{ "batchStudentId": "uuid" }`
Response: `200 { "ok": true, "confirmed": true }`. Idempotent: `coalesce(confirmed_at, now())`.
Errors: `404 NOT_FOUND` (row not in batch), `409 LINK_CLOSED`, `429 RATE_LIMITED`.

**POST `/api/review/{batchId}/flags`**

Request, row flag:
```json
{ "kind": "row", "batchStudentId": "uuid", "comment": "Surname spelled wrong", "website": "" }
```
Request, missing name:
```json
{ "kind": "missing", "proposedName": "Full Name", "proposedMatricNo": "ETR/2023/120",
  "comment": "Note for the rep", "website": "" }
```
Response: `201 { "ok": true }`.
Validation: `comment` required for `row` (3 to 500 characters). For `missing`, `proposedName` required (2 to 120), `proposedMatricNo` optional but normalized if present, `comment` optional (max 500).
Errors: `400 VALIDATION_FAILED`, `404 NOT_FOUND`, `409 LINK_CLOSED`, `429 RATE_LIMITED`.

### 7.3 Staff Server Actions

| Action | Input | Calls |
|---|---|---|
| `addStudent` | name, matricNo, isDefault | Insert into `students` with `sort_key = max + 1` |
| `updateStudent` | id, name, matricNo | Update `students` (normalize, warn if pattern differs) |
| `archiveStudent` | id | Set `archived_at` (rep and assistant) |
| `setDefault` | id, isDefault | Update `students.is_default` |
| `createBatch` | courseCode, courseTitle, studentIds[] | `create_batch` (rep only) |
| `setLinkOpen` | batchId, open | `set_link_open` (rep only) |
| `applyFlag` | flagId, name, matricNo | `apply_flag` |
| `dismissFlag` | flagId | `dismiss_flag` |
| `raiseRowFlag` | batchId, batchStudentId, comment | Insert into `batch_flags` (RLS) |
| `unlockBatch` | batchId | `unlock_batch` (rep only) |
| `resyncBatch` | sourceBatchId | `resync_batch` (rep only) |

The one-off student flow in the batch dialog calls `addStudent` with `isDefault = false`, then `createBatch` with the selected ids.

### 7.4 Export Endpoint

**GET `/api/batches/{id}/export?format=docx|xlsx`**

- Runtime: Node.js.
- Auth: session required, role must be `rep`. Otherwise `403 NOT_ALLOWED`.
- Batch must be `ready` or `exported`. Otherwise `409 BATCH_NOT_READY`.
- Reads the snapshot through the session client (RLS). Rows ordered by `sn`.
- Responds with the file and `Content-Disposition: attachment; filename="ETR204_2026-12-06.docx"`.
- The file name is `{course_key}_{YYYY-MM-DD}` with the extension. `course_key` has no spaces. The date is in `Africa/Lagos`.
- Does not change batch status. The client calls `mark_exported` after a successful download.

---

## 8. Frontend (UI and UX)

### 8.1 Screens

| Route | Who | Purpose |
|---|---|---|
| `/login` | Anyone | Email and password. Link to reset |
| `/reset-password` | Anyone with reset link | Set new password |
| `/` | Rep, assistant | Roster, action bar, batch panel |
| `/batches/[id]` | Rep, assistant | Batch detail: confirmations, flags, history |
| `/review/[batchId]` | Students (link) | Confirm, flag, report missing name |

### 8.2 Dashboard Layout

**Top bar (DASH-01 related):** product name on the left. Right side: signed-in email, role badge ("Course Rep" or "Assistant"), **Reset password**, **Sign out**.

**Action bar (DASH-01):**

| Control | Rep | Assistant | Behavior |
|---|---|---|---|
| Edit Roster (toggle) | ✔ | ✔ | Shows Edit and Delete on rows, and enables Add Student |
| Add Student | ✔ | ✔ | Enabled only in Edit mode. Modal: name, matric, "Add to base" (default) |
| Outstanding Students | ✔ | ✔ | Opens the outstanding pool (`is_default = false`): view, add, edit, archive. Batch choices are made at export prep (§8.4) |
| Create Review Link | ✔ | — | Opens batch prep dialog (§8.4) |
| Export Sheet | ✔ | — | Enabled when the current batch is `ready` or `exported` (§8.5) |

**Roster overview (DASH-02):** "Base: 110 students" (count of active, default students). Search box filters instantly by name or matric prefix (case-insensitive, substring match on `matric_no` for prefixes like `ETR/2023` or `GLY/`).

**Roster table (DASH-03):**
- Columns: S/N, Name, Matric No.
- S/N is the row's position among base students in `sort_key` order (1..110).
- Read mode by default. In Edit mode, each row shows **Edit** and **Delete**. Delete asks for confirmation and archives the student.
- Mobile width: the table becomes stacked cards with the same fields.

**Batch panel (DASH-05):** course code and title (current pending or ready batch), status pill, "Confirmed 42 / 110", open flags count, actions:
- **Copy review link** (rep and assistant)
- **Review flags** (opens flags list; assistant can apply and dismiss)
- **Close link / Reopen link** (rep only; reopen only while pending)
- **Unlock for export** (rep only; disabled while open flags exist; shows a confirmation with the unconfirmed count)
- **History** list: past batches with status and exported date. **Resync** (rep only, exported batches)

### 8.3 Edit Behaviour

- Toggling Edit mode does not change data. Edits save on submit, with inline validation.
- Matric entry shows a warning (not an error) if the pattern is not `PREFIX/YYYY/NNN` (BR-08, D-20).
- Names are saved exactly as typed, after trimming (D-23). Do not auto-capitalize.
- Duplicate matric on add or edit shows an error and blocks the save.

### 8.4 Batch Prep Dialog (Create Review Link)

1. **Course code** (free text, required) and **course title** (free text, required). Prefilled from the most recent batch.
2. **Students** list with checkboxes:
   - Base students checked by default. The course rep can uncheck any of them for this batch.
   - Outstanding students (the outstanding pool) listed in a separate section, unchecked. The course rep checks the ones who owe this course.
   - **Add one-off student** inline (name, matric). Saved to the outstanding pool, then checked for this batch.
3. Summary line: "110 students selected."
4. **Create and copy link** calls `createBatch`, then copies `/review/{batchId}` to the clipboard and shows it with a share button.

If a pending batch already exists for the course, the dialog shows "A review is already open for ETR 204" with **Open it** instead.

### 8.5 Flags, Unlock, and Export

**Flags dialog (REV-04):** list of open flags.
- Row flag: shows current name and matric, the student's comment, and two inputs prefilled with the current values. **Apply** calls `applyFlag`. **Dismiss** calls `dismissFlag`.
- Missing-name flag: shows the proposed name and matric and the note. Inputs prefilled. **Apply** adds the student to the roster and the batch. **Dismiss** closes it.
- Apply and dismiss are available to rep and assistant.

**Export dialog (rep only):**
- Format choice: Word (.docx) or Excel (.xlsx).
- **Download** triggers `GET /api/batches/{id}/export?format=…`.
- On success, the client calls `mark_exported` and shows "Marked as exported. Re-download is available any time."
- Note under the buttons: "Changes to the roster do not change this batch. Use Resync to make a new batch."

### 8.6 Review Page (`/review/[batchId]`) — Mobile First

- Header: course code and title, "Confirm your name and matric number."
- Progress bar: "42 of 110 confirmed."
- Short notice: "Your name and matric number are shown to members of this class. Do not share this link outside the class."
- Search box (name or matric). Results update as you type.
- Each student is a card: S/N, name, matric, and two buttons:
  - **Confirm** (becomes **Confirmed ✓** after tap; tapping again does nothing)
  - **Flag** (opens a sheet with a comment field, 3 to 500 characters)
- Bottom button: **My name isn't here** (opens a sheet with name, matric, and an optional note).
- Closed state: "This list is closed. Please contact your course rep."
- Touch targets at least 44 px. Text at least 16 px. No horizontal scrolling at 360 px width.

### 8.7 States and Errors

| State | Display |
|---|---|
| No batch yet | Empty batch panel with **Create Review Link** (rep) or "No review open" (assistant) |
| No students in base | Empty roster with **Add Student** (in Edit mode) |
| Export blocked | Button disabled with reason: "Unlock the batch first" |
| Server error | Toast with a short message and a retry. No raw error text |
| Rate limited (student) | "Too many requests. Try again in a few minutes." |
| Link closed (student) | Closed message, no list |

### 8.8 Accessibility

- All controls labelled. Modals trap focus and close on Escape.
- Status is not conveyed by colour alone (text labels on pills).
- Contrast at least WCAG AA.
- Keyboard works for every action on the dashboard.

---

## 9. Export Specification (EXP-01 to EXP-05)

### 9.1 Shared Content

| Element | Value |
|---|---|
| Line 1 (bold, centred) | OBAFEMI AWOLOWO UNIVERSITY, ILE IFE, NIGERIA |
| Line 2 (bold, centred) | Institute for Entrepreneurship and Development Studies |
| Course code | `COURSE CODE: {course_code}` with runs of spaces collapsed to one |
| Course title | `COURSE TITLE: {course_title}` |
| Title | EXAM SCORE SHEET (bold, centred) |
| Table header | S/N · NAME · MATRIC NO · C/A (A) Total 40mks · Exam Total 60 mks · Total 100 mks · Gr |
| Rows | One per snapshot row, ordered by `sn`. S/N and NAME and MATRIC NO filled. Score cells blank (D-01) |
| Summary (grades) | SUMMARY OF GRADES. Columns GRADE · No · %. Rows A, B, C, D, E, F, TOTAL |
| Summary (pass) | Columns (blank) · No · %. Rows PASSED, FAILED, TOTAL |
| Footer | NAME OF EXAMINER, SIGNATURE, DATE (all blank) |

The template text includes stray double spaces such as "ETR  204". The generator writes single spaces.

### 9.2 .docx (EXP-01)

- A4, portrait. Margins set to match the template (read the template's section properties during build and copy them).
- Main table: header row marked to repeat on every page (`tblHeader`). Rows do not split across pages.
- Matric numbers as text.
- Summary counts and percentages are blank in the .docx, because scores are not entered in the app.
- Build with the `docx` library. Verify by converting to PDF in a test run and checking the header repeats on page 2.

### 9.3 .xlsx (EXP-02)

Layout:

| Rows | Content |
|---|---|
| 1 | Line 1 (merged A1:G1, bold, centred) |
| 2 | Line 2 (merged A2:G2, bold, centred) |
| 3 | COURSE CODE |
| 4 | COURSE TITLE |
| 5 | EXAM SCORE SHEET (bold, centred) |
| 7 | Table header |
| 8 to 7+N | Student rows |
| 9+N | Blank |
| 10+N | SUMMARY OF GRADES |
| 11+N | Header: GRADE · No · % |
| 12+N to 17+N | A to F |
| 18+N | TOTAL |
| 20+N | PASSED, FAILED, TOTAL block |
| after | Examiner, signature, date |

Column widths: A 6, B 40, C 18, D 16, E 16, F 14, G 8.

Cell formulas, for row `r`:

- Total (F): `=IF(AND(ISNUMBER(D{r}),ISNUMBER(E{r})),D{r}+E{r},"")`
- Gr (G): `=IF(ISNUMBER(F{r}),IF(F{r}>=70,"A",IF(F{r}>=60,"B",IF(F{r}>=50,"C",IF(F{r}>=45,"D",IF(F{r}>=40,"E","F"))))),"")`

Summary formulas, with `first` and `last` as the student row range:

- Grade count for A: `=COUNTIF(G{first}:G{last},"A")`, and similarly for B to F.
- Percent: `=IF($B${total}=0,"",B{row}/$B${total})`, formatted as a percentage.
- TOTAL grade count: `=SUM(B{A}:B{F})`.
- PASSED: `=SUM(B{A}:B{E})`. FAILED: `=B{F}`. TOTAL: `=B{PASSED}+B{FAILED}`.

Other details:
- MATRIC NO cells are text (number format `@`, set before writing the value).
- Data validation on D (0 to 40) and E (0 to 60), decimal. Confirm the caps against the department's C/A and exam maxima before release.
- Freeze panes below the header row. Print titles repeat row 7. Fit to one page wide.
- Grade thresholds appear in formulas. Changing bands means changing the formula, so keep them in one place in the generator code.

### 9.4 Finalize

After a successful download, the client calls `mark_exported`. Re-download produces the same file from the same snapshot.

---

## 10. BTDM Plan

### 10.1 Build

**Milestones (in order).** Each milestone must meet its Done definition before the next begins.

| # | Milestone | Scope | Done when |
|---|---|---|---|
| M1 | Foundation | Repo, Next.js, Tailwind, Supabase clients, migrations 0001 to 0003, middleware, login, reset, sign-out, role check | Rep and assistant can sign in. An account not in `course_reps` is refused. Anonymous client cannot read `students` |
| M2 | Roster | Seed script, dashboard table, search, Edit mode, add, edit, archive, outstanding drawer, base count | Seeded base count is 110, and the outstanding pool starts empty. Search by `ETR/2023` returns the 2023 students. Archive hides a row without deleting it |
| M3 | Batch and review link | Prep dialog, `create_batch`, review route, confirm, row flag, missing-name flag, closed state, rate limits | Creating a batch of 110 produces a link. A student can confirm and flag. Closed link shows no rows |
| M4 | Flags and unlock | Flags dialog, `apply_flag`, `dismiss_flag`, unlock rules, link closes on unlock, resync | Applying a flag updates roster and snapshot, renumbers, clears confirmation. Unlock blocked with open flags |
| M5 | Export | `docx` and `xlsx` generators, download route, filename rule, `mark_exported` | Scenario 3 passes. The .docx opens in Word or LibreOffice with the header repeating. The .xlsx recalculates totals and grades |
| M6 | Deploy and monitor | Production environment, headers, alerts, runbook | §10.3 checklist passes |

**Build rules for the AI builder:**
- Do not add features outside this blueprint. Put any idea in an "ideas" list for later.
- Write migrations as numbered files. Never edit a migration that has run in a shared environment.
- Keep the matric rule and the grade bands in one module each, and test them.
- Generate Supabase types from the schema and use them everywhere.
- No `localStorage` for data. Server state only.

### 10.2 Test

**Unit (Vitest)**
- `normalizeMatric` matches the SQL function on the shared vector set.
- Grade bands: boundary values 0, 39.9, 40, 44.9, 45, 49.9, 50, 59.9, 60, 69.9, 70, 100.
- Total formula returns blank unless both scores are numbers.
- Name trim keeps capitals and hyphens (`ESATE GLORY NOKORO-OSOWOR`).
- Filename builder: `ETR 204` → `ETR204_2026-12-06.docx` using the `Africa/Lagos` date.

**Database (SQL test scripts, run as each role)**
- Anonymous: cannot `select` from any table. Cannot execute any RPC.
- Assistant: `create_batch`, `unlock_batch`, `mark_exported`, `set_link_open`, and `resync_batch` all return `NOT_ALLOWED`. `apply_flag` and `dismiss_flag` succeed on a pending batch.
- Rep: all RPCs succeed in the right states. `unlock_batch` with an open flag returns `OPEN_FLAGS`.
- Authenticated user not in `course_reps`: sees zero rows in every table.
- Direct `update` on `export_batch_students` by any staff user is refused.
- Two pending batches for `ETR 204` and `ETR204` are refused (course key).
- Renumbering: after `apply_flag` for a missing name, `sn` values are `1..N` with no gaps and no duplicates.

**API and Route (integration)**
- Review route for an unknown UUID and a closed batch return identical response shapes.
- Confirm on a row from another batch returns `404`.
- Flag with honeypot filled returns `201` and writes nothing.
- Rate limit: the 11th flag from one IP within 10 minutes returns `429`.
- Export route as assistant returns `403`. As rep on a pending batch returns `409`.

**End to end (Playwright)**
Desktop and mobile (360 px) projects.

**Acceptance scenarios** (from REQUIREMENTS §9):
1. Rep creates a batch of 110, shares the link. Three students confirm. Confirmed count reads 3 / 110.
2. A student flags a misspelled name. Rep applies the fix. Name updates in both places, S/N unchanged, confirmation cleared.
3. Rep unlocks and downloads both files. Both show identical names and matric numbers in the same order. Totals and grades calculate once scores are typed into the .xlsx.
4. After export, roster edits do not change the exported batch. Re-download is identical.
5. Review link closed: the page shows the closed message and no names.
6. Rep adds an outstanding student at export prep. The student appears in the batch after the base students, in list order, and stays in the outstanding pool for future batches.

**Template parity check**
- Compare the generated .docx text to `ETR_204_Score_sheet.docx` after normalizing spaces. Header lines, column headings, and summary labels must match exactly.
- Count the rows: 110 students, in the order of `roster_seed.csv`.

**Security checks**
- Run the Supabase security advisor after each migration. Resolve all findings or record them with a reason.
- Confirm no service-role key appears in the client bundle (search the build output).
- Confirm `import "server-only"` in `lib/supabase/admin.ts`.

### 10.3 Deploy

**Environments**

| Environment | Supabase | Vercel | Data |
|---|---|---|---|
| Local | Supabase CLI (local stack) | `next dev` | Seed script |
| Preview | Separate project or branch | Preview deployments | Seed script; no real batches |
| Production | Production project | Production | Real roster |

**Steps**

1. Create the Supabase project. Choose the region closest to Nigeria that the platform offers. Enable RLS (default).
2. In Supabase Auth settings, turn off public sign-up. Set Site URL to the production domain. Add redirect URLs for `/auth/callback` and `/reset-password`. Set a password policy of at least 10 characters.
3. Apply migrations 0001 to 0003 with the Supabase CLI. Take a backup before each production migration.
4. Create the two users (rep and assistant) through the dashboard invite. Insert both into `course_reps` using `supabase/seed/reps.sql` with their real user IDs. Do not commit real IDs or emails to the repository.
5. Run `scripts/seed-roster.ts` against production with the service-role key. Confirm base count 110 and one outstanding student.
6. Link the repository to Vercel. Set the five variables in §5.6 for Preview and Production. Set `runtime = 'nodejs'` on the export route.
7. Add the production domain. Confirm HTTPS and the security headers with a header-check tool.
8. Smoke test on the production URL with both accounts, on a phone and a laptop: sign in, roster search, create a test batch, open the review link on a phone, confirm, flag, close, reopen, unlock, download both files, mark exported. Then delete the test batch (rep must confirm; this is the only manual data removal, and it is recorded in the audit log).

**Rollback**
- Application: Vercel instant rollback to the previous deployment.
- Database: migrations are forward-only. Fix with a new migration. Restore from backup only if data is damaged, and tell the rep first.

### 10.4 Monitor

**Logs**
- Structured JSON from Route Handlers: route, status, batch id, duration. Never names, matric numbers, comments, or raw IPs.
- Vercel function logs for the export route: format, row count, duration, error code.
- Supabase: database logs and Auth logs (failed sign-ins).

**Alerts (set up in M6)**
- Any `5xx` on the export route, or export failures above 2 in an hour.
- Rate-limit hits above 50 in an hour (possible spam).
- Flags created above 20 in an hour.
- Failed sign-ins above 10 in an hour on one account.

**Health view (SQL, for the rep)**
- Per open batch: confirmed count, total, open flags, days since the link was opened.
- Export history: batch, date, format.

**Backups and recovery**
- Confirm the backup retention window for the Supabase plan in use and record it in the runbook.
- Restore test once before go-live, on a separate project.

**Runbook**

| Situation | Action |
|---|---|
| Rep or assistant forgot password | Reset password from the login page. If the email does not arrive, check spam, then send an invite again from the dashboard |
| Student says link is closed | Check status. If pending and the rep agrees, reopen the link. Do not reopen after export without the rep's instruction |
| Wrong name exported | Make a flag or edit via the roster, resync, unlock, export again. Do not edit the exported file in place |
| Export button fails | Check the batch status is `ready` or `exported`. Check function logs for the error code |
| Spam flags | Close the link, dismiss flags, raise the rate limit only after review |
| Suspected leak of the link | Close the link. Create a new batch via resync, and send the new link only to the class |
| Student added in error | Archive from the roster. Batches already exported keep their history |

---

## 11. Non-Functional Targets

| Area | Target |
|---|---|
| Roster search | Under 100 ms for 300 rows on the client |
| Review page first paint | Under 2 s on a mid-range Android phone over 4G |
| Export generation | Under 3 s for 300 rows |
| Availability | Best effort. Supabase and Vercel free or standard tiers; no SLA promised |
| Browsers | Current Chrome, Edge, Safari, Firefox; Android and iOS |
| Data size | Under 1,000 students in the database, under 300 per batch |

---

## 12. Open Items to Confirm Before Coding

1. **A-01:** Confirm the assistant's rights in §2 (edit roster, raise and apply flags; no batch creation, unlock, export, or resync).
2. **A-02:** Confirm the link closes at unlock (not only at export).
3. **A-04:** Confirm the Gr column formula should be in the .xlsx.
4. **A-06:** Confirm whether scores are rounded before grading.
5. **Score caps:** Confirm the maximum scores for C/A (40) and exam (60) in the data validation rules.

Everything else is decided. Once these are confirmed, the builder starts with M1.
