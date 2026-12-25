-- Task 3.1: Projects schema, confidential brief vault, slot triggers, RPCs, and RLS.

-- Tables
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 140),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$'),
  status public.project_status not null default 'draft',
  summary text not null default '' check (char_length(summary) <= 2000),
  tech_stack text[] not null default '{}',
  member_slots integer not null default 3 check (member_slots between 1 and 10),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.project_briefs (
  project_id uuid primary key references public.projects (id) on delete cascade,
  brief text not null default '',
  updated_at timestamptz not null default now()
);

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.project_role not null,
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create unique index one_lead_one_epm
  on public.project_members (project_id, role)
  where role in ('lead', 'exec_pm');

create index project_members_user_id_idx
  on public.project_members (user_id);

-- Helper: caller's project role (only when caller is active).
-- Grant usage on private so authenticated RLS policies can evaluate private.project_role();
-- internal private functions (rate_limit_hit, triggers) keep execute revoked from authenticated.
grant usage on schema private to authenticated;

create function private.project_role(p uuid)
returns public.project_role
language sql
stable
security definer
set search_path = ''
as $$
  select pm.role
  from public.project_members pm
  where pm.project_id = p
    and pm.user_id = (select auth.uid())
    and public.is_active();
$$;

revoke execute on function private.project_role(uuid) from public, anon;
grant execute on function private.project_role(uuid) to authenticated, service_role;

-- Triggers
create function private.enforce_member_slots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slots integer;
  v_member_count integer;
begin
  if new.role = 'member' then
    select p.member_slots
      into v_slots
      from public.projects p
     where p.id = new.project_id
       for update;

    select count(*)
      into v_member_count
      from public.project_members pm
     where pm.project_id = new.project_id
       and pm.role = 'member'
       and not (tg_op = 'UPDATE' and pm.project_id = old.project_id and pm.user_id = old.user_id);

    if v_member_count >= v_slots then
      raise exception 'project_full';
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function private.enforce_member_slots() from public, anon, authenticated;

create trigger trg_enforce_member_slots
  before insert or update on public.project_members
  for each row execute function private.enforce_member_slots();

create function private.enforce_slots_not_below_members()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_member_count integer;
begin
  new.updated_at := now();

  if new.member_slots is distinct from old.member_slots then
    select count(*)
      into v_member_count
      from public.project_members pm
     where pm.project_id = new.id
       and pm.role = 'member';

    if new.member_slots < v_member_count then
      raise exception 'slots_below_members';
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function private.enforce_slots_not_below_members() from public, anon, authenticated;

create trigger trg_enforce_slots_not_below_members
  before update on public.projects
  for each row execute function private.enforce_slots_not_below_members();

-- Brief vault isolation: RLS enabled, ZERO policies, zero client grants.
alter table public.project_briefs enable row level security;
revoke all on table public.project_briefs from public, anon, authenticated;
grant all on table public.project_briefs to service_role;

-- RLS & Grants: public.projects
alter table public.projects enable row level security;

create policy projects_select_visible on public.projects
  for select to authenticated
  using (
    public.is_active()
    and (
      status <> 'draft'
      or public.is_admin()
      or private.project_role(id) is not null
    )
  );

create policy projects_update_managers on public.projects
  for update to authenticated
  using (
    public.is_admin()
    or private.project_role(id) in ('lead', 'exec_pm')
  )
  with check (
    public.is_admin()
    or private.project_role(id) in ('lead', 'exec_pm')
  );

revoke all on table public.projects from public, anon, authenticated;
grant select on table public.projects to authenticated;
grant update (title, status, summary, tech_stack, member_slots) on table public.projects to authenticated;
grant all on table public.projects to service_role;

-- RLS & Grants: public.project_members
alter table public.project_members enable row level security;

create policy project_members_select_active on public.project_members
  for select to authenticated
  using (public.is_active());

create policy project_members_insert_managers on public.project_members
  for insert to authenticated
  with check (
    public.is_admin()
    or private.project_role(project_id) = 'exec_pm'
  );

create policy project_members_update_managers on public.project_members
  for update to authenticated
  using (
    public.is_admin()
    or private.project_role(project_id) = 'exec_pm'
  )
  with check (
    public.is_admin()
    or private.project_role(project_id) = 'exec_pm'
  );

create policy project_members_delete_managers on public.project_members
  for delete to authenticated
  using (
    public.is_admin()
    or private.project_role(project_id) = 'exec_pm'
  );

revoke all on table public.project_members from public, anon, authenticated;
grant select, insert, update, delete on table public.project_members to authenticated;
grant all on table public.project_members to service_role;

-- RPCs
create function public.create_project(
  p_title text,
  p_slug text,
  p_summary text default '',
  p_tech_stack text[] default '{}',
  p_member_slots integer default 3,
  p_brief text default '',
  p_epm_id uuid default null,
  p_lead_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller uuid := (select auth.uid());
  v_caller_role public.global_role;
  v_epm_id uuid;
  v_project_id uuid;
begin
  select p.global_role
    into v_caller_role
    from public.profiles p
   where p.id = v_caller;

  if not public.is_active() or v_caller_role is null or v_caller_role not in ('admin', 'exec_pm') then
    raise exception 'NOT_ALLOWED';
  end if;

  v_epm_id := coalesce(
    p_epm_id,
    case when v_caller_role = 'exec_pm' then v_caller else null end
  );

  insert into public.projects (
    title, slug, summary, tech_stack, member_slots, created_by
  )
  values (
    p_title,
    p_slug,
    coalesce(p_summary, ''),
    coalesce(p_tech_stack, '{}'::text[]),
    coalesce(p_member_slots, 3),
    v_caller
  )
  returning id into v_project_id;

  insert into public.project_briefs (project_id, brief)
  values (v_project_id, coalesce(p_brief, ''));

  if v_epm_id is not null then
    insert into public.project_members (project_id, user_id, role)
    values (v_project_id, v_epm_id, 'exec_pm');
  end if;

  if p_lead_id is not null then
    insert into public.project_members (project_id, user_id, role)
    values (v_project_id, p_lead_id, 'lead');
  end if;

  insert into public.audit_log (actor_id, action, target_type, target_id, meta)
  values (
    v_caller,
    'project.created',
    'projects',
    v_project_id,
    jsonb_build_object(
      'slug', p_slug,
      'epm_id', v_epm_id,
      'lead_id', p_lead_id
    )
  );

  return v_project_id;
end;
$$;

revoke execute on function public.create_project(text, text, text, text[], integer, text, uuid, uuid) from public, anon;
grant execute on function public.create_project(text, text, text, text[], integer, text, uuid, uuid) to authenticated;

create function public.get_project_brief(p_project uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_brief text;
begin
  if not (public.is_admin() or private.project_role(p_project) is not null) then
    raise exception 'NOT_ALLOWED';
  end if;

  select pb.brief
    into v_brief
    from public.project_briefs pb
   where pb.project_id = p_project;

  insert into public.audit_log (actor_id, action, target_type, target_id)
  values ((select auth.uid()), 'brief.read', 'projects', p_project);

  return v_brief;
end;
$$;

revoke execute on function public.get_project_brief(uuid) from public, anon;
grant execute on function public.get_project_brief(uuid) to authenticated;

create function public.save_project_brief(p_project uuid, p_brief text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (
    public.is_admin()
    or coalesce(private.project_role(p_project) in ('lead', 'exec_pm'), false)
  ) then
    raise exception 'NOT_ALLOWED';
  end if;

  insert into public.project_briefs (project_id, brief, updated_at)
  values (p_project, coalesce(p_brief, ''), now())
  on conflict (project_id) do update
    set brief = excluded.brief,
        updated_at = now();

  insert into public.audit_log (actor_id, action, target_type, target_id)
  values ((select auth.uid()), 'brief.updated', 'projects', p_project);
end;
$$;

revoke execute on function public.save_project_brief(uuid, text) from public, anon;
grant execute on function public.save_project_brief(uuid, text) to authenticated;

create function public.list_project_team(p_project_ids uuid[] default null)
returns table (
  project_id uuid,
  user_id uuid,
  role public.project_role,
  handle text,
  full_name text,
  avatar_url text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_active() then
    return;
  end if;

  return query
  select
    pm.project_id,
    pm.user_id,
    pm.role,
    pf.handle,
    pf.full_name,
    pf.avatar_url
  from public.project_members pm
  join public.projects pr on pr.id = pm.project_id
  join public.profiles pf on pf.id = pm.user_id
  where (p_project_ids is null or pm.project_id = any(p_project_ids))
    and (
      pr.status <> 'draft'
      or public.is_admin()
      or private.project_role(pr.id) is not null
    )
  order by pm.project_id, pm.role, pf.full_name asc nulls last, pf.handle asc;
end;
$$;

revoke execute on function public.list_project_team(uuid[]) from public, anon;
grant execute on function public.list_project_team(uuid[]) to authenticated;
