-- Fix: RLS blocking prayer_requests insert for "create for someone else"
-- Use RPC with SECURITY DEFINER to perform the insert - bypasses RLS, enforces checks in function

CREATE OR REPLACE FUNCTION create_prayer_request(
  p_owner_id UUID,
  p_created_by_id UUID,
  p_title TEXT,
  p_description TEXT DEFAULT NULL,
  p_start_date TIMESTAMPTZ DEFAULT NOW(),
  p_end_date TIMESTAMPTZ DEFAULT NULL,
  p_status TEXT DEFAULT 'active',
  p_visibility_type TEXT DEFAULT 'all',
  p_visible_to_user_ids UUID[] DEFAULT '{}'
)
RETURNS SETOF prayer_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row prayer_requests;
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
  RETURNING * INTO v_row;

  IF p_visibility_type = 'selected' AND array_length(p_visible_to_user_ids, 1) > 0 THEN
    INSERT INTO prayer_request_visible_to (prayer_request_id, user_id)
    SELECT v_row.id, unnest(p_visible_to_user_ids)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN QUERY SELECT v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION create_prayer_request(UUID, UUID, TEXT, TEXT, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, TEXT, UUID[]) TO authenticated;
