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

-- ---------------------------------------------------------------------------
-- Row Level Security (RLS) for FI-4 expense tables
-- ---------------------------------------------------------------------------
ALTER TABLE public.trip_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "trip_members: select via trip" ON public.trip_members;
CREATE POLICY "trip_members: select via trip"
  ON public.trip_members FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = trip_members.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "trip_members: insert via trip" ON public.trip_members;
CREATE POLICY "trip_members: insert via trip"
  ON public.trip_members FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = trip_members.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "trip_members: update via trip" ON public.trip_members;
CREATE POLICY "trip_members: update via trip"
  ON public.trip_members FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = trip_members.trip_id
        AND trips.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = trip_members.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "trip_members: delete via trip" ON public.trip_members;
CREATE POLICY "trip_members: delete via trip"
  ON public.trip_members FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = trip_members.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "expenses: select via trip" ON public.expenses;
CREATE POLICY "expenses: select via trip"
  ON public.expenses FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = expenses.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "expenses: insert via trip" ON public.expenses;
CREATE POLICY "expenses: insert via trip"
  ON public.expenses FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = expenses.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "expenses: update via trip" ON public.expenses;
CREATE POLICY "expenses: update via trip"
  ON public.expenses FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = expenses.trip_id
        AND trips.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = expenses.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "expenses: delete via trip" ON public.expenses;
CREATE POLICY "expenses: delete via trip"
  ON public.expenses FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = expenses.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

ALTER TABLE public.expense_splits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "expense_splits: select via trip" ON public.expense_splits;
CREATE POLICY "expense_splits: select via trip"
  ON public.expense_splits FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.expenses
      JOIN public.trips ON trips.id = expenses.trip_id
      WHERE expenses.id = expense_splits.expense_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "expense_splits: insert via trip" ON public.expense_splits;
CREATE POLICY "expense_splits: insert via trip"
  ON public.expense_splits FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.expenses
      JOIN public.trips ON trips.id = expenses.trip_id
      WHERE expenses.id = expense_splits.expense_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "expense_splits: update via trip" ON public.expense_splits;
CREATE POLICY "expense_splits: update via trip"
  ON public.expense_splits FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.expenses
      JOIN public.trips ON trips.id = expenses.trip_id
      WHERE expenses.id = expense_splits.expense_id
        AND trips.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.expenses
      JOIN public.trips ON trips.id = expenses.trip_id
      WHERE expenses.id = expense_splits.expense_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "expense_splits: delete via trip" ON public.expense_splits;
CREATE POLICY "expense_splits: delete via trip"
  ON public.expense_splits FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.expenses
      JOIN public.trips ON trips.id = expenses.trip_id
      WHERE expenses.id = expense_splits.expense_id
        AND trips.user_id = (select auth.uid())
    )
  );
