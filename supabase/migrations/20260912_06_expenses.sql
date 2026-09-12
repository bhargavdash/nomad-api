-- FI-4: named trip members + expenses + splits (single-owner v1, no receipts).
CREATE TABLE IF NOT EXISTS trip_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  profile_id uuid,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS trip_members_trip_id_idx ON trip_members (trip_id);

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  paid_by_id uuid NOT NULL REFERENCES trip_members(id),
  amount numeric(12, 2) NOT NULL,
  currency text NOT NULL DEFAULT 'INR',
  description text NOT NULL,
  category text,
  spent_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS expenses_trip_id_idx ON expenses (trip_id);

CREATE TABLE IF NOT EXISTS expense_splits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES trip_members(id),
  share numeric(12, 2) NOT NULL
);

CREATE INDEX IF NOT EXISTS expense_splits_expense_id_idx ON expense_splits (expense_id);
