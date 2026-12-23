-- T1.6 Submit and approve: submit_profile, admin_set_status, admin_set_role
-- (docs/spec/access.md 3).

create function public.submit_profile()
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

  -- A GitHub identity owns the GitHub URL: copy it and mark it verified.
  -- The profile trigger un-verifies on a URL change, so verify in a second update.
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

  update public.profiles set status = 'applied' where id = caller;

  insert into public.notifications (user_id, type, payload)
  select id, 'account_submitted', jsonb_build_object('user_id', caller, 'handle', me.handle)
  from public.profiles
  where global_role = 'admin' and status = 'active';
end;
$$;

create function public.admin_set_status(target_user uuid, new_status public.account_status)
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

  insert into public.audit_log (actor_id, action, target_type, target_id, meta)
  values (caller, audit_action, 'profiles', target_user,
          jsonb_build_object('from', current_status, 'to', new_status));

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

create function public.admin_set_role(target_user uuid, new_role public.global_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  current_role public.global_role;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if target_user = caller then
    raise exception 'NOT_ALLOWED';
  end if;

  select global_role into current_role from public.profiles where id = target_user for update;
  if current_role is null then
    raise exception 'NOT_FOUND';
  end if;

  update public.profiles set global_role = new_role where id = target_user;

  insert into public.audit_log (actor_id, action, target_type, target_id, meta)
  values (caller, 'role_changed', 'profiles', target_user,
          jsonb_build_object('from', current_role, 'to', new_role));
end;
$$;

revoke execute on function public.submit_profile() from public, anon;
grant execute on function public.submit_profile() to authenticated;

revoke execute on function public.admin_set_status(uuid, public.account_status) from public, anon;
grant execute on function public.admin_set_status(uuid, public.account_status) to authenticated;

revoke execute on function public.admin_set_role(uuid, public.global_role) from public, anon;
grant execute on function public.admin_set_role(uuid, public.global_role) to authenticated;
