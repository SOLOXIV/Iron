-- Fix voice-prayers storage: object path is {recipientId}/{requestId}/{eventId}.m4a (no bucket prefix).
-- Allow sender to upload (INSERT); allow recipient and sender to read (SELECT).

DROP POLICY IF EXISTS "voice_prayers_storage_select" ON storage.objects;
DROP POLICY IF EXISTS "voice_prayers_storage_insert" ON storage.objects;

-- SELECT: recipient (path [1]) or row in voice_prayers where user is sender/recipient
CREATE POLICY "voice_prayers_storage_select" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'voice-prayers'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR EXISTS (
        SELECT 1 FROM voice_prayers vp
        WHERE vp.audio_path = name AND (vp.sender_id = auth.uid() OR vp.recipient_id = auth.uid())
      )
    )
  );

-- INSERT: any authenticated user (sender uploads; path = recipient_id/request_id/event_id.m4a)
CREATE POLICY "voice_prayers_storage_insert" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'voice-prayers'
    AND auth.role() = 'authenticated'
  );
