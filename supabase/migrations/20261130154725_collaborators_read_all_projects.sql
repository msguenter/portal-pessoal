-- Collaborators can read every project, while write access remains unchanged.
-- Until field-level operational permissions are explicitly defined, collaborators
-- remain unable to mutate project records. Administrators and Managers retain
-- their existing full project access.

create or replace function public.has_project_read_access(p_project_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $function$
  select
    public.current_profile_role() in ('administrator', 'manager', 'collaborator')
    and exists (
      select 1
      from public.projetos as p
      where p.id = p_project_id
    );
$function$;

revoke all on function public.has_project_read_access(uuid) from public, anon;
grant execute on function public.has_project_read_access(uuid) to authenticated, service_role;

-- Project visibility for all active portal profiles.
drop policy if exists projetos_select_accessible on public.projetos;
create policy projetos_select_all_active
  on public.projetos for select to authenticated
  using (public.current_profile_role() in ('administrator', 'manager', 'collaborator'));

-- Read access to project operational sections. Existing write policies continue
-- to use has_project_access(), so this change does not broaden write privileges.
drop policy if exists projeto_prazos_select_accessible on public.projeto_prazos;
create policy projeto_prazos_select_all_active
  on public.projeto_prazos for select to authenticated
  using (public.has_project_read_access(projeto_id));

drop policy if exists projeto_especialidades_select_accessible on public.projeto_especialidades;
create policy projeto_especialidades_select_all_active
  on public.projeto_especialidades for select to authenticated
  using (public.has_project_read_access(projeto_id));

drop policy if exists projeto_registos_select_accessible on public.projeto_registos;
create policy projeto_registos_select_all_active
  on public.projeto_registos for select to authenticated
  using (public.has_project_read_access(projeto_id));

drop policy if exists projeto_aprovacoes_select_accessible on public.projeto_aprovacoes;
create policy projeto_aprovacoes_select_all_active
  on public.projeto_aprovacoes for select to authenticated
  using (public.has_project_read_access(projeto_id));

-- Requester details are visible when linked to any project visible to the user.
drop policy if exists requerentes_select_accessible on public.requerentes;
create policy requerentes_select_all_active
  on public.requerentes for select to authenticated
  using (
    public.current_profile_role() in ('administrator', 'manager', 'collaborator')
    and exists (
      select 1
      from public.projetos as p
      where p.requerente_id = requerentes.id
    )
  );
