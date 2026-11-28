# Supabase database workflow

## Projects

| Environment | Supabase project | Git branch / Vercel target |
|---|---|---|
| Development (expected mapping) | `portal-pessoal-dev` (`msuafsgrfxtmgvynsfrf`) | `dev` / Preview |
| Production (expected mapping) | `portal-pessoal-prod` (`lsdphztpyafolqleujdl`) | `main` / Production |

Preview deployments must use the Dev project URL and public anon key. Production deployments must use the Prod project URL and public anon key. Never put a service-role key or Supabase secret key in a `NEXT_PUBLIC_*` variable.

## Migration workflow

1. Make schema changes in Dev first.
2. Create a migration file in `supabase/migrations` and review the SQL.
3. Apply and test it in Dev.
4. Promote the same migration to Production after validation.
5. Keep the migration file in GitHub; do not make untracked manual schema changes.

This repository's migration history was incomplete before 2026-11-28: most existing tables predate versioned migrations. The files currently present restore the recorded health-table migration and capture the schema reconciliation / foreign-key indexes performed on 2026-11-28. A complete empty-database baseline for every legacy table, policy, grant and trigger is still a separate task; do not assume these two files alone can bootstrap a brand-new database.

## Supabase CLI

The Supabase CLI v3 changed defaults: database commands target the local stack unless `--remote` is supplied, and hosted mutations require `--yes`.

Example after linking the intended project:

```bash
npx supabase link --project-ref <project-ref>
npx supabase migration list --remote
npx supabase db push --remote --yes
```

Always verify the target project before running a hosted command. Use the Dev ref for development and the Prod ref only for the production promotion.

## Current migration set

- `20261124104406_create_saude_registros_table.sql`
- `20261128213112_reconcile_legacy_schema_and_index_foreign_keys.sql`
