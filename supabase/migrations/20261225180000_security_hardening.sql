-- Security hardening migration:
-- 1. Service-role-only rate_limit_hit_detail returning (allowed, retry_after) for 429 Retry-After headers.
-- 2. Tighten resumes storage.objects write policies to exact '<uid>/resume.pdf' path.

create or replace function private.rate_limit_hit_detail(
  p_key text,
  p_max integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  retry_after integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_count integer;
  v_reset_at timestamptz;
begin
  if p_key is null or btrim(p_key) = '' or p_max < 1 or p_window_seconds < 1 then
    raise exception 'INVALID_RATE_LIMIT_ARGS';
  end if;

  insert into public.rate_limits (key, count, reset_at)
  values (p_key, 1, v_now + make_interval(secs => p_window_seconds))
  on conflict (key) do update
    set count = case
          when public.rate_limits.reset_at <= v_now then 1
          else public.rate_limits.count + 1
        end,
        reset_at = case
          when public.rate_limits.reset_at <= v_now then v_now + make_interval(secs => p_window_seconds)
          else public.rate_limits.reset_at
        end
  returning count, reset_at into v_count, v_reset_at;

  return query
  select
    (v_count <= p_max) as allowed,
    greatest(1, ceil(extract(epoch from (v_reset_at - v_now)))::integer) as retry_after;
end;
$$;

revoke execute on function private.rate_limit_hit_detail(text, integer, integer) from public, anon, authenticated;
grant execute on function private.rate_limit_hit_detail(text, integer, integer) to service_role;

create or replace function public.rate_limit_hit_detail(
  p_key text,
  p_max integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  retry_after integer
)
language sql
security definer
set search_path = ''
as $$
  select r.allowed, r.retry_after
  from private.rate_limit_hit_detail(p_key, p_max, p_window_seconds) as r;
$$;

revoke execute on function public.rate_limit_hit_detail(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_limit_hit_detail(text, integer, integer) to service_role;

-- Restrict resume storage writes to the exact canonical '<uid>/resume.pdf' object key.
drop policy if exists resumes_objects_insert on storage.objects;
create policy resumes_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'resumes'
    and name = (select auth.uid()::text) || '/resume.pdf'
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  );

drop policy if exists resumes_objects_update on storage.objects;
create policy resumes_objects_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'resumes'
    and name = (select auth.uid()::text) || '/resume.pdf'
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  )
  with check (
    bucket_id = 'resumes'
    and name = (select auth.uid()::text) || '/resume.pdf'
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  );

drop policy if exists resumes_objects_delete on storage.objects;
create policy resumes_objects_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'resumes'
    and name = (select auth.uid()::text) || '/resume.pdf'
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  );
