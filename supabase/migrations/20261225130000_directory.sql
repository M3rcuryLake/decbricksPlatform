-- Task 2.1: Directory search RPC with server-side consent and hidden_fields enforcement.

create index if not exists consents_user_kind_latest_idx
  on public.consents (user_id, kind, created_at desc, id desc);

create index if not exists profiles_directory_active_idx
  on public.profiles (handle)
  where status = 'active' and directory_visible = true;

create or replace function public.search_directory(
  p_q text default null,
  p_skills text[] default null,
  p_university text default null,
  p_year int default null,
  p_handle text default null,
  p_limit int default 24,
  p_offset int default 0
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
  v_q text := nullif(btrim(p_q), '');
  v_university text := nullif(btrim(p_university), '');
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
      p.created_at
    from eligible p
  ),
  filtered as (
    select m.*
    from masked m
    where (v_handle is null or m.handle = v_handle)
      and (v_university is null or m.university ilike '%' || v_university || '%')
      and (p_year is null or m.year = p_year)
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
        or coalesce(m.full_name, '') ilike '%' || v_q || '%'
        or coalesce(m.handle, '') ilike '%' || v_q || '%'
        or coalesce(m.bio, '') ilike '%' || v_q || '%'
        or coalesce(m.university, '') ilike '%' || v_q || '%'
        or exists (
          select 1
          from unnest(m.skills) as s
          where s ilike '%' || v_q || '%'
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
    f.created_at,
    count(*) over() as total_count
  from filtered f
  order by f.full_name asc nulls last, f.handle asc
  limit v_limit
  offset v_offset;
end;
$$;

revoke execute on function public.search_directory(text, text[], text, int, text, int, int) from public, anon;
grant execute on function public.search_directory(text, text[], text, int, text, int, int) to authenticated;
