-- FI-8: women solo traveller personalization flag (default off).
ALTER TABLE trips
  ADD COLUMN IF NOT EXISTS women_solo_traveller BOOLEAN NOT NULL DEFAULT false;
