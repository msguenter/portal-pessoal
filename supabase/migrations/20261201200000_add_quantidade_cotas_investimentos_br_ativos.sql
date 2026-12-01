alter table public.investimentos_br_ativos
  add column if not exists quantidade_cotas numeric(20, 8) not null default 0;
