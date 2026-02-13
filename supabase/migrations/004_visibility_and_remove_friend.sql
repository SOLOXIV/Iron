-- Add visibility for prayer requests (all vs select people)
-- Add ability to remove/delete connections (unfriend)

-- Add visibility_type to prayer_requests
ALTER TABLE prayer_requests
  ADD COLUMN IF NOT EXISTS visibility_type TEXT NOT NULL DEFAULT 'all' CHECK (visibility_type IN ('all', 'selected'));

-- Table for "visible to selected people only"
CREATE TABLE IF NOT EXISTS prayer_request_visible_to (
  prayer_request_id UUID NOT NULL REFERENCES prayer_requests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  PRIMARY KEY (prayer_request_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_prayer_request_visible_to_user ON prayer_request_visible_to(user_id);

-- RLS for prayer_request_visible_to
ALTER TABLE prayer_request_visible_to ENABLE ROW LEVEL SECURITY;

CREATE POLICY "prayer_request_visible_to_select" ON prayer_request_visible_to FOR SELECT
  USING (
    auth.uid() = user_id
    OR EXISTS (
      SELECT 1 FROM prayer_requests pr
      WHERE pr.id = prayer_request_id
        AND (pr.owner_id = auth.uid() OR pr.created_by_id = auth.uid())
    )
  );

CREATE POLICY "prayer_request_visible_to_insert" ON prayer_request_visible_to FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM prayer_requests pr
      WHERE pr.id = prayer_request_id AND pr.created_by_id = auth.uid()
    )
  );

-- Allow connections to be deleted (unfriend)
CREATE POLICY "connections_delete" ON connections FOR DELETE
  USING (auth.uid() = requester_id OR auth.uid() = recipient_id);

-- Update prayer_requests SELECT policy to respect visibility
DROP POLICY IF EXISTS "prayer_requests_select" ON prayer_requests;

CREATE POLICY "prayer_requests_select" ON prayer_requests FOR SELECT
  USING (
    auth.uid() = owner_id
    OR (
      is_connection_accepted(auth.uid(), owner_id)
      AND (
        visibility_type = 'all'
        OR EXISTS (
          SELECT 1 FROM prayer_request_visible_to v
          WHERE v.prayer_request_id = prayer_requests.id AND v.user_id = auth.uid()
        )
      )
    )
  );
