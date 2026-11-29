-- Security foundation: authenticated profiles, project assignments, module grants,
-- audit history and in-app notifications.
--
-- These tables are intentionally not exposed to anon/authenticated yet.
-- Access will be enabled only alongside the corresponding server-side authorization
-- and tested RLS policies. Existing legacy table policies are deliberately untouched.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  role text not null default 'collaborator'
    check (role in ('administrator', 'manager', 'collaborator')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Application profile linked one-to-one to Supabase Auth. Role and active status are server-managed.';

create table if not exists public.user_module_permissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  module_key text not null
    check (module_key in ('saude', 'obra', 'investimentos_br', 'financas', 'planos', 'viagens')),
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint user_module_permissions_user_module_key unique (user_id, module_key)
);

comment on table public.user_module_permissions is
  'Explicit full-module grants for Managers. Projects access is controlled separately by role and assignment.';

create table if not exists public.projeto_utilizadores (
  projeto_id uuid not null references public.projetos (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (projeto_id, user_id)
);

comment on table public.projeto_utilizadores is
  'Project membership. Multiple Managers and Collaborators may be assigned to each project.';

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users (id) on delete set null,
  actor_email_snapshot text,
  actor_name_snapshot text,
  action text not null,
  entity_type text not null,
  entity_id text,
  old_data jsonb,
  new_data jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

comment on table public.audit_logs is
  'Append-only application audit history. Access is reserved for trusted server-side operations and Administrators.';

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  notification_type text not null,
  title text not null,
  body text,
  href text,
  metadata jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

comment on table public.notifications is
  'In-portal notifications for an individual user.';

create index if not exists user_module_permissions_user_id_idx
  on public.user_module_permissions (user_id);
create index if not exists projeto_utilizadores_user_id_idx
  on public.projeto_utilizadores (user_id);
create index if not exists audit_logs_actor_created_at_idx
  on public.audit_logs (actor_user_id, created_at desc);
create index if not exists audit_logs_entity_idx
  on public.audit_logs (entity_type, entity_id);
create index if not exists notifications_user_created_at_idx
  on public.notifications (user_id, created_at desc);
create index if not exists notifications_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;

alter table public.profiles enable row level security;
alter table public.user_module_permissions enable row level security;
alter table public.projeto_utilizadores enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;

-- No client role receives access until authenticated policies are implemented.
revoke all on table
  public.profiles,
  public.user_module_permissions,
  public.projeto_utilizadores,
  public.audit_logs,
  public.notifications
from anon, authenticated;

grant all on table
  public.profiles,
  public.user_module_permissions,
  public.projeto_utilizadores,
  public.audit_logs,
  public.notifications
to service_role;

grant usage, select on sequence public.audit_logs_id_seq to service_role;
