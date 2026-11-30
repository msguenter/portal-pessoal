-- Adds an optional team member responsible for each contractual project phase.
ALTER TABLE public.projeto_prazos
  ADD COLUMN IF NOT EXISTS tecnico_responsavel text;
