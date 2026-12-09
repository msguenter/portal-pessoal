-- Managers must be able to see all requerentes so INSERT ... ON CONFLICT
-- can resolve an existing NIF and evaluate the UPDATE policy.
-- Collaborators remain limited to requerentes linked to visible projects.
drop policy if exists requerentes_select_all_active on public.requerentes;

create policy requerentes_select_all_active
on public.requerentes
for select
to authenticated
using (
  public.current_profile_role() = any (array['administrator'::text, 'manager'::text])
  or (
    public.current_profile_role() = 'collaborator'
    and exists (
      select 1
      from public.projetos p
      where p.requerente_id = requerentes.id
    )
  )
);
