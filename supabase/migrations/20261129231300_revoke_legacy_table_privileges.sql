-- Remove legacy broad grants from authenticated, including TRUNCATE, TRIGGER
-- and REFERENCES, then restore only the explicitly required operations.

revoke all privileges on all tables in schema public from authenticated;

grant select on public.profiles to authenticated;
grant select on public.user_module_permissions to authenticated;
grant select on public.audit_logs to authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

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
