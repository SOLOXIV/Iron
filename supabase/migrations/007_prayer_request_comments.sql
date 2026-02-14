-- Comments on prayer requests; RLS follows prayer_requests visibility

CREATE TABLE prayer_request_comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  prayer_request_id UUID NOT NULL REFERENCES prayer_requests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_prayer_request_comments_request ON prayer_request_comments(prayer_request_id);
CREATE INDEX idx_prayer_request_comments_created ON prayer_request_comments(created_at DESC);

ALTER TABLE prayer_request_comments ENABLE ROW LEVEL SECURITY;

-- Can read comments if you can read the prayer request
CREATE POLICY "prayer_request_comments_select" ON prayer_request_comments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM prayer_requests pr
      WHERE pr.id = prayer_request_comments.prayer_request_id
        AND (
          pr.owner_id = auth.uid()
          OR (
            is_connection_accepted(auth.uid(), pr.owner_id)
            AND (
              pr.visibility_type = 'all'
              OR EXISTS (
                SELECT 1 FROM prayer_request_visible_to v
                WHERE v.prayer_request_id = pr.id AND v.user_id = auth.uid()
              )
            )
          )
        )
    )
  );

-- Can insert if you can read the prayer request
CREATE POLICY "prayer_request_comments_insert" ON prayer_request_comments FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM prayer_requests pr
      WHERE pr.id = prayer_request_comments.prayer_request_id
        AND (
          pr.owner_id = auth.uid()
          OR (
            is_connection_accepted(auth.uid(), pr.owner_id)
            AND (
              pr.visibility_type = 'all'
              OR EXISTS (
                SELECT 1 FROM prayer_request_visible_to v
                WHERE v.prayer_request_id = pr.id AND v.user_id = auth.uid()
              )
            )
          )
        )
    )
  );
