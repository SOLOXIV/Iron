-- Fix error 42804: "structure of query does not match function result type"
-- The previous version used RETURN QUERY SELECT v_row which returns a single composite
-- column instead of expanding into the table's columns. Use RETURN QUERY SELECT * FROM
-- prayer_requests WHERE id = ... to match RETURNS SETOF prayer_requests correctly.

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

  IF p_visibility_type = 'selected' AND array_length(p_visible_to_user_ids, 1) > 0 THEN
    INSERT INTO prayer_request_visible_to (prayer_request_id, user_id)
    SELECT v_id, unnest(p_visible_to_user_ids)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN QUERY SELECT * FROM prayer_requests WHERE id = v_id;
END;
$$;
