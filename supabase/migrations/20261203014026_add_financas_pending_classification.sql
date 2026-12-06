alter table public.financas_movimentos
  drop constraint if exists financas_movimentos_tipo_movimento_check;

alter table public.financas_movimentos
  add constraint financas_movimentos_tipo_movimento_check
  check (tipo_movimento in ('rendimento', 'despesa', 'transferencia', 'investimento', 'reembolso', 'por_classificar'));
