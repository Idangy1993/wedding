-- Apply on hosted Supabase only (local Docker has no auth schema).
--   psql "$DIRECT_URL" -f prisma/sql/rls.sql
-- or: npx prisma db execute --file prisma/sql/rls.sql --schema prisma/schema.prisma
--
-- Policies: a signed-in couple can CRUD rows whose wedding.owner_id = auth.uid().
-- Guest RSVP (Phase 5) must use the service role or a security-definer RPC — anon has no table access.

ALTER TABLE weddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE contact_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE households ENABLE ROW LEVEL SECURITY;
ALTER TABLE guests ENABLE ROW LEVEL SECURITY;
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE guest_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE rsvp_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_selections ENABLE ROW LEVEL SECURITY;
ALTER TABLE tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE seat_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE check_in_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE planning_tasks ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.vows_owns_wedding(target_wedding_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.weddings w
    WHERE w.id = target_wedding_id
      AND w.owner_id = auth.uid()
  );
$$;

CREATE POLICY weddings_owner ON weddings
  FOR ALL
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY contact_imports_owner ON contact_imports
  FOR ALL
  USING (public.vows_owns_wedding(wedding_id))
  WITH CHECK (public.vows_owns_wedding(wedding_id));

CREATE POLICY contacts_owner ON contacts
  FOR ALL
  USING (public.vows_owns_wedding(wedding_id))
  WITH CHECK (public.vows_owns_wedding(wedding_id));

CREATE POLICY households_owner ON households
  FOR ALL
  USING (public.vows_owns_wedding(wedding_id))
  WITH CHECK (public.vows_owns_wedding(wedding_id));

CREATE POLICY guests_owner ON guests
  FOR ALL
  USING (public.vows_owns_wedding(wedding_id))
  WITH CHECK (public.vows_owns_wedding(wedding_id));

CREATE POLICY tags_owner ON tags
  FOR ALL
  USING (public.vows_owns_wedding(wedding_id))
  WITH CHECK (public.vows_owns_wedding(wedding_id));

CREATE POLICY guest_tags_owner ON guest_tags
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM guests g
      WHERE g.id = guest_tags.guest_id
        AND public.vows_owns_wedding(g.wedding_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM guests g
      WHERE g.id = guest_tags.guest_id
        AND public.vows_owns_wedding(g.wedding_id)
    )
  );

CREATE POLICY meal_options_owner ON meal_options
  FOR ALL
  USING (public.vows_owns_wedding(wedding_id))
  WITH CHECK (public.vows_owns_wedding(wedding_id));

CREATE POLICY rsvp_responses_owner ON rsvp_responses
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM guests g
      WHERE g.id = rsvp_responses.guest_id
        AND public.vows_owns_wedding(g.wedding_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM guests g
      WHERE g.id = rsvp_responses.guest_id
        AND public.vows_owns_wedding(g.wedding_id)
    )
  );

CREATE POLICY meal_selections_owner ON meal_selections
  FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM rsvp_responses r
      JOIN guests g ON g.id = r.guest_id
      WHERE r.id = meal_selections.rsvp_response_id
        AND public.vows_owns_wedding(g.wedding_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM rsvp_responses r
      JOIN guests g ON g.id = r.guest_id
      WHERE r.id = meal_selections.rsvp_response_id
        AND public.vows_owns_wedding(g.wedding_id)
    )
  );

CREATE POLICY tables_owner ON tables
  FOR ALL
  USING (public.vows_owns_wedding(wedding_id))
  WITH CHECK (public.vows_owns_wedding(wedding_id));

CREATE POLICY seat_assignments_owner ON seat_assignments
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM tables t
      WHERE t.id = seat_assignments.table_id
        AND public.vows_owns_wedding(t.wedding_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM tables t
      WHERE t.id = seat_assignments.table_id
        AND public.vows_owns_wedding(t.wedding_id)
    )
  );

CREATE POLICY message_templates_owner ON message_templates
  FOR ALL
  USING (public.vows_owns_wedding(wedding_id))
  WITH CHECK (public.vows_owns_wedding(wedding_id));

CREATE POLICY dispatch_logs_owner ON dispatch_logs
  FOR ALL
  USING (public.vows_owns_wedding(wedding_id))
  WITH CHECK (public.vows_owns_wedding(wedding_id));

CREATE POLICY check_in_events_owner ON check_in_events
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM guests g
      WHERE g.id = check_in_events.guest_id
        AND public.vows_owns_wedding(g.wedding_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM guests g
      WHERE g.id = check_in_events.guest_id
        AND public.vows_owns_wedding(g.wedding_id)
    )
  );

CREATE POLICY planning_tasks_owner ON planning_tasks
  FOR ALL
  USING (public.vows_owns_wedding(wedding_id))
  WITH CHECK (public.vows_owns_wedding(wedding_id));
