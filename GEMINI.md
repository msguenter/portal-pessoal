# Portal Pessoal - Arquitetura e Convenções

## Stack tecnológica

- **Framework:** Next.js 16 (App Router)
- **UI:** React 19, TypeScript e Tailwind CSS 4
- **Base de dados:** Supabase (PostgreSQL e Data API)
- **Gráficos:** Recharts
- **Email:** Resend
- **Deploy:** Vercel
- **Repositório:** GitHub

## Ambientes e fluxo de trabalho

| Ambiente | Branch | Vercel | Supabase |
|---|---|---|---|
| Desenvolvimento | `dev` | Preview | `portal-pessoal-dev` |
| Produção | `main` | Production | `portal-pessoal-prod` |

### Regra de ouro

Toda alteração de código e de base de dados deve ser feita e testada primeiro em Dev. Depois de validada, é promovida para `main` / Production.

As alterações de schema devem ser registadas em ficheiros SQL em `supabase/migrations/`. Não fazer alterações manuais ao schema sem criar a migração correspondente. Ver [supabase/README.md](supabase/README.md) para os comandos e limitações da migração inicial.

## Organização modular

- Dashboard
- Saúde
- Obra / Apartamento
- Investimentos Brasil
- Projetos
- Finanças (em desenvolvimento)
- Planos (planeado)

## Convenções de código

- Utilizar `lucide-react` para ícones.
- Seguir os padrões do Next.js App Router.
- Manter componentes pequenos, reutilizáveis e modulares.
- Validar erros retornados pelo Supabase em operações de leitura e escrita.
- Não expor chaves service-role ou secret keys em variáveis `NEXT_PUBLIC_*`.
- Manter segredos fora do Git; usar Vercel Environment Variables e `.env.local` para desenvolvimento local.
