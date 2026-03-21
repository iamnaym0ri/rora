-- Migration 028: RLS for inbox_events
ALTER TABLE inbox_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "owner_select" ON inbox_events;
CREATE POLICY "owner_select" ON inbox_events
FOR SELECT TO authenticated
USING (user_id = get_app_user_id());

DROP POLICY IF EXISTS "owner_update" ON inbox_events;
CREATE POLICY "owner_update" ON inbox_events
FOR UPDATE TO authenticated
USING (user_id = get_app_user_id())
WITH CHECK (user_id = get_app_user_id());

DROP POLICY IF EXISTS "owner_delete" ON inbox_events;
CREATE POLICY "owner_delete" ON inbox_events
FOR DELETE TO authenticated
USING (user_id = get_app_user_id());
