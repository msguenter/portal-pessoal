-- Tighten defaults for objects created by the postgres migration owner.
-- Supabase-managed defaults owned by supabase_admin are platform-controlled and
-- are not alterable by this project's SQL role.
alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
