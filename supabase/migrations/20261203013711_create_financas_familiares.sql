-- Recuperada a partir do esquema ativo de Dev em 2026-12-07.
-- Mantém a estrutura original do módulo futuro Finanças Familiares.
-- Os dados atuais de Dev não são alterados por esta migração.

create table public.financas_categorias (
  id uuid primary key default gen_random_uuid(),
  nome_categoria text not null,
  nome_subcategoria text not null unique,
  tipo_categoria text not null check (tipo_categoria in (
    'rendimento_monetario', 'beneficio', 'despesa_orcamentada',
    'despesa_eventual', 'transferencia', 'investimento'
  )),
  limite_mensal numeric(14,2) not null default 0 check (limite_mensal >= 0),
  ativa boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.financas_contas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  tipo text not null default 'outro' check (tipo in (
    'conta_bancaria', 'cartao_credito', 'cartao_refeicao', 'dinheiro', 'outro'
  )),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.financas_importacoes (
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

create table public.financas_movimentos (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  data_valor date,
  descricao text not null,
  valor numeric(14,2) not null check (valor > 0),
  tipo_movimento text not null check (tipo_movimento in (
    'rendimento', 'despesa', 'transferencia', 'investimento', 'reembolso'
  )),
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

create table public.financas_orcamentos (
  id uuid primary key default gen_random_uuid(),
  categoria_id uuid not null references public.financas_categorias(id) on delete cascade,
  mes date not null,
  valor_limite numeric(14,2) not null check (valor_limite >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (categoria_id, mes)
);

create table public.financas_regras_classificacao (
  id uuid primary key default gen_random_uuid(),
  padrao text not null,
  categoria_id uuid not null references public.financas_categorias(id) on delete cascade,
  prioridade integer not null default 100,
  ativa boolean not null default true,
  created_at timestamptz not null default now(),
  unique (padrao, categoria_id)
);

alter table public.financas_categorias enable row level security;
alter table public.financas_contas enable row level security;
alter table public.financas_importacoes enable row level security;
alter table public.financas_movimentos enable row level security;
alter table public.financas_orcamentos enable row level security;
alter table public.financas_regras_classificacao enable row level security;

revoke all privileges on public.financas_categorias, public.financas_contas,
  public.financas_importacoes, public.financas_movimentos,
  public.financas_orcamentos, public.financas_regras_classificacao
  from anon, public;

grant select, insert, update, delete on public.financas_categorias,
  public.financas_contas, public.financas_importacoes,
  public.financas_movimentos, public.financas_orcamentos,
  public.financas_regras_classificacao to authenticated;

create policy financas_categorias_all_authorized on public.financas_categorias
  for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

create policy financas_contas_all_authorized on public.financas_contas
  for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

create policy financas_importacoes_all_authorized on public.financas_importacoes
  for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

create policy financas_movimentos_all_authorized on public.financas_movimentos
  for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

create policy financas_orcamentos_all_authorized on public.financas_orcamentos
  for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

create policy financas_regras_classificacao_all_authorized on public.financas_regras_classificacao
  for all to authenticated
  using (public.has_module_access('financas'))
  with check (public.has_module_access('financas'));

-- Categorias e contas base existentes em Dev, inseridas com IDs estáveis
-- para permitir reconstrução consistente em ambientes vazios.
insert into public.financas_categorias
  (id, nome_categoria, nome_subcategoria, tipo_categoria, limite_mensal, ativa)
values
('1a821825-50af-4233-b47b-9a73c0b1e142','Academia','Academia','despesa_orcamentada',450.00,true),
('5c1be607-5ebd-4e52-965e-cc88d5e4c6f8','Almoço Semana','Almoço Semana','despesa_orcamentada',120.00,true),
('907c537b-ecb7-4768-a819-ea7be0c7dc45','Almoço Semana','Almoço Semana - Reembolso','despesa_orcamentada',0.00,true),
('605f80ed-615d-4f24-bdcf-fbf709ccfb86','Aluguel','Aluguel','despesa_orcamentada',0.00,true),
('ab0c92ba-fe8d-41db-aa52-d503dc9f53ec','Bares / Restaurantes','Bares / Restaurantes','despesa_orcamentada',250.00,true),
('0c951c7d-8a90-4218-b136-dfb11bb00d4f','Bares / Restaurantes','Bares / Restaurantes - Reembolso','despesa_orcamentada',0.00,true),
('7818ba04-64d4-4dd5-a412-51ec541b63fd','Benefícios','Cartão Refeição','beneficio',0.00,true),
('7ef234ce-8609-440d-b450-b5626344ad02','Casa','Casa','despesa_orcamentada',0.00,true),
('a9d8dbee-b892-48b5-a0ae-53aec40acf0b','Casa','Casa - Água/Luz/Vodafone','despesa_orcamentada',0.00,true),
('646f0b78-b0e7-4e10-94cb-9cd2743d3680','Casa','Casa - Faxina','despesa_orcamentada',0.00,true),
('1d293cad-b745-462c-8a94-bf26d7ce9941','Compras','Compras','despesa_orcamentada',200.00,true),
('90565786-424a-4f71-b232-df22d9fbe1eb','Compras','Compras - Casa','despesa_orcamentada',0.00,true),
('1caf3ebd-f942-458c-8e47-bc2267d45adb','Compras','Compras - Nêne','despesa_orcamentada',0.00,true),
('bf796cbf-9689-4070-a65e-dfa905186bc9','Compras','Compras - Presentes','despesa_orcamentada',0.00,true),
('7379aee3-b5c3-42a2-b55e-bce54a51f3f9','Compras','Compras - Reembolso','despesa_orcamentada',0.00,true),
('60004f6b-8c28-4582-ae29-d9f728ac64ff','Compras','Compras - Roupas','despesa_orcamentada',0.00,true),
('dbaa8c06-41dc-47cf-ba17-d3d5224ba7be','Contas Residenciais','Contas Residenciais','despesa_orcamentada',110.00,true),
('31e0d03b-1495-4d55-868f-3503d9dcf5fc','Cuidados Pessoais','Cuidados Pessoais','despesa_orcamentada',55.00,true),
('b6d6bf25-0124-4ba3-9986-a81feaae1cd8','Educação','Creche','despesa_orcamentada',0.00,true),
('f43f6afc-efdb-48ae-a5d6-a0490ec01447','Educação','Curso','despesa_orcamentada',0.00,true),
('55df05a2-cf45-4a8c-a271-c9bd7c6cf22a','Farmácia','Farmácia','despesa_eventual',0.00,true),
('b12eca2e-af0f-4147-9324-e58b0650efe3','Investimento','Compra AP - Entrada','investimento',0.00,true),
('1b8b6446-1d74-4db7-b268-dc35c69cad5f','Investimento','Compra AP - Saída','investimento',0.00,true),
('817baefb-c69b-4b2c-a106-797fe4c29b39','Investimento','Investimento','investimento',0.00,true),
('99250b6d-7602-4df2-bff0-f86ccfe8bfd0','Investimento','Investimento - Retirada','investimento',0.00,true),
('3b4c554f-46f6-497d-aee7-e70089c3a84f','Lazer','Lazer','despesa_eventual',0.00,true),
('42ded859-7073-460d-a700-791aa3a2fe86','Lazer','Lazer - Niver Júlia 2025','despesa_eventual',0.00,true),
('5407afd0-739e-48ae-9e18-ab0033ef2b8e','Lazer','Lazer - Reembolso','despesa_eventual',0.00,true),
('d9911250-13e7-4eee-819a-fc49e80e4e77','Moradia','Moradia','despesa_orcamentada',969.00,true),
('af581be3-86a5-44e4-9cfb-4af4c2c89a5c','Oferta','Oferta','despesa_orcamentada',0.00,true),
('1200cd15-d6d8-41c3-9d90-2f3d0f6d7276','Presentes / Doações','Presentes / Doações','despesa_orcamentada',20.00,true),
('066ef11f-c02f-495b-91c8-f52265cee7c1','Salário','Imposto','despesa_eventual',0.00,true),
('97f21a57-97eb-41bd-838b-d0bd7e7b883a','Salário','Juros','rendimento_monetario',0.00,true),
('86669fb4-1e5a-4efd-9718-b086547bf642','Salário','Salário','rendimento_monetario',0.00,true),
('7b8e7c15-6848-46dc-a6c3-cb0741ca94dc','Saúde','Saúde - Consultas','despesa_eventual',0.00,true),
('da948540-7af2-48dc-9beb-5f09f2e8a4a0','Saúde','Saúde - Exames','despesa_eventual',0.00,true),
('d9de7639-66f8-4e2b-9880-9211d4ce4974','Saúde','Saúde - Farmácia','despesa_eventual',0.00,true),
('2b5bb154-ea15-4c9a-b4ba-d0d37ad51c83','Saúde','Saúde - Reembolso','despesa_eventual',0.00,true),
('d571c075-ed00-485b-b905-54d63e489290','Super','Super','despesa_orcamentada',400.00,true),
('44cab8fc-92e2-4593-9652-348e51013a36','Transferências','Transferências - Contas Entrada','transferencia',0.00,true),
('8f19d983-f9ce-4882-b598-942aab5f38f0','Transferências','Transferências - Contas Saídas','transferencia',0.00,true),
('5ea04345-e223-4d4e-98a0-c409f4161e84','Transferências','Transferências - Rony Entradas','transferencia',0.00,true),
('f9f21d5d-e831-4037-9971-bcea4c7addca','Transferências','Transferências - Rony Saídas','transferencia',0.00,true),
('f4480877-f269-4978-82fb-535fc8883938','Transporte','Transporte','despesa_orcamentada',250.00,true),
('f6173c74-6bb8-49c9-bdf9-8d6a823b2d06','Transporte','Transporte - Bolt','despesa_orcamentada',0.00,true),
('41663e9f-3746-49fc-915c-cd62532c0d81','Transporte','Transporte - Gasolina','despesa_orcamentada',0.00,true),
('375c07ce-ed4d-4619-a9d1-43fee3b19741','Transporte','Transporte - IUC','despesa_orcamentada',0.00,true),
('429a4aee-af59-4af6-bc03-284b93b2a9bd','Transporte','Transporte - Lavagem','despesa_orcamentada',0.00,true),
('fa5194ab-9c9a-4dc1-9e91-e94f9fcdcdca','Transporte','Transporte - Manutenção','despesa_orcamentada',0.00,true),
('6c4b233b-d507-4811-b368-e8f6ce339945','Transporte','Transporte - Reembolso','despesa_orcamentada',0.00,true),
('677ac113-4292-4838-963a-bfddd6f7f2f6','Transporte','Transporte - Seguro Carro','despesa_orcamentada',0.00,true),
('0e56dba8-e629-450e-a698-0000c2e91d54','Transporte','Transporte - ViaVerde','despesa_orcamentada',0.00,true),
('950af53a-0de5-4b76-b61b-897946e10383','tv / internet / telefone','tv / internet / telefone','despesa_orcamentada',120.00,true),
('bdf3813e-5543-4e08-a811-49a4378a001f','Viagem','Viagem - Alqueva 2026','despesa_eventual',0.00,true),
('bd8bdcb1-81d4-4fc1-9f67-51a0cd9129dc','Viagem','Viagem - Brasil 2025','despesa_eventual',0.00,true),
('570e39d9-ecf0-451d-a8f5-3a6836af85d2','Viagem','Viagem - Budapeste 2026','despesa_eventual',0.00,true),
('f76f1e7d-bef7-4040-9816-6de9f64a7808','Viagem','Viagem - Canadá 2026','despesa_eventual',0.00,true),
('17573129-6731-4aab-80eb-09e84bae6b42','Viagem','Viagem - Douro 2026','despesa_eventual',0.00,true),
('776d39b8-bcbc-422c-8407-2d373a1a79f6','Viagem','Viagem - Espanha batizado 2025','despesa_eventual',0.00,true),
('51d62482-fd81-4064-923b-88073acc6bc2','Viagem','Viagem - Férias 2025','despesa_eventual',0.00,true),
('d667cf8c-2316-49bd-bae2-9a24c544ea27','Viagem','Viagem - Itália 2027','despesa_eventual',0.00,true),
('2f0c12bf-bcae-410f-987d-3f7bf7465ede','Viagem','Viagem - Londres 2025','despesa_eventual',0.00,true),
('ebfa221c-f1ad-419b-a27b-c7c0dd2e0c26','Viagem','Viagem - Londres 2026','despesa_eventual',0.00,true),
('5538037e-ebd6-4f91-bbff-79421dd45bbd','Viagem','Viagem - Madrid 2026','despesa_eventual',0.00,true),
('d4a51675-bf9c-47cd-949b-7eb58bfbabba','Viagem','Viagem - Natal 2026','despesa_eventual',0.00,true),
('b224ce5f-d4ba-4b11-b229-c7265c79b680','Viagem','Viagem - Suiça 2025','despesa_eventual',0.00,true),
('08f242e5-ba6c-4915-88ea-f064f6ab2387','Viagem','Viagem - Verão Marquardt 2026','despesa_eventual',0.00,true)
on conflict (nome_subcategoria) do nothing;

insert into public.financas_contas (id, nome, tipo, ativo)
values
('ba096229-3a45-4abe-979f-f88a477aab2a','Cartão TAP','cartao_credito',true),
('b91a5351-2603-4522-9d3b-86a072f76eee','Corrente','conta_bancaria',true),
('fd756045-2895-44f1-a0f9-32af9a8bcec1','Refeição','cartao_refeicao',true)
on conflict (nome) do nothing;
