# Iron — Private Prayer App

A calm, relational prayer app (iOS-first, cross-platform) built with React Native (Expo), Supabase, and Expo Notifications.

## Features

- **Real names** (first + last); unique username for search/add
- **Mutual connections only** — both must accept before sharing, praying, or voice prayers
- **Unlimited prayer requests** per person; either side of a connection can create requests for the other
- **Time-bound or status-based** requests: Active, Answered, Still Waiting, Changed
- **"I prayed"** — immediate tap; **Voice prayers** optional, replayable only by sender and recipient
- **Notifications**: daily reminder (“X people are counting on your prayers”); recipient notification when someone prays
- **Donation-ready** (no paywalls or ads)

## Setup

### 1. Environment

Copy `.env.example` to `.env` and set:

- `EXPO_PUBLIC_SUPABASE_URL` — your Supabase project URL  
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` — your Supabase anon key  

### 2. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. In the SQL Editor, run the migration:  
   `supabase/migrations/001_schema.sql`  
   This creates tables (profiles, connections, prayer_requests, prayer_events, voice_prayers, notification_tokens, donations), RLS policies, and the `voice-prayers` storage bucket.
3. Deploy the Edge Functions for push notifications:
   - `supabase functions deploy send-prayer-notification` — when someone prays for you
   - `supabase functions deploy notify-request-created` — when someone creates a prayer request for you
   - Ensure both have access to `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (set in Supabase dashboard or CLI).

### 3. Run the app

```bash
npm install
npx expo start
```

Use Expo Go on a device or run iOS/Android simulators.

## Project structure

- `App.tsx` — Root with `QueryClient`, `ToastProvider`, `NavigationContainer`, push registration
- `src/navigation/` — Auth stack, main tabs (Home, People, Create, Inbox, Settings), stack for Pray / Voice / Add People / Request detail
- `src/screens/` — All screens (Splash, Sign In/Up, Home, People, Create, Inbox, Settings, Person Pray, Voice Prayer, Add People, Prayer Request Detail)
- `src/components/` — Button, Card, Input, EmptyState, StatusPill, LoadingSkeleton
- `src/hooks/` — useAuth, useConnections, usePrayerRequests, usePrayerEvents, useDebounce
- `src/lib/` — supabase client, api (notify, register push token), notifications (Edge Function caller)
- `src/theme/` — colors, typography
- `src/types/` — database types and generated Supabase types
- `supabase/migrations/001_schema.sql` — Full schema + RLS + storage
- `supabase/functions/send-prayer-notification/` — Edge Function when someone prays for you
- `supabase/functions/notify-request-created/` — Edge Function when someone creates a prayer request for you

## Notifications

- **Push**: On login, the app registers the Expo push token with Supabase (`notification_tokens`). The Edge Function `send-prayer-notification` is invoked when a prayer event (tap or voice) is recorded; it sends “{RealName} just prayed for you about ‘{Title}'” to the recipient’s device(s).
- **Daily reminder**: Settings has a toggle and time picker for a daily reminder. For a dynamic “X people” count, schedule the reminder when the app opens using the current count (e.g. from the same query used on Home).

## Voice prayers

- Stored in Supabase Storage bucket `voice-prayers` under  
  `{recipientId}/{requestId}/{eventId}.m4a`
- RLS and storage policies restrict access to sender and recipient only.
- Playback in Inbox uses signed URLs from Storage.

## Donations

The `donations` table and RLS are in place; there is no donation UI yet. A “Support this app” entry in Settings opens a placeholder explaining donations are coming soon.

## License

Private use as desired.
