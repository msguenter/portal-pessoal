-- Make role lookup independent from profiles SELECT RLS while preserving
-- the active-user and role checks used by table policies.
create or replace function public.current_profile_role()
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select p.role
  from public.profiles as p
  where p.id = (select auth.uid())
    and p.is_active = true
  limit 1;
$function$;

revoke all on function public.current_profile_role() from public;
grant execute on function public.current_profile_role() to authenticated;
