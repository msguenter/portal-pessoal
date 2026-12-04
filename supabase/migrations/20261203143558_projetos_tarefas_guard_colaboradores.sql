-- Preserve the collaborator column-level write policy for newly introduced tasks.
create or replace function public.guard_collaborator_operational_write()
returns trigger language plpgsql security invoker set search_path = ''
as $function$
declare v_role text; v_allowed text[]; v_new jsonb; v_old jsonb;
begin
  v_role := public.current_profile_role();
  if v_role is distinct from 'collaborator' then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  v_new := to_jsonb(new);
  if tg_op = 'INSERT' then
    if tg_table_name <> 'projeto_registos' then
      raise exception 'Colaboradores não podem criar registos nesta tabela.' using errcode = '42501';
    end if;
    v_allowed := array['id','created_at','projeto_id','data_registo','tipo_comunicacao','assunto','atribuido_a','responsavel_equipa','resolucao_observacoes','data_resolucao','estado_pe'];
    if jsonb_strip_nulls(v_new - v_allowed) <> '{}'::jsonb then
      raise exception 'Colaboradores só podem criar comunicações e atualizações operacionais.' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    raise exception 'Colaboradores não podem eliminar registos.' using errcode = '42501';
  end if;
  v_old := to_jsonb(old);
  case tg_table_name
    when 'projetos' then v_allowed := array['fase_atual','estado','data_inicio','data_fim','updated_at'];
    when 'projeto_prazos' then v_allowed := array['data_inicio','data_fim','prazo_real_dias','prorrogacao_dias','tecnico_responsavel'];
    when 'projeto_especialidades' then v_allowed := array['data_inicio','data_fim','tecnico_responsavel','notas','estado'];
    when 'projeto_aprovacoes' then v_allowed := array['estado','data_submissao','data_aprovacao','notas'];
    when 'projeto_tarefas' then v_allowed := array['estado','data_inicio','data_fim','updated_at'];
    when 'projeto_registos' then v_allowed := array['data_registo','tipo_comunicacao','assunto','atribuido_a','responsavel_equipa','resolucao_observacoes','data_resolucao','estado_pe'];
    else raise exception 'Tabela não autorizada para edição por Colaboradores.' using errcode = '42501';
  end case;
  if (v_new - v_allowed) is distinct from (v_old - v_allowed) then
    raise exception 'Colaboradores só podem alterar os campos operacionais autorizados.' using errcode = '42501';
  end if;
  return new;
end;
$function$;
revoke all on function public.guard_collaborator_operational_write() from public, anon;
grant execute on function public.guard_collaborator_operational_write() to authenticated, service_role;
drop trigger if exists guard_collaborator_task_updates on public.projeto_tarefas;
create trigger guard_collaborator_task_updates before update on public.projeto_tarefas
for each row execute function public.guard_collaborator_operational_write();
