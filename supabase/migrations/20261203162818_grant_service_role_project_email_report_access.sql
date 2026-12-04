-- Server-side ARCOS email reports use the Supabase service role.
-- service_role bypasses RLS, but still needs explicit SQL table privileges.
grant select on
  public.equipa,
  public.projetos,
  public.projeto_prazos,
  public.projeto_especialidades,
  public.projeto_aprovacoes,
  public.projeto_tarefas,
  public.projeto_registos,
  public.projeto_contactos_externos
to service_role;

-- The authenticated Admin/Manager preference endpoint updates only these flags.
grant update (enviar_mail_diario, enviar_mail_avulso)
on public.equipa, public.projeto_contactos_externos
to service_role;