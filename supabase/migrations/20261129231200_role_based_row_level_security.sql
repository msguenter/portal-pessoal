-- Replace legacy public/anon access with role- and project-scoped RLS.
-- All helper functions are SECURITY INVOKER and can only evaluate the caller's own
-- profile, assignments and module grants.

create or replace function public.current_profile_role()
returns text
language sql
stable
security invoker
set search_path = ''
as $function$
  select p.role
  from public.profiles as p
  where p.id = (select auth.uid())
    and p.is_active = true
  limit 1;
$function$;

create or replace function public.has_project_access(p_project_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $function$
  select
    public.current_profile_role() in ('administrator', 'manager')
    or exists (
      select 1
      from public.projeto_utilizadores as pu
      where pu.projeto_id = p_project_id
        and pu.user_id = (select auth.uid())
    );
$function$;

create or replace function public.has_module_access(p_module_key text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $function$
  select
    public.current_profile_role() = 'administrator'
    or (
      public.current_profile_role() = 'manager'
      and exists (
        select 1
        from public.user_module_permissions as ump
        where ump.user_id = (select auth.uid())
          and ump.module_key = p_module_key
      )
    );
$function$;

revoke all on function public.current_profile_role() from public, anon;
revoke all on function public.has_project_access(uuid) from public, anon;
revoke all on function public.has_module_access(text) from public, anon;
grant execute on function public.current_profile_role() to authenticated, service_role;
grant execute on function public.has_project_access(uuid) to authenticated, service_role;
grant execute on function public.has_module_access(text) to authenticated, service_role;

-- Remove every legacy permissive policy.
-- Production had four legacy policies with table-specific names. Remove these
-- aliases as well so no permissive ALL policy survives the role-based model.
drop policy if exists "Acesso total projeto_aprovacoes" on public.projeto_aprovacoes;
drop policy if exists "Acesso total projeto_especialidades" on public.projeto_especialidades;
drop policy if exists "Acesso total projeto_prazos" on public.projeto_prazos;
drop policy if exists "Acesso total projeto_registos" on public.projeto_registos;

drop policy if exists "Acesso total equipa" on public.equipa;
drop policy if exists "Acesso total anon inv_ativos" on public.investimentos_br_ativos;
drop policy if exists "Acesso total anon inv_terceiros" on public.investimentos_br_terceiros;
drop policy if exists "Acesso total anon obra" on public.obra_fluxo_caixa;
drop policy if exists "Acesso total aprovacoes" on public.projeto_aprovacoes;
drop policy if exists "Acesso total especialidades" on public.projeto_especialidades;
drop policy if exists "Acesso total prazos" on public.projeto_prazos;
drop policy if exists "Acesso total registos" on public.projeto_registos;
drop policy if exists "Acesso total projetos" on public.projetos;
drop policy if exists "Acesso total requerentes" on public.requerentes;
drop policy if exists "Acesso total anon" on public.saude_registros;
drop policy if exists "Allow public read and write access on saude_registros" on public.saude_registros;

-- Replace the initial narrow policies with the complete policy set.
drop policy if exists profiles_select_self on public.profiles;
drop policy if exists projeto_utilizadores_select_self on public.projeto_utilizadores;
drop policy if exists projeto_utilizadores_select_visible on public.projeto_utilizadores;
drop policy if exists projeto_utilizadores_insert_managers on public.projeto_utilizadores;
drop policy if exists projeto_utilizadores_delete_managers on public.projeto_utilizadores;

-- Remove anonymous and PUBLIC table privileges from the exposed schema.
revoke all privileges on all tables in schema public from anon, public;

-- Grant only the operations needed by the application. RLS below decides which rows
-- each authenticated user may access.
grant select on public.profiles to authenticated;
grant select on public.user_module_permissions to authenticated;
grant select on public.audit_logs to authenticated;
grant select, update (read_at) on public.notifications to authenticated;

grant select, insert, delete on public.projeto_utilizadores to authenticated;
grant select, insert, update, delete on
  public.projetos,
  public.projeto_prazos,
  public.projeto_especialidades,
  public.projeto_registos,
  public.projeto_aprovacoes,
  public.requerentes,
  public.equipa,
  public.saude_registros,
  public.obra_fluxo_caixa,
  public.investimentos_br_ativos,
  public.investimentos_br_terceiros
to authenticated;

-- Identity and membership data.
create policy profiles_select_self
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy user_module_permissions_select_self
  on public.user_module_permissions for select to authenticated
  using ((select auth.uid()) = user_id);

create policy projeto_utilizadores_select_visible
  on public.projeto_utilizadores for select to authenticated
  using (
    user_id = (select auth.uid())
    or public.current_profile_role() in ('administrator', 'manager')
  );

create policy projeto_utilizadores_insert_managers
  on public.projeto_utilizadores for insert to authenticated
  with check (public.current_profile_role() in ('administrator', 'manager'));

create policy projeto_utilizadores_delete_managers
  on public.projeto_utilizadores for delete to authenticated
  using (public.current_profile_role() in ('administrator', 'manager'));

-- Projects: Administrators and Managers see/manage all projects. Collaborators can
-- read and edit only assigned projects; they cannot create or delete projects.
create policy projetos_select_accessible
  on public.projetos for select to authenticated
  using (public.has_project_access(id));

create policy projetos_insert_managers
  on public.projetos for insert to authenticated
  with check (public.current_profile_role() in ('administrator', 'manager'));

create policy projetos_update_accessible
  on public.projetos for update to authenticated
  using (public.has_project_access(id))
  with check (public.has_project_access(id));

create policy projetos_delete_managers
  on public.projetos for delete to authenticated
  using (public.current_profile_role() in ('administrator', 'manager'));

-- Child records inherit the same project access as the parent project.
create policy projeto_prazos_select_accessible
  on public.projeto_prazos for select to authenticated
  using (public.has_project_access(projeto_id));
create policy projeto_prazos_insert_accessible
  on public.projeto_prazos for insert to authenticated
  with check (public.has_project_access(projeto_id));
create policy projeto_prazos_update_accessible
  on public.projeto_prazos for update to authenticated
  using (public.has_project_access(projeto_id))
  with check (public.has_project_access(projeto_id));
create policy projeto_prazos_delete_accessible
  on public.projeto_prazos for delete to authenticated
  using (public.has_project_access(projeto_id));

create policy projeto_especialidades_select_accessible
  on public.projeto_especialidades for select to authenticated
  using (public.has_project_access(projeto_id));
create policy projeto_especialidades_insert_accessible
  on public.projeto_especialidades for insert to authenticated
  with check (public.has_project_access(projeto_id));
create policy projeto_especialidades_update_accessible
  on public.projeto_especialidades for update to authenticated
  using (public.has_project_access(projeto_id))
  with check (public.has_project_access(projeto_id));
create policy projeto_especialidades_delete_accessible
  on public.projeto_especialidades for delete to authenticated
  using (public.has_project_access(projeto_id));

create policy projeto_registos_select_accessible
  on public.projeto_registos for select to authenticated
  using (public.has_project_access(projeto_id));
create policy projeto_registos_insert_accessible
  on public.projeto_registos for insert to authenticated
  with check (public.has_project_access(projeto_id));
create policy projeto_registos_update_accessible
  on public.projeto_registos for update to authenticated
  using (public.has_project_access(projeto_id))
  with check (public.has_project_access(projeto_id));
create policy projeto_registos_delete_accessible
  on public.projeto_registos for delete to authenticated
  using (public.has_project_access(projeto_id));

create policy projeto_aprovacoes_select_accessible
  on public.projeto_aprovacoes for select to authenticated
  using (public.has_project_access(projeto_id));
create policy projeto_aprovacoes_insert_accessible
  on public.projeto_aprovacoes for insert to authenticated
  with check (public.has_project_access(projeto_id));
create policy projeto_aprovacoes_update_accessible
  on public.projeto_aprovacoes for update to authenticated
  using (public.has_project_access(projeto_id))
  with check (public.has_project_access(projeto_id));
create policy projeto_aprovacoes_delete_accessible
  on public.projeto_aprovacoes for delete to authenticated
  using (public.has_project_access(projeto_id));

-- Requesters are visible/editable to users who can access at least one linked project.
create policy requerentes_select_accessible
  on public.requerentes for select to authenticated
  using (
    public.current_profile_role() in ('administrator', 'manager')
    or exists (
      select 1 from public.projetos p
      where p.requerente_id = requerentes.id
        and public.has_project_access(p.id)
    )
  );

create policy requerentes_insert_managers
  on public.requerentes for insert to authenticated
  with check (public.current_profile_role() in ('administrator', 'manager'));

create policy requerentes_update_accessible
  on public.requerentes for update to authenticated
  using (
    public.current_profile_role() in ('administrator', 'manager')
    or exists (
      select 1 from public.projetos p
      where p.requerente_id = requerentes.id
        and public.has_project_access(p.id)
    )
  )
  with check (
    public.current_profile_role() in ('administrator', 'manager')
    or exists (
      select 1 from public.projetos p
      where p.requerente_id = requerentes.id
        and public.has_project_access(p.id)
    )
  );

create policy requerentes_delete_managers
  on public.requerentes for delete to authenticated
  using (public.current_profile_role() in ('administrator', 'manager'));

-- Legacy team directory: Administrators manage it; Managers may consult it for
-- project work. Collaborators do not receive a global team directory.
create policy equipa_select_managers
  on public.equipa for select to authenticated
  using (public.current_profile_role() in ('administrator', 'manager'));
create policy equipa_insert_admin
  on public.equipa for insert to authenticated
  with check (public.current_profile_role() = 'administrator');
create policy equipa_update_admin
  on public.equipa for update to authenticated
  using (public.current_profile_role() = 'administrator')
  with check (public.current_profile_role() = 'administrator');
create policy equipa_delete_admin
  on public.equipa for delete to authenticated
  using (public.current_profile_role() = 'administrator');

-- Additional modules are granted individually to Managers. Administrators have all.
create policy saude_registros_all_authorized
  on public.saude_registros for all to authenticated
  using (public.has_module_access('saude'))
  with check (public.has_module_access('saude'));

create policy obra_fluxo_caixa_all_authorized
  on public.obra_fluxo_caixa for all to authenticated
  using (public.has_module_access('obra'))
  with check (public.has_module_access('obra'));

create policy investimentos_br_ativos_all_authorized
  on public.investimentos_br_ativos for all to authenticated
  using (public.has_module_access('investimentos_br'))
  with check (public.has_module_access('investimentos_br'));

create policy investimentos_br_terceiros_all_authorized
  on public.investimentos_br_terceiros for all to authenticated
  using (public.has_module_access('investimentos_br'))
  with check (public.has_module_access('investimentos_br'));

-- Notifications belong to their recipient. The client can only mark them read.
create policy notifications_select_own
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy notifications_update_own
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Audit history is readable only by Administrators. No client mutation is granted.
create policy audit_logs_select_admin
  on public.audit_logs for select to authenticated
  using (public.current_profile_role() = 'administrator');
