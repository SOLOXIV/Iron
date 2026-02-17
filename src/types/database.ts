export type ConnectionStatus = 'pending' | 'accepted' | 'declined' | 'blocked';
export type PrayerRequestStatus = 'active' | 'answered' | 'still_waiting' | 'changed';
export type PrayerEventType = 'tap' | 'voice';

export interface Profile {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  username: string;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfilePublic {
  id: string;
  first_name: string;
  last_name: string;
  username: string;
  avatar_url: string | null;
}

export interface Connection {
  id: string;
  requester_id: string;
  recipient_id: string;
  status: ConnectionStatus;
  created_at: string;
  updated_at: string;
}

export type PrayerRequestVisibility = 'all' | 'selected' | 'flock';

export interface PrayerRequest {
  id: string;
  owner_id: string;
  created_by_id: string;
  title: string;
  description: string | null;
  start_date: string;
  end_date: string | null;
  status: PrayerRequestStatus;
  is_archived: boolean;
  visibility_type: PrayerRequestVisibility;
  created_at: string;
  updated_at: string;
}

export interface PrayerEvent {
  id: string;
  prayer_request_id: string;
  prayed_for_user_id: string;
  prayed_by_user_id: string;
  type: PrayerEventType;
  created_at: string;
}

export interface PrayerRequestComment {
  id: string;
  prayer_request_id: string;
  user_id: string;
  body: string;
  created_at: string;
}

export interface VoicePrayer {
  id: string;
  prayer_event_id: string;
  prayer_request_id: string;
  sender_id: string;
  recipient_id: string;
  audio_path: string;
  audio_url: string | null;
  duration_ms: number | null;
  created_at: string;
}

export interface NotificationToken {
  id: string;
  user_id: string;
  expo_push_token: string;
  device_info: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface Donation {
  id: string;
  user_id: string;
  provider: string;
  amount_cents: number;
  currency: string;
  status: string;
  created_at: string;
}

// ============ FLOCKS ============

export type FlockMemberRole = 'admin' | 'member';
export type FlockMemberStatus = 'pending' | 'active' | 'rejected' | 'removed';

export interface Flock {
  id: string;
  name: string;
  description: string | null;
  join_code: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface FlockMember {
  flock_id: string;
  user_id: string;
  role: FlockMemberRole;
  status: FlockMemberStatus;
  created_at: string;
  updated_at: string;
}

export interface FlockMemberWithProfile extends FlockMember {
  profile: ProfilePublic;
}

export interface FlockWithMeta extends Flock {
  member_count: number;
  my_role?: FlockMemberRole;
  my_status?: FlockMemberStatus;
}

// With relations for UI
export interface ConnectionWithProfile extends Connection {
  other: ProfilePublic;
}

export interface PrayerRequestWithMeta extends PrayerRequest {
  created_by?: ProfilePublic;
  owner?: ProfilePublic;
}

export interface PrayerEventWithRequest extends PrayerEvent {
  prayer_request?: PrayerRequest;
  prayed_by?: ProfilePublic;
}

export interface VoicePrayerWithMeta extends VoicePrayer {
  sender?: ProfilePublic;
  prayer_request?: PrayerRequest;
}
