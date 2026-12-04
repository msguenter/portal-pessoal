-- Registo de bloqueios, decisões e planos de recuperação por projeto.
create table if not exists public.projeto_bloqueios_decisoes (
  id uuid primary key default gen_random_uuid(),
  projeto_id uuid not null references public.projetos(id) on delete cascade,
  tipo text not null check (tipo in ('bloqueio','decisao')),
  titulo text not null,
  descricao text,
  impacto text,
  responsavel text,
  data_limite date,
  plano_recuperacao text,
  estado text not null default 'Aberto'
    check (estado in ('Aberto','Em análise','Em resolução','Resolvido','Cancelado')),
  criado_por uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projeto_bloqueios_decisoes_projeto_estado
  on public.projeto_bloqueios_decisoes(projeto_id, estado);
create index if not exists idx_projeto_bloqueios_decisoes_data_limite
  on public.projeto_bloqueios_decisoes(data_limite)
  where estado not in ('Resolvido','Cancelado');

alter table public.projeto_bloqueios_decisoes enable row level security;
grant select, insert, update, delete on public.projeto_bloqueios_decisoes to authenticated;

drop policy if exists projeto_bloqueios_decisoes_select on public.projeto_bloqueios_decisoes;
create policy projeto_bloqueios_decisoes_select
on public.projeto_bloqueios_decisoes for select to authenticated
using (public.has_project_read_access(projeto_id));

drop policy if exists projeto_bloqueios_decisoes_insert on public.projeto_bloqueios_decisoes;
create policy projeto_bloqueios_decisoes_insert
on public.projeto_bloqueios_decisoes for insert to authenticated
with check (
  public.has_project_read_access(projeto_id)
  and (
    public.current_profile_role() in ('administrator','manager')
    or (public.current_profile_role() = 'collaborator' and tipo = 'bloqueio')
  )
  and (criado_por is null or criado_por = (select auth.uid()))
);

drop policy if exists projeto_bloqueios_decisoes_update on public.projeto_bloqueios_decisoes;
create policy projeto_bloqueios_decisoes_update
on public.projeto_bloqueios_decisoes for update to authenticated
using (
  public.current_profile_role() in ('administrator','manager')
  and public.has_project_read_access(projeto_id)
)
with check (
  public.current_profile_role() in ('administrator','manager')
  and public.has_project_read_access(projeto_id)
);

drop policy if exists projeto_bloqueios_decisoes_delete on public.projeto_bloqueios_decisoes;
create policy projeto_bloqueios_decisoes_delete
on public.projeto_bloqueios_decisoes for delete to authenticated
using (
  public.current_profile_role() in ('administrator','manager')
  and public.has_project_read_access(projeto_id)
);
