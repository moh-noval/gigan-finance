-- =====================================================================
-- Gigan Finance — Row Level Security + RPC functions
-- All privileged mutations go through SECURITY DEFINER functions that
-- validate auth.uid() explicitly. No service role key on the client.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helper predicates (security definer to avoid RLS recursion)
-- ---------------------------------------------------------------------
create or replace function public.is_workspace_member(p_workspace uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from workspace_members
    where workspace_id = p_workspace and user_id = auth.uid() and status = 'active'
  );
$$;

create or replace function public.workspace_role(p_workspace uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from workspace_members
  where workspace_id = p_workspace and user_id = auth.uid() and status = 'active';
$$;

create or replace function public.is_workspace_manager(p_workspace uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.workspace_role(p_workspace) in ('owner', 'admin'), false);
$$;

create or replace function public.shares_workspace_with(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from workspace_members a
    join workspace_members b on a.workspace_id = b.workspace_id
    where a.user_id = auth.uid() and a.status = 'active' and b.user_id = p_user
  );
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admin_users where user_id = auth.uid());
$$;

-- ---------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.invitations enable row level security;
alter table public.join_requests enable row level security;
alter table public.workspace_data_sources enable row level security;
alter table public.user_devices enable row level security;
alter table public.activity_logs enable row level security;
alter table public.app_versions enable row level security;
alter table public.app_settings enable row level security;
alter table public.admin_users enable row level security;

-- profiles
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.shares_workspace_with(id) or public.is_admin());
create policy profiles_update on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- workspaces
create policy workspaces_select on public.workspaces for select
  using (public.is_workspace_member(id) or public.is_admin());
create policy workspaces_update on public.workspaces for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- workspace_members (mutations via RPC only)
create policy members_select on public.workspace_members for select
  using (user_id = auth.uid() or public.is_workspace_member(workspace_id) or public.is_admin());

-- invitations (managers only; creation via RPC)
create policy invitations_select on public.invitations for select
  using (public.is_workspace_manager(workspace_id));
create policy invitations_update on public.invitations for update
  using (public.is_workspace_manager(workspace_id));

-- join_requests
create policy join_requests_select on public.join_requests for select
  using (user_id = auth.uid() or public.is_workspace_manager(workspace_id));

-- workspace_data_sources
create policy sources_select on public.workspace_data_sources for select
  using (public.is_workspace_member(workspace_id));
create policy sources_insert on public.workspace_data_sources for insert
  with check (public.is_workspace_manager(workspace_id));
create policy sources_update on public.workspace_data_sources for update
  using (public.is_workspace_manager(workspace_id));
create policy sources_delete on public.workspace_data_sources for delete
  using (public.is_workspace_manager(workspace_id));

-- user_devices
create policy devices_all on public.user_devices for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- activity_logs: users may insert/read their own; admins read all
create policy logs_select on public.activity_logs for select
  using (user_id = auth.uid() or public.is_admin());
create policy logs_insert on public.activity_logs for insert
  with check (user_id = auth.uid());

-- app_versions / app_settings: readable by everyone, writable by admins
create policy versions_read on public.app_versions for select using (true);
create policy versions_admin on public.app_versions for all
  using (public.is_admin()) with check (public.is_admin());
create policy settings_read on public.app_settings for select using (true);
create policy settings_admin on public.app_settings for all
  using (public.is_admin()) with check (public.is_admin());

-- admin_users: only admins see the list
create policy admin_users_select on public.admin_users for select using (public.is_admin());

-- ---------------------------------------------------------------------
-- RPC: complete_registration — create/update profile + personal workspace
-- ---------------------------------------------------------------------
create or replace function public.complete_registration(p_full_name text, p_address text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_ws uuid;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  insert into profiles (id, full_name, address, email, terms_accepted_at)
  values (v_uid, trim(p_full_name), trim(p_address), (select email from auth.users where id = v_uid), now())
  on conflict (id) do update
    set full_name = excluded.full_name, address = excluded.address, last_active_at = now();

  select id into v_ws from workspaces where owner_id = v_uid and type = 'personal';
  if v_ws is null then
    insert into workspaces (name, type, owner_id) values ('Personal', 'personal', v_uid) returning id into v_ws;
    insert into workspace_members (workspace_id, user_id, role) values (v_ws, v_uid, 'owner');
    insert into activity_logs (user_id, workspace_id, activity_type, description)
    values (v_uid, v_ws, 'registration', 'User registered, personal workspace created');
  end if;
  return v_ws;
end $$;

-- ---------------------------------------------------------------------
-- RPC: touch_activity — updates last_active_at (used for active-user stats)
-- ---------------------------------------------------------------------
create or replace function public.touch_activity()
returns void language sql security definer set search_path = public as $$
  update profiles set last_active_at = now() where id = auth.uid();
$$;

-- ---------------------------------------------------------------------
-- RPC: get_my_workspaces
-- ---------------------------------------------------------------------
create or replace function public.get_my_workspaces()
returns table (
  id uuid, name text, type text, owner_id uuid, role text, status text,
  spreadsheet_id text, drive_folder_id text, owner_google_email text, member_count bigint
) language sql stable security definer set search_path = public as $$
  select w.id, w.name, w.type, w.owner_id, m.role, w.status,
         s.spreadsheet_id, s.drive_folder_id, s.owner_google_email,
         (select count(*) from workspace_members x where x.workspace_id = w.id and x.status = 'active')
  from workspace_members m
  join workspaces w on w.id = m.workspace_id
  left join workspace_data_sources s on s.workspace_id = w.id
  where m.user_id = auth.uid() and m.status = 'active' and w.status = 'active'
  order by (w.type = 'personal') desc, w.created_at;
$$;

-- ---------------------------------------------------------------------
-- RPC: create_family_workspace
-- ---------------------------------------------------------------------
create or replace function public.create_family_workspace(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_ws uuid;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  insert into workspaces (name, type, owner_id) values (trim(p_name), 'family', auth.uid()) returning id into v_ws;
  insert into workspace_members (workspace_id, user_id, role) values (v_ws, auth.uid(), 'owner');
  insert into activity_logs (user_id, workspace_id, activity_type, description)
  values (auth.uid(), v_ws, 'family_created', 'Family workspace created');
  return v_ws;
end $$;

-- ---------------------------------------------------------------------
-- RPC: create_invitation — returns the plain code ONCE; only hash is stored
-- ---------------------------------------------------------------------
create or replace function public.create_invitation(
  p_workspace uuid, p_max_uses int default 5, p_valid_hours int default 72, p_requires_approval boolean default true
) returns text language plpgsql security definer set search_path = public, extensions as $$
declare
  v_code text;
  v_type text;
begin
  if not public.is_workspace_manager(p_workspace) then raise exception 'FORBIDDEN'; end if;
  select type into v_type from workspaces where id = p_workspace;
  if v_type <> 'family' then raise exception 'PERSONAL_WORKSPACE_CANNOT_INVITE'; end if;

  v_code := upper(substr(translate(encode(gen_random_bytes(12), 'base64'), '+/=0O1Il', ''), 1, 8));
  insert into invitations (workspace_id, invitation_code_hash, created_by, expires_at, max_uses, requires_approval)
  values (p_workspace, encode(digest(v_code, 'sha256'), 'hex'), auth.uid(),
          now() + make_interval(hours => greatest(1, least(p_valid_hours, 720))),
          p_max_uses, p_requires_approval);
  return v_code;
end $$;

-- ---------------------------------------------------------------------
-- RPC: redeem_invitation — returns 'joined' | 'pending' | 'already_member'
-- ---------------------------------------------------------------------
create or replace function public.redeem_invitation(p_code text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare
  v_inv invitations%rowtype;
  v_uid uuid := auth.uid();
  v_existing workspace_members%rowtype;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not exists (select 1 from profiles where id = v_uid) then raise exception 'PROFILE_REQUIRED'; end if;

  select * into v_inv from invitations
  where invitation_code_hash = encode(digest(upper(trim(p_code)), 'sha256'), 'hex')
  for update;

  if not found then raise exception 'INVITATION_NOT_FOUND'; end if;
  if v_inv.status <> 'active' then raise exception 'INVITATION_INACTIVE'; end if;
  if v_inv.expires_at < now() then
    update invitations set status = 'expired' where id = v_inv.id;
    raise exception 'INVITATION_EXPIRED';
  end if;
  if v_inv.used_count >= v_inv.max_uses then raise exception 'INVITATION_EXHAUSTED'; end if;

  select * into v_existing from workspace_members where workspace_id = v_inv.workspace_id and user_id = v_uid;
  if found and v_existing.status = 'active' then
    return json_build_object('status', 'already_member', 'workspace_id', v_inv.workspace_id);
  end if;
  if found and v_existing.status = 'removed' then raise exception 'REMOVED_BY_OWNER'; end if;

  update invitations set used_count = used_count + 1,
    status = case when used_count + 1 >= max_uses then 'exhausted' else status end
  where id = v_inv.id;

  if v_inv.requires_approval then
    insert into join_requests (workspace_id, user_id, invitation_id) values (v_inv.workspace_id, v_uid, v_inv.id)
    on conflict do nothing;
    return json_build_object('status', 'pending', 'workspace_id', v_inv.workspace_id);
  end if;

  insert into workspace_members (workspace_id, user_id, role, status, joined_at)
  values (v_inv.workspace_id, v_uid, 'member', 'active', now())
  on conflict (workspace_id, user_id) do update set status = 'active', joined_at = now();
  insert into activity_logs (user_id, workspace_id, activity_type, description)
  values (v_uid, v_inv.workspace_id, 'member_joined', 'Joined via invitation');
  return json_build_object('status', 'joined', 'workspace_id', v_inv.workspace_id);
end $$;

-- ---------------------------------------------------------------------
-- RPC: decide_join_request
-- ---------------------------------------------------------------------
create or replace function public.decide_join_request(p_request uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_req join_requests%rowtype;
begin
  select * into v_req from join_requests where id = p_request for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
  if not public.is_workspace_manager(v_req.workspace_id) then raise exception 'FORBIDDEN'; end if;
  if v_req.status <> 'pending' then raise exception 'REQUEST_ALREADY_DECIDED'; end if;

  update join_requests set status = case when p_approve then 'approved' else 'rejected' end,
    decided_by = auth.uid(), decided_at = now()
  where id = p_request;

  if p_approve then
    insert into workspace_members (workspace_id, user_id, role, status, joined_at)
    values (v_req.workspace_id, v_req.user_id, 'member', 'active', now())
    on conflict (workspace_id, user_id) do update set status = 'active', joined_at = now();
  end if;
  insert into activity_logs (user_id, workspace_id, activity_type, description)
  values (auth.uid(), v_req.workspace_id, case when p_approve then 'request_approved' else 'request_rejected' end, v_req.user_id::text);
end $$;

-- ---------------------------------------------------------------------
-- RPC: get_pending_requests (with requester names for the owner)
-- ---------------------------------------------------------------------
create or replace function public.get_pending_requests(p_workspace uuid)
returns table (id uuid, user_id uuid, full_name text, email text, google_email text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.id, r.user_id, p.full_name, p.email, p.google_email, r.created_at
  from join_requests r join profiles p on p.id = r.user_id
  where r.workspace_id = p_workspace and r.status = 'pending' and public.is_workspace_manager(p_workspace)
  order by r.created_at;
$$;

-- ---------------------------------------------------------------------
-- RPC: get_workspace_members
-- ---------------------------------------------------------------------
create or replace function public.get_workspace_members(p_workspace uuid)
returns table (id uuid, user_id uuid, full_name text, email text, google_email text, role text, status text, joined_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.user_id, p.full_name, p.email, p.google_email, m.role, m.status, m.joined_at
  from workspace_members m join profiles p on p.id = m.user_id
  where m.workspace_id = p_workspace and public.is_workspace_member(p_workspace)
    and m.status in ('active', 'inactive')
  order by (m.role = 'owner') desc, m.joined_at;
$$;

-- ---------------------------------------------------------------------
-- RPC: set_member_status — owner/admin deactivates, reactivates or removes
-- ---------------------------------------------------------------------
create or replace function public.set_member_status(p_member uuid, p_status text)
returns void language plpgsql security definer set search_path = public as $$
declare v_m workspace_members%rowtype;
begin
  if p_status not in ('active', 'inactive', 'removed') then raise exception 'INVALID_STATUS'; end if;
  select * into v_m from workspace_members where id = p_member for update;
  if not found then raise exception 'MEMBER_NOT_FOUND'; end if;
  if not public.is_workspace_manager(v_m.workspace_id) then raise exception 'FORBIDDEN'; end if;
  if v_m.role = 'owner' then raise exception 'CANNOT_CHANGE_OWNER'; end if;
  update workspace_members set status = p_status where id = p_member;
  insert into activity_logs (user_id, workspace_id, activity_type, description)
  values (auth.uid(), v_m.workspace_id, 'member_' || p_status, v_m.user_id::text);
end $$;

-- ---------------------------------------------------------------------
-- RPC: set_member_role — owner only
-- ---------------------------------------------------------------------
create or replace function public.set_member_role(p_member uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare v_m workspace_members%rowtype;
begin
  if p_role not in ('admin', 'member', 'viewer') then raise exception 'INVALID_ROLE'; end if;
  select * into v_m from workspace_members where id = p_member for update;
  if not found then raise exception 'MEMBER_NOT_FOUND'; end if;
  if public.workspace_role(v_m.workspace_id) <> 'owner' then raise exception 'FORBIDDEN'; end if;
  if v_m.role = 'owner' then raise exception 'CANNOT_CHANGE_OWNER'; end if;
  update workspace_members set role = p_role where id = p_member;
end $$;

-- ---------------------------------------------------------------------
-- RPC: leave_workspace
-- ---------------------------------------------------------------------
create or replace function public.leave_workspace(p_workspace uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.workspace_role(p_workspace) = 'owner' then raise exception 'OWNER_CANNOT_LEAVE'; end if;
  update workspace_members set status = 'left' where workspace_id = p_workspace and user_id = auth.uid();
  insert into activity_logs (user_id, workspace_id, activity_type) values (auth.uid(), p_workspace, 'member_left');
end $$;

-- ---------------------------------------------------------------------
-- RPC: register_device
-- ---------------------------------------------------------------------
create or replace function public.register_device(
  p_identifier text, p_name text, p_platform text, p_app_version text
) returns void language sql security definer set search_path = public as $$
  insert into user_devices (user_id, device_identifier, device_name, platform, app_version, last_active_at)
  values (auth.uid(), p_identifier, p_name, p_platform, p_app_version, now())
  on conflict (user_id, device_identifier) do update
    set device_name = excluded.device_name, app_version = excluded.app_version, last_active_at = now();
$$;

-- ---------------------------------------------------------------------
-- RPC: admin_user_stats — aggregate statistics only (no financial data exists here)
-- Active user = last_active_at within the last 30 days.
-- ---------------------------------------------------------------------
create or replace function public.admin_user_stats()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  return json_build_object(
    'total_users', (select count(*) from profiles where status <> 'deleted'),
    'active_users', (select count(*) from profiles where last_active_at > now() - interval '30 days' and status = 'active'),
    'inactive_users', (select count(*) from profiles where last_active_at <= now() - interval '30 days' or status <> 'active'),
    'new_today', (select count(*) from profiles where created_at >= date_trunc('day', now())),
    'new_this_week', (select count(*) from profiles where created_at >= date_trunc('week', now())),
    'new_this_month', (select count(*) from profiles where created_at >= date_trunc('month', now())),
    'family_owners', (select count(distinct owner_id) from workspaces where type = 'family' and status = 'active'),
    'family_members', (select count(*) from workspace_members m join workspaces w on w.id = m.workspace_id
                       where w.type = 'family' and m.role <> 'owner' and m.status = 'active'),
    'personal_workspaces', (select count(*) from workspaces where type = 'personal'),
    'family_workspaces', (select count(*) from workspaces where type = 'family' and status = 'active')
  );
end $$;

-- Grants: RPCs callable by signed-in users only
revoke execute on all functions in schema public from anon;
grant execute on all functions in schema public to authenticated;

