-- Gestão Financeira Familiar: movements, categories, accounts, budgets and import history.
-- The module is shared at household level and protected by the existing module access helper.

create table if not exists public.financas_contas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  tipo text not null default 'outro'
    check (tipo in ('conta_bancaria', 'cartao_credito', 'cartao_refeicao', 'dinheiro', 'outro')),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.financas_categorias (
  id uuid primary key default gen_random_uuid(),
  nome_categoria text not null,
  nome_subcategoria text not null unique,
  tipo_categoria text not null
    check (tipo_categoria in ('rendimento_monetario', 'beneficio', 'despesa_orcamentada', 'despesa_eventual', 'transferencia', 'investimento')),
  limite_mensal numeric(14,2) not null default 0 check (limite_mensal >= 0),
  ativa boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.financas_importacoes (
  id uuid primary key default gen_random_uuid(),
  nome_ficheiro text not null,
  conta_id uuid references public.financas_contas(id) on delete set null,
  estado text not null default 'em_processamento'
    check (estado in ('em_processamento', 'concluida', 'erro')),
  linhas_total integer not null default 0,
  linhas_importadas integer not null default 0,
  linhas_duplicadas integer not null default 0,
  linhas_ignoradas integer not null default 0,
  erro text,
  created_at timestamptz not null default now()
);

create table if not exists public.financas_movimentos (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  data_valor date,
  descricao text not null,
  valor numeric(14,2) not null check (valor > 0),
  tipo_movimento text not null
    check (tipo_movimento in ('rendimento', 'despesa', 'transferencia', 'investimento', 'reembolso')),
  categoria_id uuid references public.financas_categorias(id) on delete set null,
  conta_id uuid references public.financas_contas(id) on delete set null,
  conta_destino_id uuid references public.financas_contas(id) on delete set null,
  reembolso_de uuid references public.financas_movimentos(id) on delete set null,
  origem text not null default 'manual' check (origem in ('manual', 'importacao')),
  importacao_id uuid references public.financas_importacoes(id) on delete set null,
  chave_deduplicacao text,
  observacoes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.financas_orcamentos (
  id uuid primary key default gen_random_uuid(),
  categoria_id uuid not null references public.financas_categorias(id) on delete cascade,
  mes date not null,
  valor_limite numeric(14,2) not null check (valor_limite >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (categoria_id, mes)
);

create table if not exists public.financas_regras_classificacao (
  id uuid primary key default gen_random_uuid(),
  padrao text not null,
  categoria_id uuid not null references public.financas_categorias(id) on delete cascade,
  prioridade integer not null default 100,
  ativa boolean not null default true,
  created_at timestamptz not null default now(),
  unique (padrao, categoria_id)
);

create index if not exists financas_movimentos_data_idx
  on public.financas_movimentos (data desc);
create index if not exists financas_movimentos_categoria_data_idx
  on public.financas_movimentos (categoria_id, data desc);
create index if not exists financas_movimentos_conta_data_idx
  on public.financas_movimentos (conta_id, data desc);
create index if not exists financas_movimentos_importacao_idx
  on public.financas_movimentos (importacao_id);
create unique index if not exists financas_movimentos_dedup_idx
  on public.financas_movimentos (conta_id, chave_deduplicacao)
  where chave_deduplicacao is not null;
create index if not exists financas_orcamentos_mes_idx
  on public.financas_orcamentos (mes desc);
create index if not exists financas_regras_classificacao_ativas_idx
  on public.financas_regras_classificacao (prioridade, ativa);

alter table public.financas_contas enable row level security;
alter table public.financas_categorias enable row level security;
alter table public.financas_importacoes enable row level security;
alter table public.financas_movimentos enable row level security;
alter table public.financas_orcamentos enable row level security;
alter table public.financas_regras_classificacao enable row level security;

revoke all privileges on table
  public.financas_contas,
  public.financas_categorias,
  public.financas_importacoes,
  public.financas_movimentos,
  public.financas_orcamentos,
  public.financas_regras_classificacao
from anon, public;

grant select, insert, update, delete on table
  public.financas_contas,
  public.financas_categorias,
  public.financas_importacoes,
  public.financas_movimentos,
  public.financas_orcamentos,
  public.financas_regras_classificacao
to authenticated;

create policy financas_contas_all_authorized
  on public.financas_contas for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

create policy financas_categorias_all_authorized
  on public.financas_categorias for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

create policy financas_importacoes_all_authorized
  on public.financas_importacoes for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

create policy financas_movimentos_all_authorized
  on public.financas_movimentos for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

create policy financas_orcamentos_all_authorized
  on public.financas_orcamentos for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

create policy financas_regras_classificacao_all_authorized
  on public.financas_regras_classificacao for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

-- Seed the existing household categories, preserving the spreadsheet's names and grouping.
insert into public.financas_categorias (nome_categoria, nome_subcategoria, tipo_categoria) values
  ('Academia', 'Academia', 'despesa_orcamentada'),
  ('Almoço Semana', 'Almoço Semana', 'despesa_orcamentada'),
  ('Almoço Semana', 'Almoço Semana - Reembolso', 'despesa_orcamentada'),
  ('Aluguel', 'Aluguel', 'despesa_orcamentada'),
  ('Bares / Restaurantes', 'Bares / Restaurantes', 'despesa_orcamentada'),
  ('Bares / Restaurantes', 'Bares / Restaurantes - Reembolso', 'despesa_orcamentada'),
  ('Casa', 'Casa', 'despesa_orcamentada'),
  ('Casa', 'Casa - Água/Luz/Vodafone', 'despesa_orcamentada'),
  ('Casa', 'Casa - Faxina', 'despesa_orcamentada'),
  ('Compras', 'Compras', 'despesa_orcamentada'),
  ('Compras', 'Compras - Reembolso', 'despesa_orcamentada'),
  ('Compras', 'Compras - Casa', 'despesa_orcamentada'),
  ('Compras', 'Compras - Roupas', 'despesa_orcamentada'),
  ('Compras', 'Compras - Nêne', 'despesa_orcamentada'),
  ('Compras', 'Compras - Presentes', 'despesa_orcamentada'),
  ('Cuidados Pessoais', 'Cuidados Pessoais', 'despesa_orcamentada'),
  ('Educação', 'Curso', 'despesa_orcamentada'),
  ('Educação', 'Creche', 'despesa_orcamentada'),
  ('Investimento', 'Investimento', 'investimento'),
  ('Investimento', 'Investimento - Retirada', 'investimento'),
  ('Investimento', 'Compra AP - Saída', 'investimento'),
  ('Investimento', 'Compra AP - Entrada', 'investimento'),
  ('Lazer', 'Lazer - Reembolso', 'despesa_eventual'),
  ('Lazer', 'Lazer', 'despesa_eventual'),
  ('Lazer', 'Lazer - Niver Júlia 2025', 'despesa_eventual'),
  ('Oferta', 'Oferta', 'despesa_orcamentada'),
  ('Transferências', 'Transferências - Rony Saídas', 'transferencia'),
  ('Transferências', 'Transferências - Rony Entradas', 'transferencia'),
  ('Transferências', 'Transferências - Contas Entrada', 'transferencia'),
  ('Transferências', 'Transferências - Contas Saídas', 'transferencia'),
  ('Salário', 'Salário', 'rendimento_monetario'),
  ('Salário', 'Juros', 'rendimento_monetario'),
  ('Salário', 'Imposto', 'despesa_eventual'),
  ('Saúde', 'Saúde - Reembolso', 'despesa_eventual'),
  ('Saúde', 'Saúde - Farmácia', 'despesa_eventual'),
  ('Saúde', 'Saúde - Exames', 'despesa_eventual'),
  ('Saúde', 'Saúde - Consultas', 'despesa_eventual'),
  ('Super', 'Super', 'despesa_orcamentada'),
  ('Transporte', 'Transporte - Bolt', 'despesa_orcamentada'),
  ('Transporte', 'Transporte - Gasolina', 'despesa_orcamentada'),
  ('Transporte', 'Transporte - IUC', 'despesa_orcamentada'),
  ('Transporte', 'Transporte - Lavagem', 'despesa_orcamentada'),
  ('Transporte', 'Transporte - Manutenção', 'despesa_orcamentada'),
  ('Transporte', 'Transporte - Seguro Carro', 'despesa_orcamentada'),
  ('Transporte', 'Transporte - Reembolso', 'despesa_orcamentada'),
  ('Transporte', 'Transporte - ViaVerde', 'despesa_orcamentada'),
  ('Viagem', 'Viagem - Londres 2025', 'despesa_eventual'),
  ('Viagem', 'Viagem - Férias 2025', 'despesa_eventual'),
  ('Viagem', 'Viagem - Espanha batizado 2025', 'despesa_eventual'),
  ('Viagem', 'Viagem - Suiça 2025', 'despesa_eventual'),
  ('Viagem', 'Viagem - Brasil 2025', 'despesa_eventual'),
  ('Viagem', 'Viagem - Madrid 2026', 'despesa_eventual'),
  ('Viagem', 'Viagem - Alqueva 2026', 'despesa_eventual'),
  ('Viagem', 'Viagem - Verão Marquardt 2026', 'despesa_eventual'),
  ('Viagem', 'Viagem - Budapeste 2026', 'despesa_eventual'),
  ('Viagem', 'Viagem - Canadá 2026', 'despesa_eventual'),
  ('Viagem', 'Viagem - Londres 2026', 'despesa_eventual'),
  ('Viagem', 'Viagem - Douro 2026', 'despesa_eventual'),
  ('Viagem', 'Viagem - Natal 2026', 'despesa_eventual'),
  ('Viagem', 'Viagem - Itália 2027', 'despesa_eventual'),
  ('Benefícios', 'Cartão Refeição', 'beneficio')
on conflict (nome_subcategoria) do update
set nome_categoria = excluded.nome_categoria,
    tipo_categoria = excluded.tipo_categoria;

insert into public.financas_categorias (nome_categoria, nome_subcategoria, tipo_categoria, limite_mensal) values
  ('Academia', 'Academia', 'despesa_orcamentada', 450),
  ('Almoço Semana', 'Almoço Semana', 'despesa_orcamentada', 120),
  ('Bares / Restaurantes', 'Bares / Restaurantes', 'despesa_orcamentada', 250),
  ('Contas Residenciais', 'Contas Residenciais', 'despesa_orcamentada', 110),
  ('Cuidados Pessoais', 'Cuidados Pessoais', 'despesa_orcamentada', 55),
  ('Farmácia', 'Farmácia', 'despesa_eventual', 10),
  ('Moradia', 'Moradia', 'despesa_orcamentada', 969),
  ('Presentes / Doações', 'Presentes / Doações', 'despesa_orcamentada', 20),
  ('Super', 'Super', 'despesa_orcamentada', 400),
  ('Transporte', 'Transporte', 'despesa_orcamentada', 250),
  ('tv / internet / telefone', 'tv / internet / telefone', 'despesa_orcamentada', 120),
  ('Compras', 'Compras', 'despesa_orcamentada', 200)
on conflict (nome_subcategoria) do update
set limite_mensal = excluded.limite_mensal;

insert into public.financas_contas (nome, tipo) values
  ('Corrente', 'conta_bancaria'),
  ('Cartão TAP', 'cartao_credito'),
  ('Refeição', 'cartao_refeicao')
on conflict (nome) do nothing;
