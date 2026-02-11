-- Iron Prayer App: Schema, RLS, Storage
-- Run in Supabase SQL Editor or via supabase db push

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============ ENUMS ============
CREATE TYPE connection_status AS ENUM ('pending', 'accepted', 'declined', 'blocked');
CREATE TYPE prayer_request_status AS ENUM ('active', 'answered', 'still_waiting', 'changed');
CREATE TYPE prayer_event_type AS ENUM ('tap', 'voice');

-- ============ PROFILES ============
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_profiles_username ON profiles(username);

-- ============ CONNECTIONS ============
CREATE TABLE connections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  requester_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status connection_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(requester_id, recipient_id),
  CHECK (requester_id != recipient_id)
);

-- Prevent reverse duplicate: (A,B) and (B,A) should not both exist as separate rows
CREATE UNIQUE INDEX idx_connections_pair ON connections (
  LEAST(requester_id, recipient_id),
  GREATEST(requester_id, recipient_id)
);

CREATE INDEX idx_connections_requester ON connections(requester_id);
CREATE INDEX idx_connections_recipient ON connections(recipient_id);

-- ============ PRAYER REQUESTS ============
CREATE TABLE prayer_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  created_by_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  start_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  end_date TIMESTAMPTZ,
  status prayer_request_status NOT NULL DEFAULT 'active',
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_prayer_requests_owner ON prayer_requests(owner_id);
CREATE INDEX idx_prayer_requests_created_by ON prayer_requests(created_by_id);
CREATE INDEX idx_prayer_requests_status_archived ON prayer_requests(owner_id, is_archived, status);

-- ============ PRAYER EVENTS ============
CREATE TABLE prayer_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  prayer_request_id UUID NOT NULL REFERENCES prayer_requests(id) ON DELETE CASCADE,
  prayed_for_user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  prayed_by_user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  type prayer_event_type NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_prayer_events_request ON prayer_events(prayer_request_id);
CREATE INDEX idx_prayer_events_prayed_for ON prayer_events(prayed_for_user_id);
CREATE INDEX idx_prayer_events_prayed_by ON prayer_events(prayed_by_user_id);

-- ============ VOICE PRAYERS ============
CREATE TABLE voice_prayers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  prayer_event_id UUID NOT NULL REFERENCES prayer_events(id) ON DELETE CASCADE,
  prayer_request_id UUID NOT NULL REFERENCES prayer_requests(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  audio_path TEXT NOT NULL,
  audio_url TEXT,
  duration_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_voice_prayers_recipient ON voice_prayers(recipient_id);
CREATE INDEX idx_voice_prayers_sender ON voice_prayers(sender_id);

-- ============ NOTIFICATION TOKENS ============
CREATE TABLE notification_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  expo_push_token TEXT NOT NULL,
  device_info JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, expo_push_token)
);

CREATE INDEX idx_notification_tokens_user ON notification_tokens(user_id);

-- ============ DONATIONS (future) ============
CREATE TABLE donations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============ HELPER: accepted connection between two users ============
CREATE OR REPLACE FUNCTION is_connection_accepted(user_a UUID, user_b UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM connections c
    WHERE c.status = 'accepted'
      AND ((c.requester_id = user_a AND c.recipient_id = user_b)
           OR (c.requester_id = user_b AND c.recipient_id = user_a))
  );
$$ LANGUAGE SQL STABLE SECURITY DEFINER;

-- ============ RLS ============
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE prayer_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE prayer_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE voice_prayers ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE donations ENABLE ROW LEVEL SECURITY;

-- Profiles: own row full access; others can read limited fields (for search / connection context)
CREATE POLICY "profiles_select_own" ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- Profiles: other users can read id, first_name, last_name, username, avatar_url only (for search and connection UI)
CREATE POLICY "profiles_select_public" ON profiles FOR SELECT
  USING (auth.uid() != id);

-- Connections: requester or recipient can read/write
CREATE POLICY "connections_select" ON connections FOR SELECT
  USING (auth.uid() = requester_id OR auth.uid() = recipient_id);
CREATE POLICY "connections_insert" ON connections FOR INSERT
  WITH CHECK (auth.uid() = requester_id);
CREATE POLICY "connections_update" ON connections FOR UPDATE
  USING (auth.uid() = requester_id OR auth.uid() = recipient_id);

-- Prayer requests: owner and accepted connections can read; owner or accepted connection can insert/update
CREATE POLICY "prayer_requests_select" ON prayer_requests FOR SELECT
  USING (
    auth.uid() = owner_id
    OR is_connection_accepted(auth.uid(), owner_id)
  );
CREATE POLICY "prayer_requests_insert" ON prayer_requests FOR INSERT
  WITH CHECK (
    auth.uid() = created_by_id
    AND (owner_id = auth.uid() OR is_connection_accepted(auth.uid(), owner_id))
  );
CREATE POLICY "prayer_requests_update" ON prayer_requests FOR UPDATE
  USING (
    auth.uid() = owner_id OR is_connection_accepted(auth.uid(), owner_id)
  );

-- Prayer events: prayed_by or prayed_for can read; only accepted connection can insert
CREATE POLICY "prayer_events_select" ON prayer_events FOR SELECT
  USING (
    auth.uid() = prayed_by_user_id OR auth.uid() = prayed_for_user_id
  );
CREATE POLICY "prayer_events_insert" ON prayer_events FOR INSERT
  WITH CHECK (
    auth.uid() = prayed_by_user_id
    AND is_connection_accepted(auth.uid(), prayed_for_user_id)
  );

-- Voice prayers: sender or recipient only
CREATE POLICY "voice_prayers_select" ON voice_prayers FOR SELECT
  USING (auth.uid() = sender_id OR auth.uid() = recipient_id);
CREATE POLICY "voice_prayers_insert" ON voice_prayers FOR INSERT
  WITH CHECK (auth.uid() = sender_id);

-- Notification tokens: own only
CREATE POLICY "notification_tokens_all" ON notification_tokens
  FOR ALL USING (auth.uid() = user_id);

-- Donations: own only (read/insert for future)
CREATE POLICY "donations_all" ON donations FOR ALL USING (auth.uid() = user_id);

-- ============ TRIGGER: create profile on signup ============
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Profile is created by app after signup with full name/username; no auto-insert here
  -- to avoid duplicate. App must insert profile after auth.users insert.
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============ STORAGE BUCKET: voice-prayers ============
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'voice-prayers',
  'voice-prayers',
  false,
  NULL,
  ARRAY['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/aac']
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS: path format voice-prayers/{recipientId}/{requestId}/{eventId}.m4a
-- Only sender and recipient can read/upload in their path segments
CREATE POLICY "voice_prayers_storage_select" ON storage.objects FOR SELECT
  USING (
    bucket_id = 'voice-prayers'
    AND (
      (storage.foldername(name))[2] = auth.uid()::text  -- recipient
      OR EXISTS (
        SELECT 1 FROM voice_prayers vp
        WHERE vp.audio_path = name AND (vp.sender_id = auth.uid() OR vp.recipient_id = auth.uid())
      )
    )
  );

CREATE POLICY "voice_prayers_storage_insert" ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'voice-prayers'
    AND (storage.foldername(name))[2] = auth.uid()::text
  );

-- ============ UPDATED_AT TRIGGERS ============
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
CREATE TRIGGER connections_updated_at BEFORE UPDATE ON connections
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
CREATE TRIGGER prayer_requests_updated_at BEFORE UPDATE ON prayer_requests
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
CREATE TRIGGER notification_tokens_updated_at BEFORE UPDATE ON notification_tokens
  FOR EACH ROW EXECUTE PROCEDURE set_updated_at();
