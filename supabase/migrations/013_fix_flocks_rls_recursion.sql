-- Fix infinite-recursion in flock_members RLS policies.
--
-- Problem: flock_members_select has inline EXISTS subqueries on flock_members,
-- and flocks_select also queries flock_members inline. When Postgres evaluates
-- an RLS policy and the subquery hits the same table, it re-evaluates the
-- policy → infinite loop.
--
-- Solution: wrap all flock_members lookups used in policies into
-- SECURITY DEFINER functions, which bypass RLS.

-- ============ NEW HELPER FUNCTIONS ============

-- Check if user has *any* row in flock_members for a given flock (any status)
CREATE OR REPLACE FUNCTION is_flock_member_any(p_flock_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM flock_members fm
    WHERE fm.flock_id = p_flock_id
      AND fm.user_id  = p_user_id
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public;

-- Check if user is an active member of a given flock
CREATE OR REPLACE FUNCTION is_flock_member_active(p_flock_id UUID, p_user_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM flock_members fm
    WHERE fm.flock_id = p_flock_id
      AND fm.user_id  = p_user_id
      AND fm.status   = 'active'
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION is_flock_member_any(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION is_flock_member_active(UUID, UUID) TO authenticated;

-- ============ RECREATE POLICIES ============

-- 1) flocks SELECT — was using inline flock_members query.
--    Also allow the creator to see their own flock immediately (before
--    the flock_members admin row is inserted).
DROP POLICY IF EXISTS "flocks_select" ON flocks;
CREATE POLICY "flocks_select" ON flocks FOR SELECT
  USING (
    created_by = auth.uid()
    OR is_flock_member_any(id, auth.uid())
  );

-- 2) flock_members SELECT — the main offender
DROP POLICY IF EXISTS "flock_members_select" ON flock_members;
CREATE POLICY "flock_members_select" ON flock_members FOR SELECT
  USING (
    -- You can always see your own row
    user_id = auth.uid()
    -- Active members can see other active members of same flock
    OR (
      status = 'active'
      AND is_flock_member_active(flock_id, auth.uid())
    )
    -- Admins can see pending members
    OR (
      status = 'pending'
      AND is_flock_admin(flock_id, auth.uid())
    )
  );

-- 3) flock_members UPDATE — is_flock_admin is already SECURITY DEFINER,
--    so this one was fine, but let's recreate for consistency / clarity
DROP POLICY IF EXISTS "flock_members_update" ON flock_members;
CREATE POLICY "flock_members_update" ON flock_members FOR UPDATE
  USING (
    is_flock_admin(flock_id, auth.uid())
    OR user_id = auth.uid()
  )
  WITH CHECK (
    is_flock_admin(flock_id, auth.uid())
    OR (user_id = auth.uid() AND status = 'removed')
  );

-- 4) flock_members INSERT — the subquery on `flocks` was safe by itself,
--    but flocks_select (before this fix) queried flock_members inline,
--    creating a cross-table loop.  Now that flocks_select uses
--    is_flock_member_any (SECURITY DEFINER), the chain is broken.
--    Recreate anyway for clarity.
DROP POLICY IF EXISTS "flock_members_insert" ON flock_members;
CREATE POLICY "flock_members_insert" ON flock_members FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND (
      -- Normal join request
      (status = 'pending' AND role = 'member')
      -- Creator bootstrapping themselves as admin
      OR (
        status = 'active' AND role = 'admin'
        AND EXISTS (SELECT 1 FROM flocks f WHERE f.id = flock_id AND f.created_by = auth.uid())
      )
    )
  );
