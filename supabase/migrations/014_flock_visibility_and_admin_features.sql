-- Flock visibility for prayer requests + admin features
-- 1. Add 'flock' as a visibility_type option
-- 2. Create prayer_request_visible_to_flocks join table
-- 3. Update prayer_requests SELECT RLS to handle flock visibility
-- 4. Update create_prayer_request RPC to accept flock IDs
-- 5. Helper function for checking flock-based visibility

-- ============ ALLOW 'flock' VISIBILITY TYPE ============

-- Drop old CHECK constraint and add new one that includes 'flock'
ALTER TABLE prayer_requests DROP CONSTRAINT IF EXISTS prayer_requests_visibility_type_check;
ALTER TABLE prayer_requests ADD CONSTRAINT prayer_requests_visibility_type_check
  CHECK (visibility_type IN ('all', 'selected', 'flock'));

-- ============ FLOCK VISIBILITY JOIN TABLE ============

CREATE TABLE IF NOT EXISTS prayer_request_visible_to_flocks (
  prayer_request_id UUID NOT NULL REFERENCES prayer_requests(id) ON DELETE CASCADE,
  flock_id UUID NOT NULL REFERENCES flocks(id) ON DELETE CASCADE,
  PRIMARY KEY (prayer_request_id, flock_id)
);

CREATE INDEX IF NOT EXISTS idx_prvtf_flock ON prayer_request_visible_to_flocks(flock_id);
CREATE INDEX IF NOT EXISTS idx_prvtf_request ON prayer_request_visible_to_flocks(prayer_request_id);

ALTER TABLE prayer_request_visible_to_flocks ENABLE ROW LEVEL SECURITY;

-- SELECT: owner of the request, or active member of the referenced flock
DROP POLICY IF EXISTS "prvtf_select" ON prayer_request_visible_to_flocks;
CREATE POLICY "prvtf_select" ON prayer_request_visible_to_flocks FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM prayer_requests pr
      WHERE pr.id = prayer_request_id
        AND (pr.owner_id = auth.uid() OR pr.created_by_id = auth.uid())
    )
    OR is_flock_member_active(flock_id, auth.uid())
  );

-- INSERT: only via SECURITY DEFINER RPC (create_prayer_request)
-- We still need a policy for the RPC to work; allow creator of the request
DROP POLICY IF EXISTS "prvtf_insert" ON prayer_request_visible_to_flocks;
CREATE POLICY "prvtf_insert" ON prayer_request_visible_to_flocks FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM prayer_requests pr
      WHERE pr.id = prayer_request_id AND pr.created_by_id = auth.uid()
    )
  );

-- ============ HELPER: check if user is in any flock a prayer is shared with ============

CREATE OR REPLACE FUNCTION is_prayer_visible_to_flock_user(p_request_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM prayer_request_visible_to_flocks pvf
    JOIN flock_members fm ON fm.flock_id = pvf.flock_id
    WHERE pvf.prayer_request_id = p_request_id
      AND fm.user_id = p_user_id
      AND fm.status = 'active'
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION is_prayer_visible_to_flock_user(UUID, UUID) TO authenticated;

-- ============ UPDATE PRAYER REQUESTS SELECT RLS ============

DROP POLICY IF EXISTS "prayer_requests_select" ON prayer_requests;

CREATE POLICY "prayer_requests_select" ON prayer_requests FOR SELECT
  USING (
    -- Owner always sees their own
    auth.uid() = owner_id
    -- 'all': connections + flockmates
    OR (
      visibility_type = 'all'
      AND (
        is_connection_accepted(auth.uid(), owner_id)
        OR is_flockmate_active(auth.uid(), owner_id)
      )
    )
    -- 'selected': only explicit people
    OR (
      visibility_type = 'selected'
      AND EXISTS (
        SELECT 1 FROM prayer_request_visible_to v
        WHERE v.prayer_request_id = prayer_requests.id AND v.user_id = auth.uid()
      )
    )
    -- 'flock': members of targeted flocks + connections (special case)
    OR (
      visibility_type = 'flock'
      AND (
        is_prayer_visible_to_flock_user(prayer_requests.id, auth.uid())
        OR is_connection_accepted(auth.uid(), owner_id)
      )
    )
  );

-- ============ UPDATE create_prayer_request RPC ============
-- Add p_visible_to_flock_ids parameter

CREATE OR REPLACE FUNCTION create_prayer_request(
  p_owner_id UUID,
  p_created_by_id UUID,
  p_title TEXT,
  p_description TEXT DEFAULT NULL,
  p_start_date TIMESTAMPTZ DEFAULT NOW(),
  p_end_date TIMESTAMPTZ DEFAULT NULL,
  p_status TEXT DEFAULT 'active',
  p_visibility_type TEXT DEFAULT 'all',
  p_visible_to_user_ids UUID[] DEFAULT '{}',
  p_visible_to_flock_ids UUID[] DEFAULT '{}'
)
RETURNS SETOF prayer_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF p_created_by_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'created_by_id must match current user'
      USING ERRCODE = '42501';
  END IF;

  IF p_owner_id IS DISTINCT FROM auth.uid()
     AND NOT is_connection_accepted(auth.uid(), p_owner_id) THEN
    RAISE EXCEPTION 'Cannot create prayer request for non-connection'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO prayer_requests (
    owner_id, created_by_id, title, description,
    start_date, end_date, status, visibility_type
  )
  VALUES (
    p_owner_id, p_created_by_id, p_title, p_description,
    p_start_date, p_end_date, p_status::prayer_request_status, p_visibility_type
  )
  RETURNING id INTO v_id;

  -- Selected people visibility
  IF p_visibility_type = 'selected' AND array_length(p_visible_to_user_ids, 1) > 0 THEN
    INSERT INTO prayer_request_visible_to (prayer_request_id, user_id)
    SELECT v_id, unnest(p_visible_to_user_ids)
    ON CONFLICT DO NOTHING;
  END IF;

  -- Flock visibility
  IF p_visibility_type = 'flock' AND array_length(p_visible_to_flock_ids, 1) > 0 THEN
    INSERT INTO prayer_request_visible_to_flocks (prayer_request_id, flock_id)
    SELECT v_id, unnest(p_visible_to_flock_ids)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN QUERY SELECT * FROM prayer_requests WHERE id = v_id;
END;
$$;
