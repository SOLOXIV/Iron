# Iron Prayer App — Troubleshooting / ChatGPT Context Report

Use this document when something doesn’t work. Copy the whole thing (or the relevant sections) into ChatGPT so it has full context to help fix the issue.

---

## 1. Project summary

**Iron** is a private prayer app (iOS-first, cross-platform) built with:

- **React Native** via **Expo** (SDK ~54)
- **Supabase** (auth, Postgres, RLS, Storage, Edge Functions)
- **Expo Notifications** for push

Features: real names + unique username, mutual connections only, prayer requests (time-bound or status-based), “I prayed” tap, optional voice prayers (stored in Supabase Storage), push notifications (prayer received + daily reminder), donation-ready (no UI yet).

---

## 2. Tech stack and versions

- **Node / npm**: project uses `npm`
- **Expo**: ~54.0.33
- **React**: 19.1.0
- **React Native**: 0.81.5
- **Supabase JS**: @supabase/supabase-js ^2.95.3
- **React Navigation**: v7 (native, native-stack, bottom-tabs)
- **TanStack Query**: ^5.90.20
- **TypeScript**: ~5.9.2
- **Entry**: `index.ts` → `App.tsx`

---

## 3. Environment variables

### 3.1 App (Expo / React Native)

Create a **`.env`** in the project root (no `.env.example` in repo; use this as reference):

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

- **EXPO_PUBLIC_SUPABASE_URL**: Supabase project URL (Settings → API in dashboard).
- **EXPO_PUBLIC_SUPABASE_ANON_KEY**: Supabase anon/public key (same place).

Used in:

- `src/lib/supabase.ts` — Supabase client
- `src/lib/api.ts` — calls to Edge Functions (e.g. upload-voice-prayer)
- `src/lib/notifications.ts` — calls to Edge Functions for push

If either is missing or invalid, **ConfigGuard** in `App.tsx` shows: “App not configured” and tells you to set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` (e.g. for EAS Build).

### 3.2 Supabase Edge Functions (Supabase dashboard or CLI secrets)

These are **not** in `.env`; they are Supabase secrets for Edge Functions:

- **SUPABASE_URL** — same as your project URL (sometimes auto-set)
- **SUPABASE_SERVICE_ROLE_KEY** — from Supabase dashboard (Settings → API); never expose in app
- **SUPABASE_ANON_KEY** — only used by `upload-voice-prayer` (for client-style uploads if needed)

Edge Functions that need these:

- `send-prayer-notification` — SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
- `notify-request-created` — same
- `notify-new-prayer-request` — same
- `notify-comment` — same
- `notify-connection-request` — same
- `upload-voice-prayer` — SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY

---

## 4. How to run the app

```bash
npm install
npx expo start
```

Then: Expo Go on device, or iOS/Android simulators. For native builds (e.g. EAS), set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in EAS environment.

---

## 5. Project structure (important paths)

| Path | Purpose |
|------|--------|
| `App.tsx` | Root: QueryClient, ToastProvider, NavigationContainer, AuthProvider, ConfigGuard, push registration, AppState refetch, ErrorBoundary |
| `index.ts` | Registers `App` with Expo |
| `src/navigation/RootNavigator.tsx` | Auth stack vs main app; main tabs (Home, People, Create, Inbox, Settings) |
| `src/screens/*` | All screens (Splash, Sign In/Up, Home, People, Create, Inbox, Settings, Pray, Voice Prayer, Add People, Request detail) |
| `src/components/` | Button, Card, Input, EmptyState, StatusPill, LoadingSkeleton, ConfigGuard, AppErrorBoundary |
| `src/context/` | ToastContext, AuthContext |
| `src/hooks/` | useAuth, useConnections, usePrayerRequests, usePrayerEvents, useDebounce |
| `src/lib/supabase.ts` | Supabase client; Expo SecureStore for auth; `isSupabaseConfigured()` |
| `src/lib/api.ts` | registerPushToken, uploadVoicePrayer (calls Edge Function) |
| `src/lib/notifications.ts` | Invokes Edge Functions: send-prayer-notification, notify-request-created, notify-new-prayer-request, notify-comment, notify-connection-request |
| `src/theme/` | Colors, typography |
| `src/types/` | DB types / Supabase generated types |
| `supabase/migrations/001_schema.sql` | Full schema, RLS, storage bucket `voice-prayers` |
| `supabase/functions/*/index.ts` | Edge Functions (see list below) |

---

## 6. Supabase setup (required for app to work)

### 6.1 Database

1. Create a project at supabase.com.
2. In SQL Editor, run **entire** `supabase/migrations/001_schema.sql`.

This creates:

- **Enums**: connection_status, prayer_request_status, prayer_event_type
- **Tables**: profiles, connections, prayer_requests, prayer_events, voice_prayers, notification_tokens, donations
- **RLS** on all of them
- **Storage bucket**: `voice-prayers` with RLS (sender/recipient only)
- **Triggers/functions** if any (see migration file)

Profiles are tied to `auth.users(id)`; typically a trigger or app logic creates a profile on sign-up.

### 6.2 Edge Functions to deploy

Deploy and set secrets for:

1. **send-prayer-notification** — when someone prays for you (tap or voice)
2. **notify-request-created** — when someone creates a prayer request for you
3. **notify-new-prayer-request** — optional; see code
4. **notify-comment** — comments (if used)
5. **notify-connection-request** — connection requests
6. **upload-voice-prayer** — uploads audio to `voice-prayers` bucket

Deploy example:

```bash
supabase functions deploy send-prayer-notification
supabase functions deploy notify-request-created
# ... etc.
```

Ensure each has **SUPABASE_URL** and **SUPABASE_SERVICE_ROLE_KEY** (and **SUPABASE_ANON_KEY** for upload-voice-prayer if that function uses it).

---

## 7. Common failure points and checks

- **“App not configured” / blank or config screen**  
  - Missing or wrong `.env`: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`.  
  - Restart Expo after changing `.env` (`npx expo start`).

- **Auth (sign in / sign up) fails or session lost**  
  - Supabase Auth enabled in dashboard; correct URL and anon key.  
  - Profile must exist in `profiles` for `auth.users(id)`; check trigger or app code that creates profile on sign-up.

- **Supabase log: POST 400 to `/auth/v1/token?grant_type=refresh_token` with `x_sb_error_code: refresh_token_not_found`**  
  - The app sent a refresh token that Supabase Auth no longer has (revoked, expired, or from another project/backup).  
  - The app handles this by signing out locally and showing the sign-in screen. The 400 in the log is expected; user just signs in again.

- **Connections / prayer requests not loading (“not pulling from server”)**  
  - Auth init now tries **refresh first** before showing the main app. If the stored refresh token is invalid, the user is sent to sign-in and never sees the main app with a bad session (which would cause 401 or empty data).  
  - Check debug panel: `supabaseConfigured`, `hasSupabaseUrl`, and `supabaseHost` (should match your Supabase project URL host).  
  - **If all requests time out:** Check logs for `[Reachability] Supabase reachable` (ok) vs `Supabase unreachable or timed out` (network/problem). Connections timeout is 90s with one retry. Things to try: (1) Wake Supabase project in dashboard if on free tier (project may be paused). (2) Try a different network (Wi‑Fi vs cellular). (3) Confirm `supabaseHost` in logs matches your project (e.g. `xxx.supabase.co`). (4) On simulator, try a real device.

- **“Value being stored in SecureStore is larger than 2048 bytes”**  
  - Expo SecureStore has a ~2048 byte per-key limit. The Supabase session (tokens + user) often exceeds this.  
  - The app uses **chunked storage** in `src/lib/supabase.ts`: values over 2000 bytes are split across multiple SecureStore keys and reassembled on read, so the session persists correctly. No action needed; the warning should stop.

- **Database errors (RLS, missing table, enum)**  
  - Run full `001_schema.sql` in order; no partial runs.  
  - Check RLS policies and that the authenticated user has a row in `profiles`.

- **Push notifications not received**  
  - Expo push token registered: `registerPushToken` in `App.tsx` (PushRegistration).  
  - Edge Functions `send-prayer-notification` and `notify-request-created` deployed and have secrets.  
  - Device permissions for notifications; valid Expo push token in `notification_tokens` table.

- **Voice prayer upload/playback fails**  
  - Edge Function `upload-voice-prayer` deployed; bucket `voice-prayers` exists; storage RLS allows sender/recipient.  
  - App uses signed URLs from Storage for playback (e.g. Inbox).

- **Network / CORS / Edge Function 404**  
  - App uses `EXPO_PUBLIC_SUPABASE_URL` + `/functions/v1/<function-name>`.  
  - Function name must match deployed name (e.g. `send-prayer-notification`).  
  - CORS is usually handled by Supabase; if using custom domain, check Supabase docs.

- **Expo / Metro / build errors**  
  - `npm install` and `npx expo start --clear` (clear cache).  
  - Node and Expo versions as in `package.json`; try matching exact Expo SDK 54.

---

## 8. What to tell ChatGPT when something doesn’t work

Paste this report and then add:

1. **What you were doing** (e.g. “run the app”, “sign up”, “send a prayer”, “upload voice prayer”, “receive push”).
2. **What you expected** (e.g. “Home screen with my connections”).
3. **What actually happened** (e.g. “App not configured”, “white screen”, “error: …”, “no push”).
4. **Exact error message** (from terminal, Metro, device, or Supabase logs) if any.
5. **Environment**: Windows/Mac, Expo Go vs dev build vs EAS build, and whether you ran the migration and deployed the listed Edge Functions.

That context is enough for targeted fixes (env, schema, RLS, Edge Functions, or app code).
