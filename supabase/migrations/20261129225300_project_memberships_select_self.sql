grant select on table public.projeto_utilizadores to authenticated;

drop policy if exists projeto_utilizadores_select_self on public.projeto_utilizadores;
create policy projeto_utilizadores_select_self
  on public.projeto_utilizadores
  for select
  to authenticated
  using ((select auth.uid()) = user_id);
