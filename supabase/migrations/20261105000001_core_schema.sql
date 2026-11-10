-- =====================================================================
-- Gigan Finance — Core administrative schema
-- PRIVACY RULE: this database must NEVER contain financial data
-- (amounts, balances, transactions, savings, goals, receipt contents).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- profiles: biodata, 1:1 with auth.users
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  address text not null check (char_length(address) between 5 and 500),
  email text,
  google_email text,
  status text not null default 'active' check (status in ('active', 'inactive', 'suspended', 'deleted')),
  terms_accepted_at timestamptz,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- workspaces: personal or family containers
-- ---------------------------------------------------------------------
create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  type text not null check (type in ('personal', 'family')),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workspaces_owner_idx on public.workspaces (owner_id);
-- exactly one personal workspace per user
create unique index workspaces_one_personal_per_user on public.workspaces (owner_id) where type = 'personal';

-- ---------------------------------------------------------------------
-- workspace_members
-- ---------------------------------------------------------------------
create table public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  status text not null default 'active' check (status in ('active', 'inactive', 'left', 'removed')),
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

-- ---------------------------------------------------------------------
-- invitations (code stored only as sha256 hash)
-- ---------------------------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  invitation_code_hash text not null unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null,
  max_uses int not null default 5 check (max_uses between 1 and 50),
  used_count int not null default 0,
  requires_approval boolean not null default true,
  status text not null default 'active' check (status in ('active', 'revoked', 'expired', 'exhausted')),
  created_at timestamptz not null default now()
);
create index invitations_workspace_idx on public.invitations (workspace_id);

-- ---------------------------------------------------------------------
-- join_requests (owner approval flow)
-- ---------------------------------------------------------------------
create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  invitation_id uuid references public.invitations (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index join_requests_one_pending on public.join_requests (workspace_id, user_id) where status = 'pending';

-- ---------------------------------------------------------------------
-- workspace_data_sources: which spreadsheet backs a workspace.
-- Knowing the ID grants NO access; Google permissions are enforced by Google.
-- ---------------------------------------------------------------------
create table public.workspace_data_sources (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  provider text not null default 'google_sheets' check (provider in ('google_sheets')),
  spreadsheet_id text not null,
  drive_folder_id text,
  owner_google_email text,
  connected_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- user_devices
-- ---------------------------------------------------------------------
create table public.user_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  device_identifier text not null,
  device_name text,
  platform text not null check (platform in ('android', 'ios', 'web')),
  app_version text,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, device_identifier)
);

-- ---------------------------------------------------------------------
-- activity_logs (administrative only, never financial)
-- ---------------------------------------------------------------------
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  workspace_id uuid references public.workspaces (id) on delete set null,
  activity_type text not null,
  description text,
  created_at timestamptz not null default now()
);
create index activity_logs_user_idx on public.activity_logs (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- app_versions / app_settings
-- ---------------------------------------------------------------------
create table public.app_versions (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('android', 'ios')),
  latest_version text not null,
  minimum_supported_version text not null,
  release_notes text,
  release_date date default current_date,
  update_url text,
  update_type text not null default 'optional' check (update_type in ('optional', 'mandatory')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index app_versions_one_active_per_platform on public.app_versions (platform) where is_active;

create table public.app_settings (
  id uuid primary key default gen_random_uuid(),
  setting_key text not null unique,
  setting_value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- admin_users: developers allowed to read aggregate statistics
-- ---------------------------------------------------------------------
create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger workspaces_touch before update on public.workspaces for each row execute function public.touch_updated_at();
create trigger members_touch before update on public.workspace_members for each row execute function public.touch_updated_at();
create trigger sources_touch before update on public.workspace_data_sources for each row execute function public.touch_updated_at();
create trigger versions_touch before update on public.app_versions for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.app_settings for each row execute function public.touch_updated_at();

