-- Allow contributors who have submitted onboarding (applied/rejected) to browse
-- non-draft project summaries on the dashboard without waiting for admin approval.
-- Applying to projects, reading confidential briefs, directory search, reviews,
-- and admin/staff actions remain strictly gated on public.is_active() (verified).

create or replace function public.can_browse_portal()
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
      and p.status in ('applied', 'active', 'rejected')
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

revoke execute on function public.can_browse_portal() from public, anon;
grant execute on function public.can_browse_portal() to authenticated;

drop policy if exists projects_select on public.projects;
create policy projects_select on public.projects
  for select to authenticated
  using (
    (public.can_browse_portal() and status <> 'draft')
    or public.is_admin()
    or private.project_role(id) is not null
  );

create or replace function public.list_project_team(p_project_ids uuid[] default null)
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
  if not public.can_browse_portal() then
    return;
  end if;

  return query
  select
    pm.project_id,
    pm.user_id,
    pm.role,
    pr.handle,
    pr.full_name,
    pr.avatar_url
  from public.project_members pm
  join public.projects p on p.id = pm.project_id
  join public.profiles pr on pr.id = pm.user_id
  where (p_project_ids is null or pm.project_id = any(p_project_ids))
    and (
      p.status <> 'draft'
      or public.is_admin()
      or private.project_role(p.id) is not null
    )
  order by pm.project_id, pm.role, pm.joined_at;
end;
$$;

revoke execute on function public.list_project_team(uuid[]) from public, anon;
grant execute on function public.list_project_team(uuid[]) to authenticated;
