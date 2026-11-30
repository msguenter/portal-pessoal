# Portal Pessoal

Aplicação pessoal para organizar projetos, finanças, saúde, investimentos e planos.

## Stack

- Next.js 16 (App Router), React 19 e TypeScript
- Tailwind CSS 4
- Supabase (PostgreSQL e Data API)
- Recharts para gráficos
- Resend para envio de emails
- Deploy na Vercel, com GitHub como repositório

## Módulos

- Saúde
- Obra / Apartamento
- Investimentos Brasil
- Projetos
- Finanças (em desenvolvimento)
- Planos (planeado)

## Ambientes

| Ambiente | Git | Vercel | Supabase |
|---|---|---|---|
| Desenvolvimento (mapeamento esperado) | `dev` | Preview | `portal-pessoal-dev` |
| Produção (mapeamento esperado) | `main` | Production | `portal-pessoal-prod` |

A branch `dev` deve ser usada para desenvolver e validar alterações. Só depois de testar é que as alterações devem ser promovidas para `main` e Production.

Confirma no painel da Vercel que as variáveis `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` de Preview apontam para o projeto Dev e as de Production para o projeto Prod. Os valores não devem ser copiados para o repositório.

## Segurança

Consulta [SECURITY.md](SECURITY.md) para conhecer os perfis de acesso, as permissões por módulo, os controlos de RLS e os pontos de segurança ainda por concluir.

## Desenvolvimento local

Requisitos: Node.js e npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Preenche o `.env.local` com os valores do ambiente de desenvolvimento. O ficheiro contém credenciais e não deve ser commitado.

## Variáveis de ambiente

Consulta [`.env.example`](.env.example) para a lista de nomes esperados:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `RESEND_API_KEY`
- `RESEND_FROM_EMAIL`
- `CRON_SECRET`
- `NEXT_PUBLIC_APP_URL`

As variáveis com prefixo `NEXT_PUBLIC_` são incluídas no bundle do browser. Nunca coloques nelas service-role keys, secret keys ou outros segredos. `RESEND_API_KEY` e `CRON_SECRET` são exclusivamente server-side.

## Base de dados e migrações

As migrações SQL versionadas estão em [`supabase/migrations`](supabase/migrations/). O processo e as limitações da migração inicial estão documentados em [`supabase/README.md`](supabase/README.md).

Regra: alterar primeiro Dev, validar a aplicação e só depois aplicar a mesma migração em Production. Evita alterações manuais ao schema que não sejam registadas numa migração.

## Comandos

```bash
npm run dev
npm run lint
npm run build
npm start
```

## Deploy

Os deployments são automáticos através da integração GitHub/Vercel:
- push / pull request para branches não produtivas: Preview
- merge para `main`: Production

O workflow de relatório diário está em `.github/workflows/daily-report.yml`.
