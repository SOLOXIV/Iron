import * as AppleAuthentication from 'expo-apple-authentication';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import * as QueryParams from 'expo-auth-session/build/QueryParams';
import { Linking, Platform } from 'react-native';
import { supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

/** Parse OAuth redirect URL and set session. Call from deep link handler. */
export async function createSessionFromUrl(url: string) {
  const { params, errorCode } = QueryParams.getQueryParams(url);
  if (errorCode) throw new Error(errorCode);
  const { access_token, refresh_token, code } = params;
  if (access_token && refresh_token) {
    const { error } = await supabase.auth.setSession({ access_token, refresh_token });
    if (error) throw error;
    return;
  }
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return;
  }
}

/** Sign in with Apple (iOS only). Returns true on success. */
export async function signInWithApple(): Promise<{ ok: boolean; error?: string }> {
  if (Platform.OS !== 'ios') return { ok: false, error: 'Apple Sign In is only available on iOS' };
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) {
      return { ok: false, error: 'No identity token received' };
    }
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
      nonce: credential.nonce ?? undefined,
    });
    if (error) return { ok: false, error: error.message };
    const firstName = credential.fullName?.givenName ?? '';
    const lastName = credential.fullName?.familyName ?? '';
    if (firstName || lastName) {
      await supabase.auth.updateUser({
        data: { first_name: firstName, last_name: lastName },
      });
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from('profiles').upsert(
          {
            id: user.id,
            email: user.email ?? user.id + '@temp.local',
            first_name: firstName || (user.user_metadata?.first_name ?? 'User'),
            last_name: lastName || (user.user_metadata?.last_name ?? ''),
            username: (user.user_metadata?.username as string) || (user.email?.split('@')[0]?.replace(/[^a-z0-9_]/gi, '').toLowerCase().slice(0, 16) || 'user') + '_' + user.id.replace(/-/g, '').slice(0, 8),
          },
          { onConflict: 'id' }
        );
      }
    }
    return { ok: true };
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return { ok: false, error: 'Canceled' };
    return { ok: false, error: e?.message ?? 'Apple Sign In failed' };
  }
}

/** Sign in with Google via OAuth (opens browser). Returns true on success. */
export async function signInWithGoogle(): Promise<{ ok: boolean; error?: string }> {
  try {
    const redirectTo = makeRedirectUri({
      scheme: 'iron',
      path: 'auth/callback',
    });
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    });
    if (error) return { ok: false, error: error.message };
    if (!data?.url) return { ok: false, error: 'No OAuth URL' };
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success' || !result.url) {
      return { ok: false, error: result.type === 'cancel' ? 'Canceled' : 'Sign in was cancelled' };
    }
    await createSessionFromUrl(result.url);
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? 'Google Sign In failed' };
  }
}

export function isAppleSignInAvailable(): boolean {
  return Platform.OS === 'ios';
}

/** Subscribe to deep links for OAuth callback. Returns unsubscribe. */
export function subscribeToOAuthDeepLinks(handler: (url: string) => void) {
  const sub = Linking.addEventListener('url', ({ url }) => handler(url));
  Linking.getInitialURL().then((url) => { if (url) handler(url); });
  return () => sub.remove();
}
