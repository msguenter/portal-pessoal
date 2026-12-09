-- Performance and policy cleanup for Dev.
-- Preserve the existing access model while avoiding missing FK indexes.
create index if not exists idx_projeto_bloqueios_decisoes_criado_por
  on public.projeto_bloqueios_decisoes (criado_por);

create index if not exists idx_projeto_utilizadores_assigned_by
  on public.projeto_utilizadores (assigned_by);

create index if not exists idx_user_module_permissions_granted_by
  on public.user_module_permissions (granted_by);

drop policy if exists projeto_contactos_externos_select
  on public.projeto_contactos_externos;

create policy projeto_contactos_externos_select
  on public.projeto_contactos_externos
  for select
  to authenticated
  using (current_profile_role() = 'collaborator');
