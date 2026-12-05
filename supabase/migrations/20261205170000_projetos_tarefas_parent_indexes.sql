-- Index foreign keys used to load tasks under their parent work or approval.
create index if not exists idx_projeto_tarefas_especialidade_id
  on public.projeto_tarefas(especialidade_id);

create index if not exists idx_projeto_tarefas_aprovacao_id
  on public.projeto_tarefas(aprovacao_id);
