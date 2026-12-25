-- v1.5 Platform Upgrade + Track A Medium Security Hardening:
-- Track A: ILIKE wildcard escaping, suspended resume table RLS, redundant projects policy cleanup
-- B1: project_milestones table, triggers, RLS
-- B2: notification_preferences table + notify_project_opened() RPC
-- B3: profiles.availability, weekly_hours, updated search_directory() + list_project_applicants()
-- B4: profiles.status_reason persisted on reject/suspend, cleared on resubmit/activate
-- B5: get_contributor_summary() RPC for verified shipped-builds portfolio & review stats

-- ============================================================================
-- Track A: Security cleanup
-- ============================================================================

-- Drop redundant policy superseded by projects_select (20261225170000)
drop policy if exists projects_select_visible on public.projects;

-- Prevent suspended users from mutating public.resumes metadata rows
drop policy if exists resumes_insert_own on public.resumes;
create policy resumes_insert_own on public.resumes
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  );

drop policy if exists resumes_update_own on public.resumes;
create policy resumes_update_own on public.resumes
  for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  );

drop policy if exists resumes_delete_own on public.resumes;
create policy resumes_delete_own on public.resumes
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  );

create or replace function private.escape_like(p_input text)
returns text
language sql
immutable
security definer
set search_path = ''
as $$
  select replace(replace(replace(p_input, '\', '\\'), '%', '\%'), '_', '\_');
$$;

revoke execute on function private.escape_like(text) from public, anon, authenticated;

-- ============================================================================
-- B3 & B4: Availability, weekly_hours, and status_reason on public.profiles
-- ============================================================================

create type public.availability_status as enum ('available', 'busy', 'unavailable');

alter table public.profiles
  add column if not exists availability public.availability_status not null default 'available',
  add column if not exists weekly_hours smallint check (weekly_hours between 0 and 60),
  add column if not exists status_reason text check (char_length(status_reason) <= 500);

alter table public.profiles drop constraint if exists profiles_hidden_fields_subset;
alter table public.profiles add constraint profiles_hidden_fields_subset check (
  hidden_fields <@ array[
    'bio', 'university', 'course', 'year', 'grad_year',
    'linkedin_url', 'github_url', 'achievements', 'skills',
    'availability', 'weekly_hours'
  ]::text[]
);

-- Grant client UPDATE on availability & weekly_hours only (status_reason stays server-managed).
grant update (availability, weekly_hours) on table public.profiles to authenticated;

-- Update admin_set_status to store status_reason on reject/suspend and clear on active.
create or replace function public.admin_set_status(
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
  trimmed_reason text := left(nullif(btrim(reason), ''), 500);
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

  update public.profiles
     set status = new_status,
         status_reason = case
           when new_status in ('rejected', 'suspended') then trimmed_reason
           else null
         end
   where id = target_user;

  audit_action := case
    when new_status = 'active' and current_status = 'suspended' then 'account_reactivated'
    when new_status = 'active' then 'account_approved'
    when new_status = 'rejected' then 'account_rejected'
    else 'account_suspended'
  end;

  audit_meta := jsonb_build_object('from', current_status, 'to', new_status);
  if trimmed_reason is not null then
    audit_meta := audit_meta || jsonb_build_object('reason', trimmed_reason);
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

-- Update submit_profile to clear stale status_reason on resubmission.
create or replace function public.submit_profile()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  me public.profiles%rowtype;
  github_handle text;
  consent_kind text;
begin
  if caller is null then
    raise exception 'NOT_ALLOWED';
  end if;

  select status into me.status from public.profiles where id = caller for update;
  if me.status is null or me.status not in ('onboarding', 'rejected') then
    raise exception 'NOT_ALLOWED';
  end if;

  select coalesce(identity_data ->> 'user_name', identity_data ->> 'preferred_username')
    into github_handle
    from auth.identities
    where user_id = caller and provider = 'github'
    limit 1;

  if github_handle is not null then
    update public.profiles set github_url = 'https://github.com/' || github_handle where id = caller;
    update public.profiles set github_verified = true where id = caller;
  end if;

  select * into me from public.profiles where id = caller;

  if coalesce(btrim(me.full_name), '') = ''
    or me.handle is null
    or coalesce(btrim(me.university), '') = ''
    or coalesce(btrim(me.course), '') = ''
    or me.year is null
    or me.grad_year is null
    or coalesce(btrim(me.bio), '') = ''
    or coalesce(btrim(me.linkedin_url), '') = ''
    or coalesce(btrim(me.github_url), '') = '' then
    raise exception 'INCOMPLETE';
  end if;

  if not exists (select 1 from public.resumes where user_id = caller) then
    raise exception 'INCOMPLETE';
  end if;

  if not exists (select 1 from public.profile_skills where user_id = caller) then
    raise exception 'INCOMPLETE';
  end if;

  foreach consent_kind in array array['terms_privacy', 'age_18', 'confidentiality'] loop
    if coalesce(
      (select granted from public.consents
        where user_id = caller and kind = consent_kind
        order by created_at desc, id desc limit 1),
      false
    ) is not true then
      raise exception 'INCOMPLETE';
    end if;
  end loop;

  update public.profiles
     set status = 'applied',
         status_reason = null
   where id = caller;

  insert into public.notifications (user_id, type, payload)
  select id, 'account_submitted', jsonb_build_object('user_id', caller, 'handle', me.handle)
  from public.profiles
  where global_role = 'admin' and status = 'active';
end;
$$;

-- Updated search_directory: escaped ILIKE wildcards + availability/weekly_hours (masked if hidden).
drop function if exists public.search_directory(text, text[], text, int, text, int, int);

create function public.search_directory(
  p_q text default null,
  p_skills text[] default null,
  p_university text default null,
  p_year int default null,
  p_handle text default null,
  p_limit int default 24,
  p_offset int default 0,
  p_availability public.availability_status default null
)
returns table (
  id uuid,
  handle text,
  full_name text,
  avatar_url text,
  global_role public.global_role,
  bio text,
  university text,
  course text,
  year smallint,
  grad_year smallint,
  linkedin_url text,
  github_url text,
  github_verified boolean,
  achievements text,
  skills text[],
  availability public.availability_status,
  weekly_hours smallint,
  created_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit int := least(greatest(coalesce(p_limit, 24), 1), 100);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_q_raw text := nullif(btrim(p_q), '');
  v_q text := case when v_q_raw is not null then private.escape_like(v_q_raw) end;
  v_uni_raw text := nullif(btrim(p_university), '');
  v_university text := case when v_uni_raw is not null then private.escape_like(v_uni_raw) end;
  v_handle text := nullif(lower(btrim(p_handle)), '');
  v_skills text[];
begin
  if not public.is_active() then
    return;
  end if;

  if p_skills is not null then
    select nullif(
      array(
        select btrim(req)
        from unnest(p_skills) as req
        where btrim(req) <> ''
      ),
      '{}'::text[]
    )
    into v_skills;
  end if;

  return query
  with eligible as (
    select p.*
    from public.profiles p
    where p.status = 'active'
      and p.directory_visible = true
      and coalesce((
        select c.granted
        from public.consents c
        where c.user_id = p.id
          and c.kind = 'directory'
        order by c.created_at desc, c.id desc
        limit 1
      ), false) = true
  ),
  masked as (
    select
      p.id,
      p.handle,
      p.full_name,
      p.avatar_url,
      p.global_role,
      case when 'bio' = any(p.hidden_fields) then null else p.bio end as bio,
      case when 'university' = any(p.hidden_fields) then null else p.university end as university,
      case when 'course' = any(p.hidden_fields) then null else p.course end as course,
      case when 'year' = any(p.hidden_fields) then null else p.year end as year,
      case when 'grad_year' = any(p.hidden_fields) then null else p.grad_year end as grad_year,
      case when 'linkedin_url' = any(p.hidden_fields) then null else p.linkedin_url end as linkedin_url,
      case when 'github_url' = any(p.hidden_fields) then null else p.github_url end as github_url,
      case when 'github_url' = any(p.hidden_fields) then false else p.github_verified end as github_verified,
      case when 'achievements' = any(p.hidden_fields) then null else p.achievements end as achievements,
      case
        when 'skills' = any(p.hidden_fields) then '{}'::text[]
        else coalesce((
          select array_agg(s.name order by s.name)
          from public.profile_skills ps
          join public.skills s on s.id = ps.skill_id
          where ps.user_id = p.id
        ), '{}'::text[])
      end as skills,
      case when 'availability' = any(p.hidden_fields) then null else p.availability end as availability,
      case when 'weekly_hours' = any(p.hidden_fields) then null else p.weekly_hours end as weekly_hours,
      p.created_at
    from eligible p
  ),
  filtered as (
    select m.*
    from masked m
    where (v_handle is null or m.handle = v_handle)
      and (v_university is null or m.university ilike '%' || v_university || '%' escape '\')
      and (p_year is null or m.year = p_year)
      and (p_availability is null or m.availability = p_availability)
      and (
        v_skills is null
        or not exists (
          select 1
          from unnest(v_skills) as req
          where not exists (
            select 1
            from unnest(m.skills) as s
            where lower(s) = lower(req)
          )
        )
      )
      and (
        v_q is null
        or coalesce(m.full_name, '') ilike '%' || v_q || '%' escape '\'
        or coalesce(m.handle, '') ilike '%' || v_q || '%' escape '\'
        or coalesce(m.bio, '') ilike '%' || v_q || '%' escape '\'
        or coalesce(m.university, '') ilike '%' || v_q || '%' escape '\'
        or exists (
          select 1
          from unnest(m.skills) as s
          where s ilike '%' || v_q || '%' escape '\'
        )
      )
  )
  select
    f.id,
    f.handle,
    f.full_name,
    f.avatar_url,
    f.global_role,
    f.bio,
    f.university,
    f.course,
    f.year,
    f.grad_year,
    f.linkedin_url,
    f.github_url,
    f.github_verified,
    f.achievements,
    f.skills,
    f.availability,
    f.weekly_hours,
    f.created_at,
    count(*) over() as total_count
  from filtered f
  order by f.full_name asc nulls last, f.handle asc
  limit v_limit
  offset v_offset;
end;
$$;

revoke execute on function public.search_directory(text, text[], text, int, text, int, int, public.availability_status) from public, anon;
grant execute on function public.search_directory(text, text[], text, int, text, int, int, public.availability_status) to authenticated;

-- Extend list_project_applicants with availability, weekly_hours, active project load, and skills.
drop function if exists public.list_project_applicants(uuid);

create function public.list_project_applicants(p_project uuid)
returns table (
  application_id uuid,
  user_id uuid,
  handle text,
  full_name text,
  avatar_url text,
  note text,
  status public.application_status,
  created_at timestamptz,
  has_resume boolean,
  availability public.availability_status,
  weekly_hours smallint,
  active_project_count bigint,
  skills text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (
    public.is_admin()
    or coalesce(private.project_role(p_project) in ('lead', 'exec_pm'), false)
  ) then
    return;
  end if;

  return query
  select
    a.id as application_id,
    a.user_id,
    pf.handle,
    pf.full_name,
    pf.avatar_url,
    a.note,
    a.status,
    a.created_at,
    (r.user_id is not null) as has_resume,
    pf.availability,
    pf.weekly_hours,
    coalesce((
      select count(*)
      from public.project_members pm
      join public.projects pr on pr.id = pm.project_id
      where pm.user_id = a.user_id
        and pr.status in ('open', 'in_progress')
    ), 0)::bigint as active_project_count,
    coalesce((
      select array_agg(s.name order by s.name)
      from public.profile_skills ps
      join public.skills s on s.id = ps.skill_id
      where ps.user_id = a.user_id
    ), '{}'::text[]) as skills
  from public.applications a
  join public.profiles pf on pf.id = a.user_id
  left join public.resumes r on r.user_id = a.user_id
  where a.project_id = p_project
  order by a.created_at asc;
end;
$$;

revoke execute on function public.list_project_applicants(uuid) from public, anon;
grant execute on function public.list_project_applicants(uuid) to authenticated;

-- ============================================================================
-- B1: Project Milestones & Deliverable Check-ins
-- ============================================================================

create type public.milestone_status as enum ('todo', 'in_progress', 'in_review', 'done');

create table public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 140),
  description text not null default '' check (char_length(description) <= 1000),
  status public.milestone_status not null default 'todo',
  due_date date,
  assignee_id uuid references public.profiles (id) on delete set null,
  deliverable_url text check (deliverable_url is null or deliverable_url ~ '^https://'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index project_milestones_project_idx
  on public.project_milestones (project_id, due_date asc nulls last, created_at asc);

create function private.validate_milestone_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_is_manager boolean;
begin
  new.updated_at := now();

  if new.assignee_id is not null then
    if not exists (
      select 1 from public.project_members pm
      where pm.project_id = new.project_id
        and pm.user_id = new.assignee_id
    ) then
      raise exception 'ASSIGNEE_NOT_MEMBER';
    end if;
  end if;

  if tg_op = 'UPDATE' and (select auth.uid()) is not null then
    v_is_manager := public.is_admin()
      or coalesce(private.project_role(new.project_id) in ('lead', 'exec_pm'), false);

    if not v_is_manager then
      if new.project_id is distinct from old.project_id
        or new.title is distinct from old.title
        or new.description is distinct from old.description
        or new.due_date is distinct from old.due_date
        or new.assignee_id is distinct from old.assignee_id
        or new.created_by is distinct from old.created_by
        or old.status = 'done'
        or new.status not in ('in_progress', 'in_review') then
        raise exception 'NOT_ALLOWED';
      end if;
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function private.validate_milestone_write() from public, anon, authenticated;

create trigger trg_validate_milestone_write
  before insert or update on public.project_milestones
  for each row execute function private.validate_milestone_write();

alter table public.project_milestones enable row level security;

create policy milestones_select_team_or_admin on public.project_milestones
  for select to authenticated
  using (
    public.is_admin()
    or private.project_role(project_id) is not null
  );

create policy milestones_insert_managers on public.project_milestones
  for insert to authenticated
  with check (
    public.is_admin()
    or private.project_role(project_id) in ('lead', 'exec_pm')
  );

create policy milestones_update_team on public.project_milestones
  for update to authenticated
  using (
    public.is_admin()
    or private.project_role(project_id) in ('lead', 'exec_pm')
    or (
      private.project_role(project_id) = 'member'
      and assignee_id = (select auth.uid())
    )
  )
  with check (
    public.is_admin()
    or private.project_role(project_id) in ('lead', 'exec_pm')
    or (
      private.project_role(project_id) = 'member'
      and assignee_id = (select auth.uid())
    )
  );

create policy milestones_delete_managers on public.project_milestones
  for delete to authenticated
  using (
    public.is_admin()
    or private.project_role(project_id) in ('lead', 'exec_pm')
  );

revoke all on table public.project_milestones from public, anon, authenticated;
grant select, insert, update, delete on table public.project_milestones to authenticated;
grant all on table public.project_milestones to service_role;

-- ============================================================================
-- B2: Notification Preferences & Skill-Matched project_opened Fan-Out
-- ============================================================================

create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  email_project_opened boolean not null default true,
  email_application_updates boolean not null default true,
  in_app_project_opened boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

create policy notif_prefs_select_own_or_admin on public.notification_preferences
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy notif_prefs_insert_own on public.notification_preferences
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  );

create policy notif_prefs_update_own on public.notification_preferences
  for update to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  );

revoke all on table public.notification_preferences from public, anon, authenticated;
grant select, insert, update on table public.notification_preferences to authenticated;
grant all on table public.notification_preferences to service_role;

create function public.notify_project_opened(p_project uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects%rowtype;
  v_lower_stack text[];
  v_inserted integer := 0;
begin
  if not (
    public.is_admin()
    or coalesce(private.project_role(p_project) in ('lead', 'exec_pm'), false)
  ) then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into v_project from public.projects where id = p_project;
  if not found or v_project.status <> 'open' then
    raise exception 'PROJECT_NOT_OPEN';
  end if;

  select array_agg(lower(btrim(t)))
    into v_lower_stack
    from unnest(coalesce(v_project.tech_stack, '{}'::text[])) as t
   where btrim(t) <> '';

  with targets as (
    select p.id as user_id
    from public.profiles p
    left join public.notification_preferences np on np.user_id = p.id
    where p.status = 'active'
      and coalesce(np.in_app_project_opened, true) = true
      and not exists (
        select 1 from public.project_members pm
        where pm.project_id = p_project and pm.user_id = p.id
      )
      and not exists (
        select 1 from public.notifications n
        where n.user_id = p.id
          and n.type = 'project_opened'
          and n.payload ->> 'project_id' = p_project::text
      )
      and (
        v_lower_stack is null
        or exists (
          select 1
          from public.profile_skills ps
          join public.skills s on s.id = ps.skill_id
          where ps.user_id = p.id
            and lower(s.name) = any(v_lower_stack)
        )
      )
  ),
  inserted as (
    insert into public.notifications (user_id, type, payload)
    select
      t.user_id,
      'project_opened',
      jsonb_build_object(
        'project_id', p_project,
        'slug', v_project.slug,
        'title', v_project.title
      )
    from targets t
    returning id
  )
  select count(*) into v_inserted from inserted;

  insert into public.audit_log (actor_id, action, target_type, target_id, meta)
  values (
    (select auth.uid()),
    'project.notified_open',
    'projects',
    p_project,
    jsonb_build_object('notified_count', v_inserted)
  );

  return v_inserted;
end;
$$;

revoke execute on function public.notify_project_opened(uuid) from public, anon;
grant execute on function public.notify_project_opened(uuid) to authenticated;

-- ============================================================================
-- B5: Verified Shipped-Builds Portfolio & Review Summary RPC
-- ============================================================================

create function public.get_contributor_summary(p_handle text)
returns table (
  completed_projects bigint,
  active_projects bigint,
  review_count bigint,
  avg_rating numeric,
  shipped_projects jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_handle text := nullif(lower(btrim(p_handle)), '');
  v_target uuid;
begin
  if not public.is_active() or v_handle is null then
    return;
  end if;

  select p.id
    into v_target
    from public.profiles p
   where p.handle = v_handle
     and (
       p.id = (select auth.uid())
       or public.is_admin()
       or (
         p.status = 'active'
         and p.directory_visible = true
         and coalesce((
           select c.granted
           from public.consents c
           where c.user_id = p.id
             and c.kind = 'directory'
           order by c.created_at desc, c.id desc
           limit 1
         ), false) = true
       )
     )
   limit 1;

  if v_target is null then
    return;
  end if;

  return query
  select
    coalesce((
      select count(*)
      from public.project_members pm
      join public.projects pr on pr.id = pm.project_id
      where pm.user_id = v_target and pr.status = 'completed'
    ), 0)::bigint as completed_projects,
    coalesce((
      select count(*)
      from public.project_members pm
      join public.projects pr on pr.id = pm.project_id
      where pm.user_id = v_target and pr.status in ('open', 'in_progress')
    ), 0)::bigint as active_projects,
    coalesce((
      select count(*)
      from public.reviews r
      where r.reviewee_id = v_target
    ), 0)::bigint as review_count,
    (
      select round(avg(r.rating)::numeric, 1)
      from public.reviews r
      where r.reviewee_id = v_target
    ) as avg_rating,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'title', pr.title,
          'slug', pr.slug,
          'role', pm.role
        )
        order by pr.updated_at desc
      )
      from public.project_members pm
      join public.projects pr on pr.id = pm.project_id
      where pm.user_id = v_target and pr.status = 'completed'
    ), '[]'::jsonb) as shipped_projects;
end;
$$;

revoke execute on function public.get_contributor_summary(text) from public, anon;
grant execute on function public.get_contributor_summary(text) to authenticated;
