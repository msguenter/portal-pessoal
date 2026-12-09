-- Replace the broad FOR ALL policy with operation-specific policies.
-- Preserve manager/admin CRUD and SELECT for all three project roles.
drop policy if exists projeto_contactos_externos_manage
  on public.projeto_contactos_externos;

drop policy if exists projeto_contactos_externos_select
  on public.projeto_contactos_externos;

create policy projeto_contactos_externos_select
  on public.projeto_contactos_externos
  for select
  to authenticated
  using (current_profile_role() = any (array['administrator','manager','collaborator']));

create policy projeto_contactos_externos_insert
  on public.projeto_contactos_externos
  for insert
  to authenticated
  with check (current_profile_role() = any (array['administrator','manager']));

create policy projeto_contactos_externos_update
  on public.projeto_contactos_externos
  for update
  to authenticated
  using (current_profile_role() = any (array['administrator','manager']))
  with check (current_profile_role() = any (array['administrator','manager']));

create policy projeto_contactos_externos_delete
  on public.projeto_contactos_externos
  for delete
  to authenticated
  using (current_profile_role() = any (array['administrator','manager']));
