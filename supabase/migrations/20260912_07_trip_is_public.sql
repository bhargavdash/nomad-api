-- FI-7 hardening: make public trip sharing explicit opt-in (default false).
ALTER TABLE public.trips
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;
