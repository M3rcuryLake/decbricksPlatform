# Decbricks Contributor Platform: Build Prompt and Plan

For Ankit · 25 December 2026 · Built from the v1 dev handoff plan (December 2026)

## How to use this

1. Create an empty repo. Save the handoff plan as `docs/HANDOFF.md` and this doc (exported as Markdown) as `docs/BUILD_PLAN.md`.
2. Put the logo files and the dashboard reference screenshot in `docs/reference/`.
3. Skim **section 2**. Those are choices made where the spec is silent or contradicts itself. Change any you disagree with before the agent starts.
4. Paste the kickoff prompt below. Run one phase or milestone per session.

This plan assumes the agent is Google Antigravity (`agy`). For another agent, only the skill, plugin and MCP paths in section 4 change.

### Kickoff prompt

```text
You are the lead engineer building the Decbricks Contributor Platform (app.decbricks.com).

Read, in this order:
1. docs/HANDOFF.md: the product spec. It is the source of truth for behaviour.
2. docs/BUILD_PLAN.md: sections 1 to 7 now. Read later sections only when a task needs them.

Rules for this session:
- Execute Phase 0 only. Do not start Milestone 1.
- Work task by task: failing test, implementation, passing test, commit.
- Never weaken a Row-Level Security policy, grant or test to make something pass.
- BUILD_PLAN section 2 overrides HANDOFF where they differ. For any other conflict, stop and ask.
- Check a library's current docs or CLI before using it. Do not guess flags, props or token names.
- Do not say a task is done without showing the command you ran and its result.

Before writing code, reply with: (a) the tasks you will run, (b) what you need from me,
(c) anything in the plan you believe is wrong.
```

### Needed from a human

- [ ] Supabase: one staging and one production project, region Mumbai (ap-south-1) unless legal says otherwise. Production needs a plan with automated backups.
- [ ] Google OAuth client and GitHub OAuth app, with staging and production redirect URLs.
- [ ] Resend account with a verified sending domain (SPF and DKIM).
- [ ] Vercel project for the app, and DNS for app.decbricks.com.
- [ ] A 21st.dev account.
- [ ] Docker and Node 22.13 or later on the dev machine.
- [ ] Updated Terms and Privacy Policy (blocks launch, not development).

## 1. Goal and global constraints

**Goal:** a members-only portal where approved Decbricks contributors complete a profile, find each other, and apply to client projects without ever seeing a brief they are not on.

**Architecture:** Next.js on Vercel talks to Supabase. Authorization is enforced inside Postgres (grants, RLS and a few checked functions). Next.js pages and Server Actions are a thin layer over it.

Every task inherits these:

- Separate Vercel project at app.decbricks.com. The Astro marketing site is not touched.
- Signup creates an applicant. Only an admin can make an account active.
- Design for 500 members. No queues, caches, search services or microservices.
- 18 and over only.
- Handles are unique, 3 to 30 characters of lowercase letters, numbers and underscores. Profile URL: `/u/<handle>`.
- Sign-in: Google, GitHub (primary), or email, username and password. Email verification is mandatory for passwords. Accounts link by verified email. 2FA is optional. Login and signup are rate-limited.
- Resumes: PDF only, 5 MB maximum, private bucket, short-lived signed URLs.
- RLS on every table, with no default-allow policy.
- Project briefs: accepted project team and admins only.
- Directory search returns in under 1 second at 500 profiles.
- A project never exceeds `member_slots` (default 3), even under simultaneous accepts.
- Audit log for approvals, role changes and brief reads.
- Out of scope: realtime chat, bounties or Q&A, mobile apps, search-indexed profiles, AI matching.

## 2. Decisions on gaps in the spec

| # | Gap or conflict | Decision used here |
| --- | --- | --- |
| 1 | No state before `applied`, and none for a refusal | Add `draft` and `rejected`. A rejected person can edit and resubmit. |
| 2 | Section 3 has `approved` before `active`; section 4 says approval makes the account active | Approve sets `active` directly. `approved` stays in the enum, unused. |
| 3 | Do Lead and EPM count toward slots? | No. Slots count `member` rows only. One Lead and one EPM per project. |
| 4 | “Finance admins” appear but no such role exists | A separate `is_finance_admin` flag. |
| 5 | RLS filters rows, not columns, so it cannot hide a brief stored on `projects` | Briefs live in `project_briefs`, readable only through a checked function. |
| 6 | Brief reads must be audited, and Postgres has no read triggers | The same function writes the audit row. |
| 7 | `visibility` cannot express per-field choices | `hidden_fields` list. Handle, name and avatar are always shown. Hidden fields are also excluded from search and filters. |
| 8 | `public` visibility exists, but indexed public profiles are out of scope | Store the value. Build no public page. |
| 9 | Supabase Auth has no username login | A server action looks up the email by handle, with one generic error and a rate limit. |
| 10 | OAuth users never see the signup form’s age box | The 18+ confirmation is part of onboarding and required to submit. |
| 11 | Consent has no storage | A `consents` table with kind, version and time. Declining directory consent only hides the person from the directory. |
| 12 | Who creates projects? | Admins and users with the global `exec_pm` role. |
| 13 | Who sees allocated members? | All active members see team names, as the project card requires. |
| 14 | Resume access after a refused or withdrawn application | Ends. Lead and EPM see resumes for pending applicants and team members only. |
| 15 | Who reads reviews? | Reviewer, reviewee and admins. |
| 16 | Deletion and export are required but in no milestone | Built in Milestone 1. |
| 17 | Helpdesk and Discussions have no spec | Helpdesk is a contact page. Discussions is left out; link to Discord. |
| 18 | Realtime is listed but nothing in v1 needs it | Unread count loads on navigation. |

## 3. Stack

| Area | Choice |
| --- | --- |
| Framework | Next.js 16.5.2 or later (the 15 December 2026 security release), App Router, React 19, TypeScript strict |
| Request hook | `src/proxy.ts` (Next.js 16 name for middleware). Session refresh only, never the sole permission check |
| Data and auth | Supabase with `@supabase/ssr`; `sb_publishable_` and `sb_secret_` keys, since legacy keys are being retired at the end of 2026 |
| UI | Astryx plus Tailwind v4. Astryx is in beta, so pin exact versions |
| Validation | zod, on the server, for every input |
| Email | Resend, also set as Supabase’s custom SMTP (the built-in sender is not for production) |
| Tests | Vitest for permissions and logic, Playwright for flows, local Supabase |
| Package manager | pnpm |

Environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `NEXT_PUBLIC_SITE_URL`.

## 4. Agent tooling (install in Phase 0)

Skills are third-party instructions that run with your agent’s permissions. Read each `SKILL.md`, then commit the copies so updates show up as diffs.

| Tool | Its one job | When | Never |
| --- | --- | --- | --- |
| Astryx | Components, tokens, page templates | Every screen, first choice | Edit inside its managed AGENTS.md block |
| 21st.dev | Patterns Astryx lacks | Only after the Astryx CLI shows no match | Replace an Astryx component |
| React Bits | Small motion accents | Sign-in, waiting screen, empty states | Tables, forms, directory, admin |
| Hallmark | Design review | After a screen works | Pick a new theme |
| Unslop | Final visual polish | After Hallmark fixes | Change tokens or behaviour |
| ponytail | Less code, fewer bugs | Always, level full | Trade away security or accessibility |
| Caveman | Shorter agent replies | Always | Shorten code, docs, UI copy or warnings |

### 4.1 Astryx

```bash
pnpm add -E @astryxdesign/core @astryxdesign/theme-neutral @stylexjs/stylex
pnpm add -D -E @astryxdesign/cli   # same version as core
pnpm exec astryx init              # writes its guide into AGENTS.md
pnpm exec astryx doctor
```

`src/app/globals.css`. Order matters, and the `@layer` line stays first:

```css
@layer reset, theme, base, astryx-base, astryx-theme, components, utilities;

@import 'tailwindcss/theme.css' layer(theme);
@import 'tailwindcss/preflight.css' layer(base);
@import '@astryxdesign/core/reset.css';
@import '@astryxdesign/core/astryx.css';
@import '@astryxdesign/theme-neutral/theme.css';
@import '@astryxdesign/core/tailwind-theme.css';
@import 'tailwindcss/utilities.css' layer(utilities);
```

Then build the brand theme: read `astryx docs theme` and `astryx docs tokens`, write `src/theme.ts`, run `astryx theme build src/theme.ts`, and import the output in place of the neutral `theme.css`. Wrap the app in Astryx `Theme` (light mode) and `LinkProvider` with `next/link`.

### 4.2 MCP servers: 21st.dev and shadcn

Antigravity reads `.agents/mcp_config.json` in the project (`~/.gemini/config/mcp_config.json` for all projects):

```json
{
  "mcpServers": {
    "21st": { "serverUrl": "https://21st.dev/api/mcp" },
    "shadcn": { "command": "npx", "args": ["shadcn@latest", "mcp"] }
  }
}
```

- Run `/mcp` and sign in to 21st with OAuth, so no key sits in the repo. If that fails, create a key at 21st.dev/mcp and add an `x-api-key` header in the global file only.
- Free 21st accounts have a daily install limit. Component licences vary and some are unknown: use only MIT or similarly permissive ones and log each in `docs/THIRD_PARTY.md`.

### 4.3 React Bits (registry and skill)

Write `components.json` by hand. Do not run `shadcn init`, because it can rewrite `globals.css` and break the layer order.

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "new-york",
  "rsc": true,
  "tsx": true,
  "tailwind": { "config": "", "css": "src/app/globals.css", "baseColor": "neutral", "cssVariables": true },
  "aliases": { "components": "@/components", "ui": "@/components/ui", "utils": "@/lib/utils", "lib": "@/lib", "hooks": "@/hooks" },
  "registries": { "@react-bits": "https://reactbits.dev/r/{name}.json" }
}
```

```bash
npx skills add DavidHDev/react-bits --skill react-bits
pnpm add clsx tailwind-merge      # for src/lib/utils.ts cn()
```

Use TypeScript plus Tailwind variants. After installing any 21st or React Bits component, rewrite its colour classes to Astryx ones in the same commit. Watch `primary`: in shadcn it is the brand fill, while Astryx’s `text-primary` is the main text colour.

### 4.4 Hallmark and Unslop

```bash
npx skills add nutlope/hallmark
git clone --depth 1 https://github.com/heydamir/unslop /tmp/unslop
mkdir -p .agents/skills && cp -r /tmp/unslop/skills/unslop .agents/skills/
```

Confirm Hallmark landed in `.agents/skills/hallmark/`; copy it there if not. Write `design.md` (section 6) before the first use, so Hallmark reads a locked system. Use `/hallmark audit <path>`; avoid `redesign` on working forms. Unslop is CC BY 4.0: credit Damir Sokolovsky (@heydamir) with a link in `docs/THIRD_PARTY.md`.

### 4.5 ponytail (full)

```bash
agy plugin install https://github.com/DietrichGebert/ponytail
```

Then append the contents of ponytail’s own `AGENTS.md` to the project’s `AGENTS.md`, and send `/ponytail full`. In Antigravity the commands are typed as chat messages: `/ponytail-review` per task, `/ponytail-audit` per milestone, `/ponytail-debt` before launch.

### 4.6 Caveman

```bash
npx skills add JuliusBrussee/caveman
```

Install the **skill only**. The full `@caveman-ai/cli` adds a local proxy between the agent and the model and sends usage stats by default, which this repo does not need. Send `/ultracave` while implementing and `/caveman` for reviews. Once `AGENTS.md` settles, `/caveman-compress AGENTS.md` shrinks it (check the diff; security rules must survive).

### 4.7 Token budget

- One milestone per session, and a fresh session after it.
- Read only the files a task names plus what a search shows is needed.
- Turn the two MCP servers off for backend-only work, since their tool lists use context.
- Ask the Astryx CLI for component docs instead of opening `node_modules`.
- Use quiet test reporters. Keep state in `docs/PROGRESS.md`, not in chat history.

## 5. AGENTS.md (project rules)

Add this below the Astryx block:

```markdown
# Decbricks Contributor Platform
Spec: docs/HANDOFF.md. Plan: docs/BUILD_PLAN.md. State: docs/PROGRESS.md.

## Gate (all must pass before a task is done)
pnpm typecheck && pnpm lint && pnpm test && pnpm build

## Security, never negotiable
- Permissions live in Postgres. UI and proxy checks are convenience only.
- New table = RLS + explicit GRANT + policy + test, in one migration.
- project_briefs has no client grants. Read via get_project_brief() only.
- SUPABASE_SECRET_KEY only in src/lib/supabase/admin.ts (import 'server-only').
  Check the caller's rights before every use.
- Every Server Action is a public endpoint: validate, then authorize.
- Server identity comes from auth.getClaims(). Never trust getSession() or user_metadata.
- No shared caching of member pages or data.
- Never put brief text in emails, notifications, logs or errors.
- No real student or client data in seeds, prompts or MCP calls.

## Code (ponytail: full)
- Reuse repo, then platform, then Postgres, then installed package. New dependency needs a reason.
- Fix root causes. Search all callers first.
- Mark deliberate shortcuts `shortcut: why; revisit when`.

## Output (caveman)
- Terse chat. No recaps, no pasting unchanged files.
- Full sentences for security warnings, destructive actions and questions.
- Code, SQL, commits, docs, UI copy and email stay normal English.

## UI
- design.md wins, then Astryx, then 21st.dev, then React Bits.
- Before building a component: pnpm exec astryx build "<thing>".
- Every data view has loading, empty, error and forbidden states.
```

## 6. design.md (locked)

Colours and fonts follow the Decbricks brand work. Check them against the live site before locking.

```markdown
# Decbricks portal design (locked)
Reviewers check against this file. They do not choose themes.

Product: a members-only working tool. Calm, readable, fairly dense. Not a landing page.

Colour (light mode only in v1)
- Burgundy #800020: primary actions, active nav. About 10:1 on Off-White.
- Off-White #FFF9F2: page.
- Warm Beige #F3E6D5: panels, sidebar.
- Coral Red #D45060: accents and large text only. About 3.9:1 on Off-White,
  which fails AA for body text.

Type: Bricolage Grotesque (headings, UI), Hanken Grotesk (body),
Departure Mono (numerals). Logo and wordmark: supplied files only, never retyped.

Layout: Astryx AppShell and SideNav. Groups: Workspace, Community, Your Space.
Profile header with role badge and status chips. Sidebar becomes a drawer on phones.
Follow the information layout of docs/reference/, not its colours.

Motion: short and functional. Respect prefers-reduced-motion.

Voice: plain and specific, sentence case. Buttons say what happens ("Send application").
Errors say what failed and what to do next.

Banned: gradient text or buttons, glows, emoji as icons, uppercase tracked labels,
invented numbers.
```

## 7. Repository map

```text
AGENTS.md  design.md  components.json
.agents/            mcp_config.json, skills/
docs/               HANDOFF, BUILD_PLAN, PROGRESS, THIRD_PARTY, RESTORE, reference/
supabase/           config.toml, migrations/, seed.sql
src/proxy.ts        session refresh
src/theme.ts        brand theme
src/lib/supabase/   client.ts, server.ts, proxy.ts, admin.ts
src/lib/            validation.ts, email.ts, rate-limit.ts, utils.ts
src/app/(auth)/     sign-in, sign-up
src/app/auth/       callback/route.ts
src/app/(gate)/     onboarding, waiting
src/app/(app)/      dashboard, contributors, u/[handle], projects, projects/[slug],
                    my-projects, notifications, profile, settings, helpdesk
src/app/(app)/admin/  approvals, projects, audit
tests/rls/          one file per table or function
tests/e2e/          one file per milestone
```

## 8. Database and access rules

The SQL below fixes the security-critical designs. It has not been run, so the tests in section 10 are the judge. Create tables first, then functions, then policies.

### 8.1 Rules for every migration

- Start with `revoke all on <table> from anon, authenticated`, then grant exactly what is needed.
- Supabase no longer exposes new tables automatically, so grant to `authenticated` and, where the server needs it, to `service_role`.
- Enable RLS in the same migration as the table.
- Put helper functions in the `private` schema. Every `security definer` function sets `search_path = ''` and uses qualified names.
- For every public function: `revoke execute ... from public, anon`, then grant to the one role that calls it.
- Read account status from the table, not from a token claim, so suspension takes effect at once.

### 8.2 Core tables

```sql
create schema if not exists private;
create extension if not exists pg_trgm with schema extensions;

create type public.account_status as enum
  ('draft','applied','approved','active','rejected','suspended');
create type public.global_role as enum ('contributor','lead','exec_pm','admin');
create type public.project_role as enum ('lead','exec_pm','member');
create type public.project_status as enum ('draft','open','in_progress','paused','completed');
create type public.application_status as enum ('pending','accepted','rejected','withdrawn');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text unique check (handle ~ '^[a-z0-9_]{3,30}$'),
  full_name text, avatar_url text, bio text, university text, course text,
  year smallint, grad_year smallint,
  linkedin_url text, github_url text, github_verified_login text, achievements text,
  global_role public.global_role not null default 'contributor',
  is_finance_admin boolean not null default false,
  status public.account_status not null default 'draft',
  visibility text not null default 'members_only'
    check (visibility in ('members_only','public')),
  hidden_fields text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.profiles using gin (full_name extensions.gin_trgm_ops);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  status public.project_status not null default 'draft',
  summary text not null default '',
  tech_stack text[] not null default '{}',
  member_slots int not null default 3 check (member_slots between 1 and 10),
  created_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.project_briefs (
  project_id uuid primary key references public.projects on delete cascade,
  brief text not null default ''
);
create table public.project_members (
  project_id uuid references public.projects on delete cascade,
  user_id uuid references public.profiles on delete cascade,
  role public.project_role not null,
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create unique index one_lead_one_epm on public.project_members (project_id, role)
  where role in ('lead','exec_pm');
create table public.applications (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  note text not null default '' check (char_length(note) <= 1000),
  status public.application_status not null default 'pending',
  decided_by uuid references public.profiles on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index one_live_application on public.applications (project_id, user_id)
  where status in ('pending','accepted');
```

Also create `skills` (unique on lower-cased name), `profile_skills`, `resumes`, `consents`, `reviews`, `notifications`, `audit_log` and `rate_limits`. A trigger on `auth.users` inserts the empty `draft` profile.

### 8.3 Helpers and profile policies

```sql
create function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where id = (select auth.uid()) and status = 'active') $$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles
    where id = (select auth.uid()) and status = 'active' and global_role = 'admin') $$;

create function private.project_role(p uuid) returns public.project_role
language sql stable security definer set search_path = '' as $$
  select m.role from public.project_members m
  where m.project_id = p and m.user_id = (select auth.uid()) and private.is_active() $$;

grant usage on schema private to authenticated;
grant execute on all functions in schema private to authenticated;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (handle, full_name, avatar_url, bio, university, course, year, grad_year,
  linkedin_url, github_url, achievements, visibility, hidden_fields)
  on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;

create policy profiles_read on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()) and status <> 'suspended')
  with check (id = (select auth.uid()));
```

The column-level grant is what stops a user from changing their own role or status.

### 8.4 Directory: the only way to see other people

```sql
create function public.search_directory(
  p_q text default null, p_skills text[] default null,
  p_university text default null, p_year int default null,
  p_handle text default null, p_limit int default 24, p_offset int default 0)
returns table (id uuid, handle text, full_name text, avatar_url text,
  global_role public.global_role, member_since timestamptz, bio text,
  university text, course text, year smallint, grad_year smallint,
  linkedin_url text, github_url text, achievements text, skills text[])
language sql stable security definer set search_path = '' as $$
  with v as (
    select p.id, p.handle, p.full_name, p.avatar_url, p.global_role,
      p.created_at as member_since,
      case when not 'bio' = any(p.hidden_fields) then p.bio end as bio,
      case when not 'university' = any(p.hidden_fields) then p.university end as university,
      case when not 'course' = any(p.hidden_fields) then p.course end as course,
      case when not 'year' = any(p.hidden_fields) then p.year end as year,
      case when not 'grad_year' = any(p.hidden_fields) then p.grad_year end as grad_year,
      case when not 'linkedin_url' = any(p.hidden_fields) then p.linkedin_url end as linkedin_url,
      case when not 'github_url' = any(p.hidden_fields) then p.github_url end as github_url,
      case when not 'achievements' = any(p.hidden_fields) then p.achievements end as achievements,
      case when not 'skills' = any(p.hidden_fields) then array(
        select s.name from public.profile_skills ps
        join public.skills s on s.id = ps.skill_id
        where ps.user_id = p.id order by s.name) else '{}'::text[] end as skills
    from public.profiles p
    where private.is_active() and p.status = 'active'
      and exists (select 1 from public.consents c where c.user_id = p.id
                  and c.kind = 'directory' and c.withdrawn_at is null)
  )
  select * from v
  where (p_handle is null or v.handle = p_handle)
    and (p_q is null or v.full_name ilike '%' || p_q || '%'
      or v.handle ilike '%' || p_q || '%'
      or exists (select 1 from unnest(v.skills) k where k ilike '%' || p_q || '%'))
    and (p_skills is null or v.skills @> p_skills)
    and (p_university is null or v.university = p_university)
    and (p_year is null or v.year = p_year)
  order by v.full_name, v.id
  limit least(p_limit, 50) offset greatest(p_offset, 0)
$$;
revoke execute on function public.search_directory from public, anon;
grant execute on function public.search_directory to authenticated;
```

Filters run on the masked values, so a hidden field cannot be guessed by searching for it.

### 8.5 Briefs, slots and decisions

`project_briefs` gets RLS, no policies and no client grants.

```sql
create function public.get_project_brief(p_project uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_brief text;
begin
  if not (private.is_admin() or private.project_role(p_project) is not null) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select brief into v_brief from public.project_briefs where project_id = p_project;
  insert into public.audit_log (actor_id, action, target_type, target_id)
  values ((select auth.uid()), 'brief.read', 'project', p_project);
  return v_brief;
end $$;

create function private.enforce_member_slots() returns trigger
language plpgsql security definer set search_path = '' as $$
declare slots int;
begin
  if new.role = 'member' then
    -- row lock makes simultaneous accepts on one project take turns
    select member_slots into slots from public.projects
      where id = new.project_id for update;
    if (select count(*) from public.project_members
        where project_id = new.project_id and role = 'member'
          and user_id <> new.user_id) >= slots then
      raise exception 'project_full';
    end if;
  end if;
  return new;
end $$;
create trigger member_slots before insert or update on public.project_members
  for each row execute function private.enforce_member_slots();

create function public.decide_application(p_application uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.applications%rowtype;
begin
  select * into a from public.applications where id = p_application for update;
  if not found or not (private.is_admin()
      or coalesce(private.project_role(a.project_id) in ('lead','exec_pm'), false)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if a.status <> 'pending' then raise exception 'not_pending'; end if;
  if p_accept then
    if not exists (select 1 from public.profiles
                   where id = a.user_id and status = 'active') then
      raise exception 'applicant_inactive';
    end if;
    insert into public.project_members (project_id, user_id, role)
    values (a.project_id, a.user_id, 'member');
  end if;
  update public.applications
     set status = case when p_accept then 'accepted' else 'rejected' end::public.application_status,
         decided_by = (select auth.uid()), decided_at = now()
   where id = p_application;
  insert into public.notifications (user_id, type, payload)
  values (a.user_id, 'application.decided',
          jsonb_build_object('project_id', a.project_id, 'accepted', p_accept));
end $$;
```

Apply the revoke and grant rule from 8.1 to both public functions.

### 8.6 Remaining policies

| Table | Client access |
| --- | --- |
| `projects` | Read: admins; active members for non-draft; the team. Edit: admins, its Lead and EPM. Create through `create_project`. |
| `project_members` | Active members read. Admins write. |
| `applications` | Applicant reads own, inserts `project_id, user_id, note` when the project is open, and may only change `pending` to `withdrawn`. Lead and EPM read theirs. |
| `skills` | Signed-in users read and add (length-checked). |
| `profile_skills`, `resumes`, `consents` | Owner only. Consents can be withdrawn, not rewritten. |
| `reviews` | Lead or EPM insert after completion, never about themselves. Read: reviewer, reviewee, admin. |
| `notifications` | Owner reads and sets `read_at`. No client insert. |
| `audit_log` | Admins read. No client writes. |
| `rate_limits` | Server only. |

**Resumes:** bucket `resumes` is private, with a 5,242,880 byte limit and `application/pdf` only. Owners may access `{their user id}/...`. Everyone else goes through a server action that calls `can_read_resume(owner)`, writes an audit row and signs a 60-second URL. It returns true for the owner, admins, and a Lead or EPM whose project has that person as a pending applicant or team member. Check the `%PDF-` file header on upload, because the MIME type is whatever the client claims.

**First admin:** after they sign up, run once in the SQL editor: `update public.profiles set global_role = 'admin', status = 'active' where id = '<user id>';`

## 9. Phases and tasks

Every task follows the same loop: write the named tests, see them fail, implement, pass the gate, `/ponytail-review`, commit. Screens also get a Hallmark audit, fixes, then Unslop.

### Phase 0: foundation

- [ ] **0.1 Scaffold.** Next.js with `src/`, strict TypeScript, pnpm, local Supabase, Vitest, Playwright, CI. Done when the gate passes in CI.
- [ ] **0.2 UI base.** Astryx init, brand theme, fonts, an empty `AppShell`. Done when `astryx doctor` passes and a screenshot shows the brand theme.
- [ ] **0.3 Agent tooling.** All of section 4, `AGENTS.md`, `design.md`, `docs/THIRD_PARTY.md`. Done when `/mcp` shows both servers and the skills load.
- [ ] **0.4 Permission harness.** `tests/rls/helpers.ts` exports `as(persona): Promise<SupabaseClient>` with seeded fake users: `anon, draft, applied, active, suspended, memberP, leadP, epmP, leadQ, admin, finance`.

### Milestone 1: access and profiles

- [ ] **1.1 Base schema.** Sections 8.1 to 8.3 plus the supporting tables. Tests: an active user cannot select another profile row; nobody can update their own `status` or `global_role`; a suspended user cannot edit.
- [ ] **1.2 Sign up and sign in.** Google, GitHub, email with username and password. `signInWithIdentifier(identifier, password)` returns ok, `invalid_credentials` or `rate_limited`. Add `rate_limit_hit(key, max, window_seconds)` for the server only; start at 5 attempts per 15 minutes. Tests: unverified email cannot get in; unknown handle and wrong password look identical; the 6th attempt is limited; the callback’s `next` accepts only relative paths. Check OAuth account linking by hand on staging.
- [ ] **1.3 Onboarding.** All fields from the spec, resume upload, five consents (terms, privacy, directory, confidentiality, 18+). `submit_onboarding()` moves `draft` or `rejected` to `applied` and notifies admins. Read the GitHub username from the provider identity data, never from `user_metadata`. Tests: missing resume, field or required consent blocks submit; a renamed non-PDF and an oversize file are refused.
- [ ] **1.4 Approval.** Admin screen, `admin_set_status(user, status, reason)`, `admin_set_role(user, role)`, audit rows, approval and rejection email. Tests: non-admins are refused; approving writes one audit row; a suspended user with a live session gets no directory rows.
- [ ] **1.5 Shell and own profile.** Waiting screen, sidebar, profile header, Edit, Share (copies `/u/<handle>`). Acceptance: sign up, onboard, get approved, land on the dashboard, in one Playwright test.
- [ ] **1.6 Account controls.** Link identities, TOTP 2FA, data export as JSON, account deletion including storage files. Tests: export holds only own data; deletion leaves no profile rows or files, while the audit log stays.

### Milestone 2: directory

- [ ] **2.1 Search.** Section 8.4. Tests: a hidden skill or university never matches; no directory consent means absent; suspended means absent; under 1 second with 500 seeded profiles.
- [ ] **2.2 `/contributors`.** Name search, skill, university and year filters kept in the URL, 24 per page.
- [ ] **2.3 `/u/[handle]`.** Uses `p_handle`. Unknown and not-visible handles give the same 404.

### Milestone 3: projects

- [ ] **3.1 Schema and functions.** `create_project`, `get_project_brief`, `save_project_brief`, slot trigger. Tests: non-member, anon and another project’s Lead are all refused; each successful read adds one audit row.
- [ ] **3.2 Admin and EPM screens.** Create, edit, assign Lead and EPM. Slots cannot be set below the current member count.
- [ ] **3.3 Masonry and detail.** CSS `columns` with `break-inside: avoid`, no masonry library. Cards show title, status, stack, open slots, EPM and members. Filters: status, stack, open for applications. Test: put a marker string in a brief, browse as a non-member and assert it appears in no network response.
- [ ] **3.4 Security gate.** A human reads every policy and function; run `/ponytail-audit` and Supabase’s security advisor. No real client brief goes in before sign-off.

### Milestone 4: applications and notifications

- [ ] **4.1 Apply and withdraw.** One live application per person per project; closed projects refuse.
- [ ] **4.2 Decide.** Section 8.5. Test: two simultaneous accepts for the last slot give one success and one `project_full`.
- [ ] **4.3 Notifications and email.** Unread count and list; email on approval, decision and project opened. Emails carry the title and a link only.

### Milestone 5: reviews and payouts

- [ ] **5.1 Reviews.** Only after `completed`, rating 1 to 5.
- [ ] **5.2 Payouts. Blocked until the business picks a provider.** Prefer provider-hosted onboarding so no payment identifier is stored. If one must be stored, encrypt it on the server with a key outside the database, readable by owner and finance admins only.

### Milestone 6: later

Activity graph from `activity_events` or the GitHub API. In-app chat only if Discord stops being enough.

## 10. Access test matrix

The most important tests in the project. “Gated” means draft, applied, rejected or suspended. P is a project.

| Resource | Anon | Gated | Active, not on P | Member of P | Lead or EPM of P | Admin |
| --- | --- | --- | --- | --- | --- | --- |
| Own profile | none | read; edit unless suspended | read, edit | read, edit | read, edit | read, edit |
| Others, via directory | none | none | visible fields | visible fields | visible fields | visible fields |
| Others’ profile rows | none | none | none | none | none | read |
| Summary of P (not draft) | none | none | read | read | read, edit | read, edit |
| Brief of P | none | none | none | read | read, edit | read, edit |
| Others’ applications to P | none | none | none | none | read, decide | read, decide |
| Others’ resumes | none | none | none | none | applicants and team | read |
| Audit log | none | none | none | none | none | read |

Test each cell through the API with that persona’s own client, including direct table calls the UI never makes. Payout details, when built, are limited to the owner and finance admins.

## 11. Review focus

The five failures most likely to hurt a real person. A reviewer checks each at every milestone.

1. **Hidden fields leak** through search, filters, result counts or the profile page. Pinned by 2.1.
2. **Two accepts fill one slot twice.** Pinned by 4.2.
3. **A suspended member keeps access** with a session that has not expired. Pinned by 1.4.
4. **One person gets two accounts** because Google and GitHub use different emails. Offer linking in settings; never merge on an unverified email.
5. **A brief escapes** through page payloads, caching, errors, logs or email. Pinned by 3.3 and 4.3.

## 12. Launch gate

- [ ] Privacy Policy and Terms updated for accounts, resumes, profile data and later payouts.
- [ ] Every processor named with its region: Supabase, Vercel, Resend, plus any chat provider.
- [ ] Directory consent and brief confidentiality terms live, with versions recorded.
- [ ] 18+ enforced.
- [ ] Retention, deletion and export defined and tested; rights requests answerable within 7 days.
- [ ] Legal text reviewed by someone qualified.
- [ ] Every table has RLS; the full matrix passes on staging.
- [ ] Secrets only in environment settings; staging and production separate.
- [ ] Database restore tested and written up in `docs/RESTORE.md`. Storage files are not part of database backups, so cover resumes separately.
- [ ] `/ponytail-debt` reviewed.

## 13. Prompt for each later session

Send `/ponytail full` and `/ultracave`, then:

```text
Run Milestone <N> from docs/BUILD_PLAN.md.
First read AGENTS.md, docs/PROGRESS.md, BUILD_PLAN sections 8 and 10, the Milestone <N>
tasks, and only the HANDOFF sections they need.
For each task: named tests, see them fail, implement, pass the gate, /ponytail-review, commit.
For screens: build with Astryx, run hallmark audit, fix, unslop, re-run tests.
Stop at the end of the milestone. Update docs/PROGRESS.md with what is done,
what you skipped and what you could not verify.
```
