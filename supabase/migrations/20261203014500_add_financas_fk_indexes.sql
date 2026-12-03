create index if not exists financas_importacoes_conta_id_idx
  on public.financas_importacoes (conta_id);
create index if not exists financas_movimentos_conta_destino_id_idx
  on public.financas_movimentos (conta_destino_id);
create index if not exists financas_movimentos_created_by_idx
  on public.financas_movimentos (created_by);
create index if not exists financas_movimentos_reembolso_de_idx
  on public.financas_movimentos (reembolso_de);
create index if not exists financas_regras_classificacao_categoria_id_idx
  on public.financas_regras_classificacao (categoria_id);
