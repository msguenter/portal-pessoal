create table if not exists public.saude_registros (
  id uuid primary key default gen_random_uuid(),
  data date not null unique,
  peso_kg numeric,
  sistole integer,
  diastole integer,
  exercicio_cardio boolean not null default false,
  exercicio_forca boolean not null default false,
  consumiu_acucar boolean not null default false,
  observacoes text,
  created_at timestamptz not null default now()
);
