-- Move approvals from phase scope to project scope.
-- Legacy migration copied each project-wide approval into every phase. Collapse
-- exact copies first, keeping a single approval row and reattaching its tasks.
-- The UI already supports an internal responsible person for approvals.
alter table public.projeto_aprovacoes
  add column if not exists tecnico_responsavel text;
create temporary table projeto_aprovacoes_dedupe on commit drop as
select
  id,
  first_value(id) over (
    partition by projeto_id, ordem, nome, aplicavel, estado,
                 data_submissao, data_aprovacao, notas,
                 tecnico_responsavel, contacto_externo_id
    order by id
  ) as keep_id
from public.projeto_aprovacoes;

alter table public.projeto_tarefas
  alter column fase_id drop not null;

update public.projeto_tarefas t
set aprovacao_id = d.keep_id,
    fase_id = null
from projeto_aprovacoes_dedupe d
where t.aprovacao_id = d.id
  and d.id <> d.keep_id;

delete from public.projeto_aprovacoes a
using projeto_aprovacoes_dedupe d
where a.id = d.id
  and d.id <> d.keep_id;

-- Approval tasks no longer belong to a phase.
update public.projeto_tarefas
set fase_id = null
where aprovacao_id is not null;

alter table public.projeto_tarefas
  drop constraint if exists projeto_tarefas_parent_phase_scope_check;

alter table public.projeto_tarefas
  add constraint projeto_tarefas_parent_phase_scope_check
  check (
    (especialidade_id is not null and aprovacao_id is null and fase_id is not null)
    or
    (especialidade_id is null and aprovacao_id is not null and fase_id is null)
  );

-- Approvals are now attached directly to the project, never to a phase.
drop index if exists public.idx_projeto_aprovacoes_fase_id;
alter table public.projeto_aprovacoes
  drop column if exists fase_id;

create index if not exists idx_projeto_aprovacoes_projeto_id
  on public.projeto_aprovacoes(projeto_id);
