-- Planeamento por fase, tarefas e contactos externos (Dev).
create table if not exists public.projeto_contactos_externos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  email text not null,
  empresa text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists uq_projeto_contactos_externos_email
  on public.projeto_contactos_externos (lower(email));

alter table public.projeto_prazos
  add column if not exists contacto_externo_id uuid
    references public.projeto_contactos_externos(id) on delete set null;
alter table public.projeto_especialidades
  add column if not exists fase_id uuid references public.projeto_prazos(id) on delete cascade,
  add column if not exists contacto_externo_id uuid
    references public.projeto_contactos_externos(id) on delete set null;
alter table public.projeto_aprovacoes
  add column if not exists fase_id uuid references public.projeto_prazos(id) on delete cascade,
  add column if not exists contacto_externo_id uuid
    references public.projeto_contactos_externos(id) on delete set null;

-- Each legacy specialty row is copied to every phase where it was marked applicable.
do $$
declare
  r record;
  f record;
  first_phase uuid;
begin
  for r in select * from public.projeto_especialidades where fase_id is null loop
    first_phase := null;
    for f in
      select p.id, p.fase
      from public.projeto_prazos p
      where p.projeto_id = r.projeto_id
        and (coalesce(cardinality(r.fases_aplicaveis), 0) = 0 or p.fase = any(r.fases_aplicaveis))
      order by p.ordem
    loop
      if first_phase is null then
        first_phase := f.id;
        update public.projeto_especialidades set fase_id = f.id where id = r.id;
      else
        insert into public.projeto_especialidades
          (projeto_id, fase_id, ordem, especialidade, tecnico_elaborou, data_inicio, data_fim,
           tecnico_responsavel, notas, aplicavel, estado, fases_aplicaveis)
        values
          (r.projeto_id, f.id, r.ordem, r.especialidade, r.tecnico_elaborou, r.data_inicio, r.data_fim,
           r.tecnico_responsavel, r.notas, r.aplicavel, r.estado, r.fases_aplicaveis);
      end if;
    end loop;
    if first_phase is null then
      update public.projeto_especialidades
      set fase_id = (select id from public.projeto_prazos where projeto_id = r.projeto_id order by ordem limit 1)
      where id = r.id;
    end if;
  end loop;
end $$;

-- Legacy approvals were project-wide; create one copy per phase, preserving every field.
do $$
declare
  r record;
  f record;
  first_phase uuid;
begin
  for r in select * from public.projeto_aprovacoes where fase_id is null loop
    first_phase := null;
    for f in
      select id from public.projeto_prazos
      where projeto_id = r.projeto_id
      order by ordem
    loop
      if first_phase is null then
        first_phase := f.id;
        update public.projeto_aprovacoes set fase_id = f.id where id = r.id;
      else
        insert into public.projeto_aprovacoes
          (projeto_id, fase_id, ordem, nome, aplicavel, estado, data_submissao, data_aprovacao, notas)
        values
          (r.projeto_id, f.id, r.ordem, r.nome, r.aplicavel, r.estado, r.data_submissao, r.data_aprovacao, r.notas);
      end if;
    end loop;
    if first_phase is null then
      update public.projeto_aprovacoes
      set fase_id = (select id from public.projeto_prazos where projeto_id = r.projeto_id order by ordem limit 1)
      where id = r.id;
    end if;
  end loop;
end $$;

create table if not exists public.projeto_tarefas (
  id uuid primary key default gen_random_uuid(),
  projeto_id uuid not null references public.projetos(id) on delete cascade,
  fase_id uuid not null references public.projeto_prazos(id) on delete cascade,
  especialidade_id uuid references public.projeto_especialidades(id) on delete cascade,
  aprovacao_id uuid references public.projeto_aprovacoes(id) on delete cascade,
  nome text not null,
  estado text not null default 'Pendente',
  responsavel_equipa text,
  contacto_externo_id uuid references public.projeto_contactos_externos(id) on delete set null,
  data_inicio date,
  data_fim date,
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projeto_tarefas_parent_xor check (
    (especialidade_id is not null and aprovacao_id is null)
    or (especialidade_id is null and aprovacao_id is not null)
  )
);

create index if not exists idx_projeto_especialidades_fase_id on public.projeto_especialidades(fase_id);
create index if not exists idx_projeto_aprovacoes_fase_id on public.projeto_aprovacoes(fase_id);
create index if not exists idx_projeto_prazos_contacto_externo_id on public.projeto_prazos(contacto_externo_id);
create index if not exists idx_projeto_especialidades_contacto_externo_id on public.projeto_especialidades(contacto_externo_id);
create index if not exists idx_projeto_aprovacoes_contacto_externo_id on public.projeto_aprovacoes(contacto_externo_id);
create index if not exists idx_projeto_tarefas_projeto_id on public.projeto_tarefas(projeto_id);
create index if not exists idx_projeto_tarefas_fase_id on public.projeto_tarefas(fase_id);
create index if not exists idx_projeto_tarefas_contacto_externo_id on public.projeto_tarefas(contacto_externo_id);

alter table public.projeto_contactos_externos enable row level security;
alter table public.projeto_tarefas enable row level security;

grant select, insert, update, delete on public.projeto_contactos_externos to authenticated;
grant select, insert, update, delete on public.projeto_tarefas to authenticated;

drop policy if exists projeto_contactos_externos_select on public.projeto_contactos_externos;
create policy projeto_contactos_externos_select on public.projeto_contactos_externos
for select to authenticated
using (current_profile_role() = any (array['administrator','manager','collaborator']));

drop policy if exists projeto_contactos_externos_manage on public.projeto_contactos_externos;
create policy projeto_contactos_externos_manage on public.projeto_contactos_externos
for all to authenticated
using (current_profile_role() = any (array['administrator','manager']))
with check (current_profile_role() = any (array['administrator','manager']));

drop policy if exists projeto_tarefas_select on public.projeto_tarefas;
create policy projeto_tarefas_select on public.projeto_tarefas
for select to authenticated using (has_project_read_access(projeto_id));

drop policy if exists projeto_tarefas_insert on public.projeto_tarefas;
create policy projeto_tarefas_insert on public.projeto_tarefas
for insert to authenticated
with check (
  current_profile_role() = any (array['administrator','manager'])
  and has_project_read_access(projeto_id)
);

drop policy if exists projeto_tarefas_update on public.projeto_tarefas;
create policy projeto_tarefas_update on public.projeto_tarefas
for update to authenticated
using (has_project_read_access(projeto_id))
with check (has_project_read_access(projeto_id));

drop policy if exists projeto_tarefas_delete on public.projeto_tarefas;
create policy projeto_tarefas_delete on public.projeto_tarefas
for delete to authenticated
using (
  current_profile_role() = any (array['administrator','manager'])
  and has_project_read_access(projeto_id)
);

-- Keep the phase link mandatory after legacy records have been assigned.
alter table public.projeto_especialidades alter column fase_id set not null;
alter table public.projeto_aprovacoes alter column fase_id set not null;
