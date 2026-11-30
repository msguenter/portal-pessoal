-- Requester identity/contact details are structural and remain Manager/Admin only.
-- This explicitly overrides the legacy project-membership condition, which must not
-- grant Collaborators write access after the read-all-projects model was introduced.

drop policy if exists requerentes_update_accessible on public.requerentes;

create policy requerentes_update_managers
  on public.requerentes for update to authenticated
  using (public.current_profile_role() in ('administrator','manager'))
  with check (public.current_profile_role() in ('administrator','manager'));
