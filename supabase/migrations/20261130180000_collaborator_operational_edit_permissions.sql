-- Collaborators can update operational project data only.
-- Row-level policies allow access to all projects; this trigger enforces column-level
-- restrictions because Postgres table grants are shared by the authenticated role.

create or replace function public.guard_collaborator_operational_write()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_role text;
  v_allowed text[];
  v_new jsonb;
  v_old jsonb;
begin
  v_role := public.current_profile_role();
  if v_role is distinct from 'collaborator' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;

  v_new := to_jsonb(new);

  if tg_op = 'INSERT' then
    if tg_table_name <> 'projeto_registos' then
      raise exception 'Colaboradores não podem criar registos nesta tabela.'
        using errcode = '42501';
    end if;

    v_allowed := array[
      'id','created_at','projeto_id','data_registo','tipo_comunicacao',
      'assunto','atribuido_a','responsavel_equipa',
      'resolucao_observacoes','data_resolucao','estado_pe'
    ];

    if jsonb_strip_nulls(v_new - v_allowed) <> '{}'::jsonb then
      raise exception 'Colaboradores só podem criar comunicações e atualizações operacionais.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    raise exception 'Colaboradores não podem eliminar registos.'
      using errcode = '42501';
  end if;

  v_old := to_jsonb(old);

  case tg_table_name
    when 'projetos' then
      v_allowed := array['fase_atual','estado','data_inicio','data_fim','updated_at'];
    when 'projeto_prazos' then
      v_allowed := array[
        'data_inicio','data_fim','prazo_real_dias','prorrogacao_dias',
        'tecnico_responsavel'
      ];
    when 'projeto_especialidades' then
      v_allowed := array[
        'data_inicio','data_fim','tecnico_responsavel','notas','estado'
      ];
    when 'projeto_aprovacoes' then
      v_allowed := array[
        'estado','data_submissao','data_aprovacao','notas'
      ];
    when 'projeto_registos' then
      v_allowed := array[
        'data_registo','tipo_comunicacao','assunto','atribuido_a',
        'responsavel_equipa','resolucao_observacoes','data_resolucao','estado_pe'
      ];
    else
      raise exception 'Tabela não autorizada para edição por Colaboradores.'
        using errcode = '42501';
  end case;

  if (v_new - v_allowed) is distinct from (v_old - v_allowed) then
    raise exception 'Colaboradores só podem alterar os campos operacionais autorizados.'
      using errcode = '42501';
  end if;

  return new;
end;
$function$;

revoke all on function public.guard_collaborator_operational_write() from public, anon;
grant execute on function public.guard_collaborator_operational_write() to authenticated, service_role;

drop trigger if exists guard_collaborator_project_updates on public.projetos;
create trigger guard_collaborator_project_updates
before update on public.projetos
for each row execute function public.guard_collaborator_operational_write();

drop trigger if exists guard_collaborator_deadline_updates on public.projeto_prazos;
create trigger guard_collaborator_deadline_updates
before update on public.projeto_prazos
for each row execute function public.guard_collaborator_operational_write();

drop trigger if exists guard_collaborator_specialty_updates on public.projeto_especialidades;
create trigger guard_collaborator_specialty_updates
before update on public.projeto_especialidades
for each row execute function public.guard_collaborator_operational_write();

drop trigger if exists guard_collaborator_approval_updates on public.projeto_aprovacoes;
create trigger guard_collaborator_approval_updates
before update on public.projeto_aprovacoes
for each row execute function public.guard_collaborator_operational_write();

drop trigger if exists guard_collaborator_communication_writes on public.projeto_registos;
create trigger guard_collaborator_communication_writes
before insert or update or delete on public.projeto_registos
for each row execute function public.guard_collaborator_operational_write();

-- Collaborators may update operational fields on every project.
drop policy if exists projetos_update_accessible on public.projetos;
create policy projetos_update_accessible
  on public.projetos for update to authenticated
  using (
    public.current_profile_role() in ('administrator','manager','collaborator')
    and public.has_project_read_access(id)
  )
  with check (
    public.current_profile_role() in ('administrator','manager','collaborator')
    and public.has_project_read_access(id)
  );

-- Deadline, specialty and approval structure remains manager/admin controlled.
drop policy if exists projeto_prazos_update_accessible on public.projeto_prazos;
create policy projeto_prazos_update_accessible
  on public.projeto_prazos for update to authenticated
  using (public.current_profile_role() in ('administrator','manager') or public.has_project_read_access(projeto_id))
  with check (public.current_profile_role() in ('administrator','manager') or public.has_project_read_access(projeto_id));

drop policy if exists projeto_especialidades_update_accessible on public.projeto_especialidades;
create policy projeto_especialidades_update_accessible
  on public.projeto_especialidades for update to authenticated
  using (public.current_profile_role() in ('administrator','manager') or public.has_project_read_access(projeto_id))
  with check (public.current_profile_role() in ('administrator','manager') or public.has_project_read_access(projeto_id));

drop policy if exists projeto_aprovacoes_update_accessible on public.projeto_aprovacoes;
create policy projeto_aprovacoes_update_accessible
  on public.projeto_aprovacoes for update to authenticated
  using (public.current_profile_role() in ('administrator','manager') or public.has_project_read_access(projeto_id))
  with check (public.current_profile_role() in ('administrator','manager') or public.has_project_read_access(projeto_id));

drop policy if exists projeto_registos_update_accessible on public.projeto_registos;
create policy projeto_registos_update_accessible
  on public.projeto_registos for update to authenticated
  using (public.current_profile_role() in ('administrator','manager','collaborator') and public.has_project_read_access(projeto_id))
  with check (public.current_profile_role() in ('administrator','manager','collaborator') and public.has_project_read_access(projeto_id));

-- Only Managers and Administrators may create/delete structural child rows.
drop policy if exists projeto_prazos_insert_accessible on public.projeto_prazos;
create policy projeto_prazos_insert_managers
  on public.projeto_prazos for insert to authenticated
  with check (public.current_profile_role() in ('administrator','manager'));
drop policy if exists projeto_prazos_delete_accessible on public.projeto_prazos;
create policy projeto_prazos_delete_managers
  on public.projeto_prazos for delete to authenticated
  using (public.current_profile_role() in ('administrator','manager'));

drop policy if exists projeto_especialidades_insert_accessible on public.projeto_especialidades;
create policy projeto_especialidades_insert_managers
  on public.projeto_especialidades for insert to authenticated
  with check (public.current_profile_role() in ('administrator','manager'));
drop policy if exists projeto_especialidades_delete_accessible on public.projeto_especialidades;
create policy projeto_especialidades_delete_managers
  on public.projeto_especialidades for delete to authenticated
  using (public.current_profile_role() in ('administrator','manager'));

drop policy if exists projeto_aprovacoes_insert_accessible on public.projeto_aprovacoes;
create policy projeto_aprovacoes_insert_managers
  on public.projeto_aprovacoes for insert to authenticated
  with check (public.current_profile_role() in ('administrator','manager'));
drop policy if exists projeto_aprovacoes_delete_accessible on public.projeto_aprovacoes;
create policy projeto_aprovacoes_delete_managers
  on public.projeto_aprovacoes for delete to authenticated
  using (public.current_profile_role() in ('administrator','manager'));

drop policy if exists projeto_registos_insert_accessible on public.projeto_registos;
create policy projeto_registos_insert_operational
  on public.projeto_registos for insert to authenticated
  with check (
    public.current_profile_role() in ('administrator','manager','collaborator')
    and public.has_project_read_access(projeto_id)
  );
drop policy if exists projeto_registos_delete_accessible on public.projeto_registos;
create policy projeto_registos_delete_managers
  on public.projeto_registos for delete to authenticated
  using (public.current_profile_role() in ('administrator','manager'));

-- Collaborators may consult names to assign operational responsibility, but cannot
-- manage the team directory.
drop policy if exists equipa_select_managers on public.equipa;
create policy equipa_select_project_roles
  on public.equipa for select to authenticated
  using (public.current_profile_role() in ('administrator','manager','collaborator'));
