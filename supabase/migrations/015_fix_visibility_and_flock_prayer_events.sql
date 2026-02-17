-- 1. Recreate prayer_requests SELECT RLS with 'flock' visibility type
-- 2. Fix: allow flockmates to create prayer events (pray / voice prayer)
-- 3. Add: RPC to update prayer request visibility

-- ============ 1. prayer_requests SELECT RLS ============
-- Includes all three visibility types. 'all' = connections + flockmates.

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

-- ============ 2. FIX prayer_events INSERT RLS ============
-- Allow flockmates (not just connections) to create prayer events.

DROP POLICY IF EXISTS "prayer_events_insert" ON prayer_events;

CREATE POLICY "prayer_events_insert" ON prayer_events FOR INSERT
  WITH CHECK (
    auth.uid() = prayed_by_user_id
    AND (
      is_connection_accepted(auth.uid(), prayed_for_user_id)
      OR is_flockmate_active(auth.uid(), prayed_for_user_id)
    )
  );

-- ============ 3. RPC: update_prayer_request_visibility ============
-- Atomically updates visibility_type + clears/sets the join-table rows.
-- SECURITY DEFINER so it can DELETE from join tables (no DELETE RLS needed).

CREATE OR REPLACE FUNCTION update_prayer_request_visibility(
  p_request_id UUID,
  p_visibility_type TEXT,
  p_visible_to_user_ids UUID[] DEFAULT '{}',
  p_visible_to_flock_ids UUID[] DEFAULT '{}'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner UUID;
  v_creator UUID;
BEGIN
  -- Verify caller owns or created this request
  SELECT owner_id, created_by_id INTO v_owner, v_creator
    FROM prayer_requests WHERE id = p_request_id;

  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'Prayer request not found' USING ERRCODE = '42501';
  END IF;

  IF auth.uid() IS DISTINCT FROM v_owner AND auth.uid() IS DISTINCT FROM v_creator THEN
    RAISE EXCEPTION 'Not authorized to update this request' USING ERRCODE = '42501';
  END IF;

  -- Update the visibility type
  UPDATE prayer_requests
    SET visibility_type = p_visibility_type
    WHERE id = p_request_id;

  -- Clear old join-table entries
  DELETE FROM prayer_request_visible_to
    WHERE prayer_request_id = p_request_id;

  DELETE FROM prayer_request_visible_to_flocks
    WHERE prayer_request_id = p_request_id;

  -- Insert new entries based on type
  IF p_visibility_type = 'selected' AND array_length(p_visible_to_user_ids, 1) > 0 THEN
    INSERT INTO prayer_request_visible_to (prayer_request_id, user_id)
    SELECT p_request_id, unnest(p_visible_to_user_ids)
    ON CONFLICT DO NOTHING;
  END IF;

  IF p_visibility_type = 'flock' AND array_length(p_visible_to_flock_ids, 1) > 0 THEN
    INSERT INTO prayer_request_visible_to_flocks (prayer_request_id, flock_id)
    SELECT p_request_id, unnest(p_visible_to_flock_ids)
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION update_prayer_request_visibility(UUID, TEXT, UUID[], UUID[]) TO authenticated;
