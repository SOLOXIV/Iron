-- Fix: "infinite recursion detected in policy for relation prayer_requests"
-- The prayer_requests SELECT policy reads prayer_request_visible_to, and the
-- prayer_request_visible_to SELECT policy reads prayer_requests → cycle.
-- Use SECURITY DEFINER helpers that read prayer_requests without going through RLS.

-- Helper: true if current user is owner or creator of this request (bypasses RLS)
CREATE OR REPLACE FUNCTION is_prayer_request_owner_or_creator(p_request_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM prayer_requests
    WHERE id = p_request_id
      AND (owner_id = auth.uid() OR created_by_id = auth.uid())
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- Helper: true if current user is creator of this request (bypasses RLS)
CREATE OR REPLACE FUNCTION is_prayer_request_creator(p_request_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM prayer_requests
    WHERE id = p_request_id AND created_by_id = auth.uid()
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- Recreate prayer_request_visible_to policies without referencing prayer_requests (no recursion)
DROP POLICY IF EXISTS "prayer_request_visible_to_select" ON prayer_request_visible_to;
CREATE POLICY "prayer_request_visible_to_select" ON prayer_request_visible_to FOR SELECT
  USING (
    auth.uid() = user_id
    OR is_prayer_request_owner_or_creator(prayer_request_id)
  );

DROP POLICY IF EXISTS "prayer_request_visible_to_insert" ON prayer_request_visible_to;
CREATE POLICY "prayer_request_visible_to_insert" ON prayer_request_visible_to FOR INSERT
  WITH CHECK (is_prayer_request_creator(prayer_request_id));
