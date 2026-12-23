-- T1.5 Skills and resumes: tables, private storage bucket, storage policies,
-- add_skill, can_view_resume, grants and RLS (docs/spec/schema.md, access.md 2-4).

create table public.skills (
  id integer generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 40)
);

create unique index skills_name_lower_key on public.skills (lower(name));

create table public.profile_skills (
  user_id uuid not null references public.profiles (id) on delete cascade,
  skill_id integer not null references public.skills (id) on delete cascade,
  primary key (user_id, skill_id)
);

create table public.resumes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  storage_path text not null check (storage_path = user_id::text || '/resume.pdf'),
  uploaded_at timestamptz not null default now()
);

-- Private bucket: PDF only, 1.5 MB max (DECISIONS D8).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resumes', 'resumes', false, 1572864, array['application/pdf'])
on conflict (id) do nothing;

-- Functions (docs/spec/access.md 1, 3)
create function public.can_view_resume(owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  -- T1.5 version: admins only. T4.1 extends this to project staff.
  select public.is_admin();
$$;

create function public.add_skill(skill_name text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  caller_status public.account_status;
  trimmed text := btrim(skill_name);
  skill_id integer;
begin
  if caller is null then
    raise exception 'NOT_ALLOWED';
  end if;

  select status into caller_status from public.profiles where id = caller;
  if caller_status is null or caller_status not in ('onboarding', 'active', 'rejected') then
    raise exception 'NOT_ALLOWED';
  end if;

  if char_length(trimmed) < 2 or char_length(trimmed) > 40 then
    raise exception 'INVALID_NAME';
  end if;

  select id into skill_id from public.skills where lower(name) = lower(trimmed);
  if skill_id is not null then
    return skill_id;
  end if;

  insert into public.skills (name) values (trimmed) returning id into skill_id;
  return skill_id;
exception
  when unique_violation then
    select id into skill_id from public.skills where lower(name) = lower(trimmed);
    return skill_id;
end;
$$;

-- Storage policies (docs/spec/access.md 4)
create policy resumes_objects_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'resumes'
    and (
      (storage.foldername(name))[1] = (select auth.uid()::text)
      or public.can_view_resume(((storage.foldername(name))[1])::uuid)
    )
  );

create policy resumes_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  );

create policy resumes_objects_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  )
  with check (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  );

create policy resumes_objects_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'resumes'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and exists (
      select 1 from public.profiles
      where id = (select auth.uid()) and status <> 'suspended'
    )
  );

-- RLS
alter table public.skills enable row level security;
alter table public.profile_skills enable row level security;
alter table public.resumes enable row level security;

create policy skills_select_signed_in on public.skills
  for select to authenticated
  using ((select auth.uid()) is not null);

create policy profile_skills_select_own_or_admin on public.profile_skills
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

create policy profile_skills_insert_own on public.profile_skills
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select status from public.profiles where id = (select auth.uid())) <> 'suspended'
  );

create policy profile_skills_delete_own on public.profile_skills
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and (select status from public.profiles where id = (select auth.uid())) <> 'suspended'
  );

create policy resumes_select_own_or_viewer on public.resumes
  for select to authenticated
  using (user_id = (select auth.uid()) or public.can_view_resume(user_id));

create policy resumes_insert_own on public.resumes
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy resumes_update_own on public.resumes
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy resumes_delete_own on public.resumes
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Grants (docs/spec/access.md 2)
revoke all on table public.skills from anon, authenticated;
grant select on table public.skills to authenticated;
grant all on table public.skills to service_role;
grant usage on sequence public.skills_id_seq to service_role;

revoke all on table public.profile_skills from anon, authenticated;
grant select, insert, delete on table public.profile_skills to authenticated;
grant all on table public.profile_skills to service_role;

revoke all on table public.resumes from anon, authenticated;
grant select, insert, update, delete on table public.resumes to authenticated;
grant all on table public.resumes to service_role;

revoke execute on function public.add_skill(text) from public, anon;
grant execute on function public.add_skill(text) to authenticated;

revoke execute on function public.can_view_resume(uuid) from public, anon;
grant execute on function public.can_view_resume(uuid) to authenticated;
