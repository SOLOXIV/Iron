/**
 * Generated types matching Supabase schema.
 * Replace with `supabase gen types typescript` when DB is deployed.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          first_name: string;
          last_name: string;
          username: string;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at' | 'updated_at'> & {
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
      };
      connections: {
        Row: {
          id: string;
          requester_id: string;
          recipient_id: string;
          status: 'pending' | 'accepted' | 'declined' | 'blocked';
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['connections']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['connections']['Insert']>;
      };
      prayer_requests: {
        Row: {
          id: string;
          owner_id: string;
          created_by_id: string;
          title: string;
          description: string | null;
          start_date: string;
          end_date: string | null;
          status: 'active' | 'answered' | 'still_waiting' | 'changed';
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['prayer_requests']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['prayer_requests']['Insert']>;
      };
      prayer_events: {
        Row: {
          id: string;
          prayer_request_id: string;
          prayed_for_user_id: string;
          prayed_by_user_id: string;
          type: 'tap' | 'voice';
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['prayer_events']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['prayer_events']['Insert']>;
      };
      voice_prayers: {
        Row: {
          id: string;
          prayer_event_id: string;
          prayer_request_id: string;
          sender_id: string;
          recipient_id: string;
          audio_path: string;
          audio_url: string | null;
          duration_ms: number | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['voice_prayers']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['voice_prayers']['Insert']>;
      };
      notification_tokens: {
        Row: {
          id: string;
          user_id: string;
          expo_push_token: string;
          device_info: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['notification_tokens']['Row'], 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['notification_tokens']['Insert']>;
      };
      donations: {
        Row: {
          id: string;
          user_id: string;
          provider: string;
          amount_cents: number;
          currency: string;
          status: string;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['donations']['Row'], 'id' | 'created_at'> & {
          id?: string;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['donations']['Insert']>;
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
  };
}
