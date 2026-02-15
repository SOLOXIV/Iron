-- Fix: "new row violates rls policy for table prayer_requests" when creating a request for someone else
-- Ensure is_connection_accepted has search_path and use SECURITY DEFINER helper for insert check

CREATE OR REPLACE FUNCTION is_connection_accepted(user_a UUID, user_b UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.connections c
    WHERE c.status = 'accepted'
      AND ((c.requester_id = user_a AND c.recipient_id = user_b)
           OR (c.requester_id = user_b AND c.recipient_id = user_a))
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION can_insert_prayer_request(p_owner_id UUID, p_created_by_id UUID)
RETURNS BOOLEAN AS $$
  SELECT p_created_by_id = auth.uid()
    AND (p_owner_id = auth.uid() OR is_connection_accepted(auth.uid(), p_owner_id));
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public;

DROP POLICY IF EXISTS "prayer_requests_insert" ON prayer_requests;

CREATE POLICY "prayer_requests_insert" ON prayer_requests FOR INSERT
  WITH CHECK (can_insert_prayer_request(owner_id, created_by_id));
