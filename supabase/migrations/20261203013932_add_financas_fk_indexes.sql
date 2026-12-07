-- Índices de suporte às chaves estrangeiras e consultas frequentes do módulo.

create index financas_importacoes_conta_id_idx
  on public.financas_importacoes (conta_id);

create index financas_movimentos_categoria_data_idx
  on public.financas_movimentos (categoria_id, data desc);

create index financas_movimentos_conta_data_idx
  on public.financas_movimentos (conta_id, data desc);

create index financas_movimentos_conta_destino_id_idx
  on public.financas_movimentos (conta_destino_id);

create index financas_movimentos_created_by_idx
  on public.financas_movimentos (created_by);

create index financas_movimentos_data_idx
  on public.financas_movimentos (data desc);

create unique index financas_movimentos_dedup_idx
  on public.financas_movimentos (conta_id, chave_deduplicacao)
  where chave_deduplicacao is not null;

create index financas_movimentos_importacao_idx
  on public.financas_movimentos (importacao_id);

create index financas_movimentos_reembolso_de_idx
  on public.financas_movimentos (reembolso_de);

create index financas_orcamentos_mes_idx
  on public.financas_orcamentos (mes desc);

create index financas_regras_classificacao_ativas_idx
  on public.financas_regras_classificacao (prioridade, ativa);

create index financas_regras_classificacao_categoria_id_idx
  on public.financas_regras_classificacao (categoria_id);
