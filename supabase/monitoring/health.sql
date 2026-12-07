-- M6 operations: open-batch health. Returns aggregate counts only, no student PII.
select
  b.id as batch_id,
  b.course_code,
  b.course_title,
  b.status,
  b.link_open,
  b.created_at,
  floor(extract(epoch from (now() - b.created_at)) / 86400)::integer as days_since_created,
  (
    select count(*)
    from public.export_batch_students e
    where e.batch_id = b.id
  ) as total_students,
  (
    select count(*)
    from public.export_batch_students e
    where e.batch_id = b.id and e.confirmed_at is not null
  ) as confirmed_students,
  (
    select count(*)
    from public.batch_flags f
    where f.batch_id = b.id and f.status = 'open'
  ) as open_flags
from public.export_batches b
where b.status = 'pending_review'
order by b.created_at desc;

-- Export history with the format recorded after each successful download.
select
  b.id as batch_id,
  b.course_code,
  b.course_title,
  e.created_at as downloaded_at,
  e.format,
  e.downloaded_by,
  b.source_batch_id
from public.export_events e
join public.export_batches b on b.id = e.batch_id
order by e.created_at desc;