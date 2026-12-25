-- Task 5.1: Reviews table, index, RLS policies, and grants.

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  reviewee_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 1000),
  created_at timestamptz not null default now(),
  unique (project_id, reviewer_id, reviewee_id),
  check (reviewer_id <> reviewee_id)
);

create index reviews_reviewee_idx
  on public.reviews (reviewee_id, created_at desc);

-- RLS & Grants
alter table public.reviews enable row level security;

create policy reviews_select on public.reviews
  for select to authenticated
  using (
    public.is_active()
    and (
      reviewer_id = (select auth.uid())
      or reviewee_id = (select auth.uid())
      or public.is_admin()
    )
  );

create policy reviews_insert on public.reviews
  for insert to authenticated
  with check (
    public.is_active()
    and reviewer_id = (select auth.uid())
    and private.project_role(project_id) in ('lead', 'exec_pm')
    and exists (
      select 1
      from public.projects p
      where p.id = reviews.project_id
        and p.status = 'completed'
    )
    and exists (
      select 1
      from public.project_members pm
      where pm.project_id = reviews.project_id
        and pm.user_id = reviews.reviewee_id
    )
  );

revoke all on table public.reviews from public, anon, authenticated;
grant select on table public.reviews to authenticated;
grant insert (project_id, reviewer_id, reviewee_id, rating, comment) on table public.reviews to authenticated;
grant all on table public.reviews to service_role;
