-- Reconcile schema changes that were previously applied manually and add
-- indexes supporting every public foreign key used by the portal.

create table if not exists public.investimentos_br_ativos (
  id uuid primary key default gen_random_uuid(),
  ativo text not null,
  indice text not null,
  conta text not null,
  data_aplicacao date,
  valor_aplicado numeric not null default 0,
  valor_atual numeric not null default 0,
  observacoes text,
  created_at timestamptz not null default now()
);

create table if not exists public.investimentos_br_terceiros (
  id uuid primary key default gen_random_uuid(),
  beneficiario text not null unique,
  quantidade_cotas numeric not null default 0,
  valor_cota_atual numeric not null default 20120.75,
  ultimo_aporte_em date,
  created_at timestamptz not null default now()
);

alter table public.projeto_prazos
  add column if not exists prazo_real_dias integer;

alter table public.projeto_especialidades
  add column if not exists tecnico_elaborou text,
  add column if not exists data_inicio date,
  add column if not exists fases_aplicaveis text[] not null default array[
    'Levantamento','Estudo Prévio','Anteprojeto','Projeto de Execução','Assistência Técnica'
  ]::text[];

alter table public.projeto_registos
  add column if not exists zona_artigo text,
  add column if not exists fase_levantamento text,
  add column if not exists fase_estudo_previo text,
  add column if not exists fase_anteprojecto text,
  add column if not exists fase_execucao text,
  add column if not exists fase_assistencia text,
  add column if not exists estado_pe text;

alter table public.projeto_registos
  alter column data_registo drop not null,
  alter column data_registo drop default,
  alter column responsavel_equipa set default '';

do $$
declare
  fk record;
  idx_name text;
begin
  for fk in
    select * from (values
      ('projeto_aprovacoes','projeto_id'),
      ('projeto_especialidades','projeto_id'),
      ('projeto_prazos','projeto_id'),
      ('projeto_registos','projeto_id'),
      ('projetos','requerente_id')
    ) as f(table_name,column_name)
  loop
    if not exists (
      select 1
      from pg_index i
      join pg_class t on t.oid = i.indrelid
      join pg_namespace n on n.oid = t.relnamespace
      join pg_attribute a on a.attrelid = t.oid and a.attname = fk.column_name
      where n.nspname = 'public'
        and t.relname = fk.table_name
        and i.indisvalid
        and i.indpred is null
        and i.indexprs is null
        and i.indkey[0] = a.attnum
    ) then
      idx_name := 'idx_' || fk.table_name || '_' || fk.column_name;
      execute format(
        'create index if not exists %I on public.%I (%I)',
        idx_name, fk.table_name, fk.column_name
      );
    end if;
  end loop;
end $$;
