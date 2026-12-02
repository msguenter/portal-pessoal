-- Regista cada aplicação individualmente, mantendo a posição agregada por ativo/corretora.
create table if not exists public.investimentos_br_aportes (
  id uuid primary key default gen_random_uuid(),
  ativo_id uuid not null references public.investimentos_br_ativos(id) on delete cascade,
  data_aporte date not null,
  valor_aportado numeric(20,2) not null check (valor_aportado > 0),
  quantidade_cotas numeric(20,8) not null default 0 check (quantidade_cotas >= 0),
  observacoes text,
  created_at timestamptz not null default now()
);

create index if not exists investimentos_br_aportes_ativo_data_idx
  on public.investimentos_br_aportes (ativo_id, data_aporte);

alter table public.investimentos_br_aportes enable row level security;
revoke all privileges on public.investimentos_br_aportes from anon, public;
grant select, insert, update, delete on public.investimentos_br_aportes to authenticated;

create policy investimentos_br_aportes_all_authorized
  on public.investimentos_br_aportes for all to authenticated
  using (public.has_module_access('investimentos_br'))
  with check (public.has_module_access('investimentos_br'));

-- Migra os valores existentes para o histórico como primeiro aporte, sem alterar saldos atuais.
insert into public.investimentos_br_aportes
  (ativo_id, data_aporte, valor_aportado, quantidade_cotas, observacoes)
select
  a.id,
  coalesce(a.data_aplicacao, a.created_at::date),
  a.valor_aplicado,
  a.quantidade_cotas,
  a.observacoes
from public.investimentos_br_ativos a
where a.valor_aplicado > 0
  and not exists (
    select 1 from public.investimentos_br_aportes ap where ap.ativo_id = a.id
  );
