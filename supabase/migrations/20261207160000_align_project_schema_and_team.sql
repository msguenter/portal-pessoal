-- Align the shared Projetos schema in Dev with the established Production structure.
-- This migration is intentionally idempotent so it can also be reconciled safely
-- when the same schema is already present in another environment.
-- It does not modify user/profile records or any non-Projetos module.

-- ---------------------------------------------------------------------------
-- Projetos: missing creation timestamps
-- ---------------------------------------------------------------------------
ALTER TABLE public.projeto_prazos
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.projeto_especialidades
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.projeto_aprovacoes
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- ---------------------------------------------------------------------------
-- Projetos: restore Production defaults and nullability
-- ---------------------------------------------------------------------------
UPDATE public.projeto_prazos
SET prorrogacao_dias = 0
WHERE prorrogacao_dias IS NULL;

ALTER TABLE public.projeto_prazos
  ALTER COLUMN prorrogacao_dias SET DEFAULT 0,
  ALTER COLUMN prorrogacao_dias SET NOT NULL;

UPDATE public.projeto_especialidades
SET aplicavel = true
WHERE aplicavel IS NULL;

UPDATE public.projeto_especialidades
SET estado = 'Pendente'
WHERE estado IS NULL;

ALTER TABLE public.projeto_especialidades
  ALTER COLUMN aplicavel SET DEFAULT true,
  ALTER COLUMN aplicavel SET NOT NULL,
  ALTER COLUMN estado SET DEFAULT 'Pendente',
  ALTER COLUMN estado SET NOT NULL;

UPDATE public.projeto_aprovacoes
SET aplicavel = false
WHERE aplicavel IS NULL;

UPDATE public.projeto_aprovacoes
SET estado = 'Pendente'
WHERE estado IS NULL;

ALTER TABLE public.projeto_aprovacoes
  ALTER COLUMN aplicavel SET DEFAULT false,
  ALTER COLUMN aplicavel SET NOT NULL,
  ALTER COLUMN estado SET DEFAULT 'Pendente',
  ALTER COLUMN estado SET NOT NULL;

UPDATE public.projeto_registos
SET created_at = now()
WHERE created_at IS NULL;

ALTER TABLE public.projeto_registos
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN created_at SET NOT NULL,
  ALTER COLUMN tipo_comunicacao SET DEFAULT 'Email';

UPDATE public.projetos
SET fase_atual = 'Levantamento'
WHERE fase_atual IS NULL;

UPDATE public.projetos
SET estado = 'Não iniciada'
WHERE estado IS NULL;

UPDATE public.projetos
SET com_quem_esta = ARRAY['ARCOS'::text]
WHERE com_quem_esta IS NULL;

UPDATE public.projetos
SET created_at = now()
WHERE created_at IS NULL;

UPDATE public.projetos
SET updated_at = now()
WHERE updated_at IS NULL;

ALTER TABLE public.projetos
  ALTER COLUMN contrato DROP NOT NULL,
  ALTER COLUMN fase_atual SET DEFAULT 'Levantamento',
  ALTER COLUMN fase_atual SET NOT NULL,
  ALTER COLUMN estado SET DEFAULT 'Não iniciada',
  ALTER COLUMN estado SET NOT NULL,
  ALTER COLUMN com_quem_esta SET DEFAULT ARRAY['ARCOS'::text],
  ALTER COLUMN com_quem_esta SET NOT NULL,
  ALTER COLUMN coordenador DROP DEFAULT,
  ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN created_at SET NOT NULL,
  ALTER COLUMN updated_at SET DEFAULT now(),
  ALTER COLUMN updated_at SET NOT NULL;

-- ---------------------------------------------------------------------------
-- Equipa: email is the stable unique identifier; names may be shared.
-- Existing rows were checked: all emails are populated and unique, and all
-- current roles are valid ('coordenador' or 'tecnico').
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.equipa'::regclass
      AND conname = 'equipa_nome_key'
  ) THEN
    ALTER TABLE public.equipa
      DROP CONSTRAINT equipa_nome_key;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.equipa'::regclass
      AND conname = 'equipa_email_key'
  ) THEN
    ALTER TABLE public.equipa
      ADD CONSTRAINT equipa_email_key UNIQUE (email);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.equipa'::regclass
      AND conname = 'equipa_papel_check'
  ) THEN
    ALTER TABLE public.equipa
      ADD CONSTRAINT equipa_papel_check
      CHECK (papel IN ('coordenador', 'tecnico'));
  END IF;
END
$$;
