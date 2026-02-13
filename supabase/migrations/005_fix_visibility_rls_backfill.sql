-- Fix: Ensure existing prayer requests remain visible (continuity between builds)
-- Backfill any NULL visibility_type (if column was ever added without default)
UPDATE prayer_requests
SET visibility_type = 'all'
WHERE visibility_type IS NULL;

-- Recreate SELECT policy so NULL is treated as 'all' (backward compatible)
DROP POLICY IF EXISTS "prayer_requests_select" ON prayer_requests;

CREATE POLICY "prayer_requests_select" ON prayer_requests FOR SELECT
  USING (
    auth.uid() = owner_id
    OR (
      is_connection_accepted(auth.uid(), owner_id)
      AND (
        COALESCE(visibility_type, 'all') = 'all'
        OR EXISTS (
          SELECT 1 FROM prayer_request_visible_to v
          WHERE v.prayer_request_id = prayer_requests.id AND v.user_id = auth.uid()
        )
      )
    )
  );
