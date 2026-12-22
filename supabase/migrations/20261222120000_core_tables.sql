-- T1.1 Core tables: enums, profiles, consents, notifications, audit_log,
-- helper functions, grants and RLS (docs/spec/schema.md, docs/spec/access.md 1-2).

-- Enums
create type public.account_status as enum ('onboarding', 'applied', 'active', 'rejected', 'suspended');
create type public.global_role as enum ('student', 'lead', 'exec_pm', 'admin');
create type public.project_role as enum ('lead', 'exec_pm', 'member');
create type public.project_status as enum ('draft', 'open', 'in_progress', 'paused', 'completed');
create type public.application_status as enum ('pending', 'accepted', 'rejected', 'withdrawn');

-- Tables
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text unique check (handle ~ '^[a-z0-9_]{3,30}$'),
  full_name text,
  avatar_url text,
  bio text check (char_length(bio) <= 500),
  university text,
  course text,
  year smallint check (year between 1 and 6),
  grad_year smallint check (grad_year between 2000 and 2040),
  linkedin_url text check (linkedin_url ~ '^https://([A-Za-z0-9-]+\.)*linkedin\.com/'),
  github_url text check (github_url ~ '^https://([A-Za-z0-9-]+\.)*github\.com/'),
  github_verified boolean not null default false,
  achievements text check (char_length(achievements) <= 1000),
  hidden_fields text[] not null default '{}',
  directory_visible boolean not null default false,
  global_role public.global_role not null default 'student',
  status public.account_status not null default 'onboarding',
  created_at timestamptz not null default now(),
  constraint profiles_hidden_fields_subset check (
    hidden_fields <@ array[
      'bio', 'university', 'course', 'year', 'grad_year',
      'linkedin_url', 'github_url', 'achievements', 'skills'
    ]::text[]
  )
);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('terms_privacy', 'age_18', 'directory', 'confidentiality')),
  version text not null,
  granted boolean not null,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}',
  read_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text,
  target_id uuid,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- Triggers
-- Creating the profile row when an auth user is created. Copies name and avatar;
-- a GitHub identity also fills github_url and marks it verified.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  provider text := new.raw_app_meta_data ->> 'provider';
  github_handle text := coalesce(
    new.raw_user_meta_data ->> 'user_name',
    new.raw_user_meta_data ->> 'preferred_username'
  );
begin
  insert into public.profiles (id, full_name, avatar_url, github_url, github_verified)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'),
    case
      when provider = 'github' and github_handle is not null
        then 'https://github.com/' || github_handle
    end,
    provider = 'github' and github_handle is not null
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Profile edits: changing github_url un-verifies it; the handle is locked after submission.
create function public.handle_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.github_url is distinct from old.github_url then
    new.github_verified := false;
  end if;

  if new.handle is distinct from old.handle
    and old.status in ('applied', 'active', 'suspended') then
    raise exception 'HANDLE_LOCKED';
  end if;

  return new;
end;
$$;

create trigger on_profile_update
  before update on public.profiles
  for each row execute function public.handle_profile_update();

-- Helpers (docs/spec/access.md 1)
create function public.is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
  )
  and (
    not exists (
      select 1
      from auth.mfa_factors f
      where f.user_id = (select auth.uid())
        and f.status = 'verified'
    )
    or coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
  );
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_active()
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.global_role = 'admin'
  );
$$;

-- RLS
alter table public.profiles enable row level security;
alter table public.consents enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_log enable row level security;

create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) and status <> 'suspended')
  with check (id = (select auth.uid()) and status <> 'suspended');

create policy consents_select_own_or_admin on public.consents
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy consents_insert_own on public.consents
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update_own_read_at on public.notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy audit_log_select_admin on public.audit_log
  for select to authenticated
  using (public.is_admin());

-- Grants (docs/spec/access.md 2). The anon role gets nothing anywhere.
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (
  handle, full_name, bio, university, course, year, grad_year,
  linkedin_url, github_url, achievements, hidden_fields, directory_visible
) on table public.profiles to authenticated;
grant all on table public.profiles to service_role;

revoke all on table public.consents from anon, authenticated;
grant select, insert on table public.consents to authenticated;
grant all on table public.consents to service_role;

revoke all on table public.notifications from anon, authenticated;
grant select on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;
grant all on table public.notifications to service_role;

revoke all on table public.audit_log from anon, authenticated;
grant select on table public.audit_log to authenticated;
grant all on table public.audit_log to service_role;

-- Function grants
revoke execute on function public.is_active() from public, anon;
grant execute on function public.is_active() to authenticated;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_profile_update() from public, anon, authenticated;
