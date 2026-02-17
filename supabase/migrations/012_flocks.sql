-- Flocks: community groups where members can see each other's prayer requests
-- without needing 1:1 connections.

-- ============ TABLES ============

CREATE TABLE flocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  join_code TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_flocks_join_code ON flocks(join_code);
CREATE INDEX idx_flocks_created_by ON flocks(created_by);

CREATE TABLE flock_members (
  flock_id UUID NOT NULL REFERENCES flocks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'rejected', 'removed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (flock_id, user_id)
);

CREATE INDEX idx_flock_members_user_status ON flock_members(user_id, status);
CREATE INDEX idx_flock_members_flock_status ON flock_members(flock_id, status);

-- updated_at triggers
CREATE TRIGGER flocks_updated_at BEFORE UPDATE ON flocks
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
CREATE TRIGGER flock_members_updated_at BEFORE UPDATE ON flock_members
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();

-- ============ HELPER FUNCTIONS ============

CREATE OR REPLACE FUNCTION is_flock_admin(p_flock_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM flock_members fm
    WHERE fm.flock_id = p_flock_id
      AND fm.user_id = p_user_id
      AND fm.status = 'active'
      AND fm.role = 'admin'
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION is_flockmate_active(user_a UUID, user_b UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1
    FROM flock_members fa
    JOIN flock_members fb ON fa.flock_id = fb.flock_id
    WHERE fa.user_id = user_a AND fa.status = 'active'
      AND fb.user_id = user_b AND fb.status = 'active'
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- ============ RLS ============

ALTER TABLE flocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE flock_members ENABLE ROW LEVEL SECURITY;

-- Flocks: SELECT if user is a member (any status) of that flock
CREATE POLICY "flocks_select" ON flocks FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM flock_members fm
      WHERE fm.flock_id = flocks.id AND fm.user_id = auth.uid()
    )
  );

-- Flocks: INSERT if created_by = current user
CREATE POLICY "flocks_insert" ON flocks FOR INSERT
  WITH CHECK (created_by = auth.uid());

-- Flocks: UPDATE only by active admin
CREATE POLICY "flocks_update" ON flocks FOR UPDATE
  USING (is_flock_admin(id, auth.uid()));

-- Flocks: DELETE only by active admin
CREATE POLICY "flocks_delete" ON flocks FOR DELETE
  USING (is_flock_admin(id, auth.uid()));

-- Flock members: SELECT
-- Active members can see other active members; admins can also see pending
CREATE POLICY "flock_members_select" ON flock_members FOR SELECT
  USING (
    -- You can always see your own row
    user_id = auth.uid()
    -- Active members can see other active members of same flock
    OR (
      status = 'active'
      AND EXISTS (
        SELECT 1 FROM flock_members me
        WHERE me.flock_id = flock_members.flock_id
          AND me.user_id = auth.uid()
          AND me.status = 'active'
      )
    )
    -- Admins can see pending members too
    OR (
      status = 'pending'
      AND is_flock_admin(flock_id, auth.uid())
    )
  );

-- Flock members: INSERT (request to join)
-- User can only insert themselves with status='pending', role='member'
-- OR the flock creator inserts themselves as admin+active during flock creation
CREATE POLICY "flock_members_insert" ON flock_members FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND (
      -- Normal join request: must be pending + member
      (status = 'pending' AND role = 'member')
      -- Creator bootstrapping: active + admin, but only if they created the flock
      OR (
        status = 'active' AND role = 'admin'
        AND EXISTS (SELECT 1 FROM flocks f WHERE f.id = flock_id AND f.created_by = auth.uid())
      )
    )
  );

-- Flock members: UPDATE
-- Admin can update others (approve/deny/remove)
-- User can update their own row (leave: set status='removed')
CREATE POLICY "flock_members_update" ON flock_members FOR UPDATE
  USING (
    -- Admin of the flock
    is_flock_admin(flock_id, auth.uid())
    -- Or updating your own row
    OR user_id = auth.uid()
  )
  WITH CHECK (
    -- Admin can set any valid status/role
    is_flock_admin(flock_id, auth.uid())
    -- Self-update: can only set status to 'removed' (leave)
    OR (user_id = auth.uid() AND status = 'removed')
  );

-- ============ UPDATE PRAYER REQUESTS SELECT POLICY ============
-- Add flockmate visibility for visibility_type='all' ONLY.
-- visibility_type='selected' remains strict: only prayer_request_visible_to.

DROP POLICY IF EXISTS "prayer_requests_select" ON prayer_requests;

CREATE POLICY "prayer_requests_select" ON prayer_requests FOR SELECT
  USING (
    -- Owner can always see their own requests
    auth.uid() = owner_id
    OR (
      -- For 'all' visibility: accepted connection OR active flockmate
      visibility_type = 'all'
      AND (
        is_connection_accepted(auth.uid(), owner_id)
        OR is_flockmate_active(auth.uid(), owner_id)
      )
    )
    OR (
      -- For 'selected' visibility: only explicit entries (unchanged)
      visibility_type = 'selected'
      AND EXISTS (
        SELECT 1 FROM prayer_request_visible_to v
        WHERE v.prayer_request_id = prayer_requests.id AND v.user_id = auth.uid()
      )
    )
  );

-- ============ LOOKUP FLOCK BY JOIN CODE (public-ish) ============
-- Users need to find a flock by join_code before they're a member,
-- so we use a SECURITY DEFINER function that bypasses RLS.

CREATE OR REPLACE FUNCTION lookup_flock_by_code(p_join_code TEXT)
RETURNS TABLE(id UUID, name TEXT, description TEXT, member_count BIGINT)
LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    f.id,
    f.name,
    f.description,
    (SELECT COUNT(*) FROM flock_members fm WHERE fm.flock_id = f.id AND fm.status = 'active') AS member_count
  FROM flocks f
  WHERE f.join_code = p_join_code
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION lookup_flock_by_code(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION is_flock_admin(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION is_flockmate_active(UUID, UUID) TO authenticated;
