-- Task 1.11: M1 schema reconciliation
-- - Rename global_role 'student' -> 'contributor'
-- - Add is_finance_admin column on profiles (excluded from client UPDATE grant)
-- - Enable pg_trgm + trigram GIN index on profiles.full_name
-- - Raise resumes bucket limit from 1.5 MB to 5 MB (5242880 bytes)
-- - Add private schema + public.rate_limits (service_role only) + private.rate_limit_hit()
-- - Extend admin_set_status() with optional reason stored in audit_log.meta

alter type public.global_role rename value 'student' to 'contributor';

alter table public.profiles
  add column if not exists is_finance_admin boolean not null default false;

create extension if not exists pg_trgm with schema extensions;

create index if not exists profiles_full_name_trgm_idx
  on public.profiles using gin (full_name extensions.gin_trgm_ops);

update storage.buckets
   set file_size_limit = 5242880
 where id = 'resumes';

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table public.rate_limits (
  key text primary key,
  count integer not null default 0,
  reset_at timestamptz not null
);

alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from public, anon, authenticated;
grant all on table public.rate_limits to service_role;

create or replace function private.rate_limit_hit(
  p_key text,
  p_max integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_count integer;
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
  returning count into v_count;

  return v_count <= p_max;
end;
$$;

revoke execute on function private.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function private.rate_limit_hit(text, integer, integer) to service_role;

-- Replace 2-arg admin_set_status with 3-arg version (default reason = null)
drop function if exists public.admin_set_status(uuid, public.account_status);

create function public.admin_set_status(
  target_user uuid,
  new_status public.account_status,
  reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  current_status public.account_status;
  notification_id uuid;
  audit_action text;
  trimmed_reason text := nullif(btrim(reason), '');
  audit_meta jsonb;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if target_user = caller then
    raise exception 'NOT_ALLOWED';
  end if;

  select status into current_status from public.profiles where id = target_user for update;
  if current_status is null then
    raise exception 'BAD_TRANSITION';
  end if;

  if not (
    (current_status = 'applied' and new_status in ('active', 'rejected'))
    or (current_status = 'active' and new_status = 'suspended')
    or (current_status = 'suspended' and new_status = 'active')
  ) then
    raise exception 'BAD_TRANSITION';
  end if;

  update public.profiles set status = new_status where id = target_user;

  audit_action := case
    when new_status = 'active' and current_status = 'suspended' then 'account_reactivated'
    when new_status = 'active' then 'account_approved'
    when new_status = 'rejected' then 'account_rejected'
    else 'account_suspended'
  end;

  audit_meta := jsonb_build_object('from', current_status, 'to', new_status);
  if trimmed_reason is not null then
    audit_meta := audit_meta || jsonb_build_object('reason', left(trimmed_reason, 500));
  end if;

  insert into public.audit_log (actor_id, action, target_type, target_id, meta)
  values (caller, audit_action, 'profiles', target_user, audit_meta);

  if new_status in ('active', 'rejected') and current_status = 'applied' then
    insert into public.notifications (user_id, type, payload)
    values (
      target_user,
      case when new_status = 'active' then 'account_approved' else 'account_rejected' end,
      jsonb_build_object('status', new_status)
    )
    returning id into notification_id;
  end if;

  return notification_id;
end;
$$;

revoke execute on function public.admin_set_status(uuid, public.account_status, text) from public, anon;
grant execute on function public.admin_set_status(uuid, public.account_status, text) to authenticated;
