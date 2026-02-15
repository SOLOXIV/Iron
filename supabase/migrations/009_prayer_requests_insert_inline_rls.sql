-- Alternative fix: inline policy so connections are read under user's own RLS
-- (SECURITY DEFINER in 008 may not bypass RLS in some Supabase configs)

DROP POLICY IF EXISTS "prayer_requests_insert" ON prayer_requests;

CREATE POLICY "prayer_requests_insert" ON prayer_requests FOR INSERT
  WITH CHECK (
    auth.uid() = created_by_id
    AND (
      owner_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM connections c
        WHERE c.status = 'accepted'
          AND ((c.requester_id = auth.uid() AND c.recipient_id = owner_id)
               OR (c.requester_id = owner_id AND c.recipient_id = auth.uid()))
      )
    )
  );
