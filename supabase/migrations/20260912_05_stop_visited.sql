-- FI-5: mark stops visited for the Today companion.
ALTER TABLE stops
  ADD COLUMN IF NOT EXISTS visited BOOLEAN NOT NULL DEFAULT false;
