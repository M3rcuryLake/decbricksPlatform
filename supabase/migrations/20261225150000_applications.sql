-- Tasks 4.1 & 4.2: Applications table, staff resume access, atomic decide_application RPC,
-- list_project_applicants RPC, grants and RLS.

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  note text not null default '' check (char_length(note) <= 1000),
  status public.application_status not null default 'pending',
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index one_live_application
  on public.applications (project_id, user_id)
  where status in ('pending', 'accepted');

create index applications_project_status_idx
  on public.applications (project_id, status);

-- RLS & Grants
alter table public.applications enable row level security;

create policy applications_select_own_or_staff on public.applications
  for select to authenticated
  using (
    public.is_active()
    and (
      user_id = (select auth.uid())
      or public.is_admin()
      or private.project_role(project_id) in ('lead', 'exec_pm')
    )
  );

create policy applications_insert_own_open on public.applications
  for insert to authenticated
  with check (
    public.is_active()
    and user_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1
      from public.projects p
      where p.id = project_id
        and p.status = 'open'
    )
  );

create policy applications_update_withdraw_own on public.applications
  for update to authenticated
  using (
    public.is_active()
    and user_id = (select auth.uid())
    and status = 'pending'
  )
  with check (
    user_id = (select auth.uid())
    and status = 'withdrawn'
  );

revoke all on table public.applications from public, anon, authenticated;
grant select on table public.applications to authenticated;
grant insert (project_id, user_id, note) on table public.applications to authenticated;
grant update (status) on table public.applications to authenticated;
grant all on table public.applications to service_role;

-- Extend resume access to project staff (lead/exec_pm) for their project's members and pending applicants.
create or replace function public.can_view_resume(owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    owner = (select auth.uid())
    or public.is_admin()
    or (
      public.is_active()
      and exists (
        select 1
        from public.project_members pm_staff
        where pm_staff.user_id = (select auth.uid())
          and pm_staff.role in ('lead', 'exec_pm')
          and (
            exists (
              select 1
              from public.project_members pm_owner
              where pm_owner.project_id = pm_staff.project_id
                and pm_owner.user_id = owner
            )
            or exists (
              select 1
              from public.applications a
              where a.project_id = pm_staff.project_id
                and a.user_id = owner
                and a.status = 'pending'
            )
          )
      )
    );
$$;

-- Atomic accept/reject RPC.
create function public.decide_application(p_application uuid, p_accept boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app public.applications%rowtype;
  v_applicant_status public.account_status;
  v_notif_id uuid;
begin
  if p_accept is null then
    raise exception 'INVALID_ARGUMENT';
  end if;

  select *
    into v_app
    from public.applications a
   where a.id = p_application
     for update;

  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if not (
    public.is_admin()
    or coalesce(private.project_role(v_app.project_id) in ('lead', 'exec_pm'), false)
  ) then
    raise exception 'NOT_ALLOWED';
  end if;

  if v_app.status <> 'pending' then
    raise exception 'BAD_TRANSITION';
  end if;

  select p.status
    into v_applicant_status
    from public.profiles p
   where p.id = v_app.user_id;

  if v_applicant_status is distinct from 'active'::public.account_status then
    raise exception 'APPLICANT_NOT_ACTIVE';
  end if;

  if p_accept then
    insert into public.project_members (project_id, user_id, role)
    values (v_app.project_id, v_app.user_id, 'member');
  end if;

  update public.applications
     set status = case when p_accept then 'accepted'::public.application_status else 'rejected'::public.application_status end,
         decided_by = (select auth.uid()),
         decided_at = now()
   where id = p_application;

  insert into public.notifications (user_id, type, payload)
  values (
    v_app.user_id,
    'application_decided',
    jsonb_build_object(
      'project_id', v_app.project_id,
      'application_id', v_app.id,
      'accepted', p_accept
    )
  )
  returning id into v_notif_id;

  insert into public.audit_log (actor_id, action, target_type, target_id, meta)
  values (
    (select auth.uid()),
    case when p_accept then 'application.accepted' else 'application.rejected' end,
    'applications',
    v_app.id,
    jsonb_build_object(
      'project_id', v_app.project_id,
      'applicant_id', v_app.user_id
    )
  );

  return v_notif_id;
end;
$$;

revoke execute on function public.decide_application(uuid, boolean) from public, anon;
grant execute on function public.decide_application(uuid, boolean) to authenticated;

-- List applicants for project staff / admin.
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
  has_resume boolean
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
    (r.user_id is not null) as has_resume
  from public.applications a
  join public.profiles pf on pf.id = a.user_id
  left join public.resumes r on r.user_id = a.user_id
  where a.project_id = p_project
  order by a.created_at asc;
end;
$$;

revoke execute on function public.list_project_applicants(uuid) from public, anon;
grant execute on function public.list_project_applicants(uuid) to authenticated;
