-- Security & performance hardening:
--   1. Revoke direct EXECUTE on SECURITY DEFINER trigger function from PUBLIC/anon/authenticated.
--   2. Add covering indexes for unindexed foreign keys.
--   3. Rewrite existing RLS policies to use TO authenticated, (select auth.uid()),
--      and explicit WITH CHECK on UPDATE policies.

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Covering indexes for foreign keys
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS trips_user_id_idx ON public.trips (user_id);
CREATE INDEX IF NOT EXISTS stops_trip_id_idx ON public.stops (trip_id);
CREATE INDEX IF NOT EXISTS stops_day_id_idx ON public.stops (day_id);
CREATE INDEX IF NOT EXISTS expenses_paid_by_id_idx ON public.expenses (paid_by_id);
CREATE INDEX IF NOT EXISTS expense_splits_member_id_idx ON public.expense_splits (member_id);

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles: select own" ON public.profiles;
CREATE POLICY "profiles: select own"
  ON public.profiles FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "profiles: update own" ON public.profiles;
CREATE POLICY "profiles: update own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = id)
  WITH CHECK ((select auth.uid()) = id);

-- ---------------------------------------------------------------------------
-- trips
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "trips: select own" ON public.trips;
CREATE POLICY "trips: select own"
  ON public.trips FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "trips: insert own" ON public.trips;
CREATE POLICY "trips: insert own"
  ON public.trips FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "trips: update own" ON public.trips;
CREATE POLICY "trips: update own"
  ON public.trips FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "trips: delete own" ON public.trips;
CREATE POLICY "trips: delete own"
  ON public.trips FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- itinerary_days
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "itinerary_days: select via trip" ON public.itinerary_days;
CREATE POLICY "itinerary_days: select via trip"
  ON public.itinerary_days FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = itinerary_days.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "itinerary_days: insert via trip" ON public.itinerary_days;
CREATE POLICY "itinerary_days: insert via trip"
  ON public.itinerary_days FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = itinerary_days.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "itinerary_days: update via trip" ON public.itinerary_days;
CREATE POLICY "itinerary_days: update via trip"
  ON public.itinerary_days FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = itinerary_days.trip_id
        AND trips.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = itinerary_days.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "itinerary_days: delete via trip" ON public.itinerary_days;
CREATE POLICY "itinerary_days: delete via trip"
  ON public.itinerary_days FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = itinerary_days.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- stops
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "stops: select via trip" ON public.stops;
CREATE POLICY "stops: select via trip"
  ON public.stops FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = stops.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "stops: insert via trip" ON public.stops;
CREATE POLICY "stops: insert via trip"
  ON public.stops FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = stops.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "stops: update via trip" ON public.stops;
CREATE POLICY "stops: update via trip"
  ON public.stops FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = stops.trip_id
        AND trips.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = stops.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "stops: delete via trip" ON public.stops;
CREATE POLICY "stops: delete via trip"
  ON public.stops FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = stops.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- research_jobs
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "research_jobs: select via trip" ON public.research_jobs;
CREATE POLICY "research_jobs: select via trip"
  ON public.research_jobs FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trips
      WHERE trips.id = research_jobs.trip_id
        AND trips.user_id = (select auth.uid())
    )
  );
