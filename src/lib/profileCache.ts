import * as SecureStore from 'expo-secure-store';

const KEY_PREFIX = 'profile_cache_';

export type ProfileCache = {
  first_name: string;
  last_name: string;
  username: string;
};

export async function getProfileCache(userId: string): Promise<ProfileCache | null> {
  try {
    const raw = await SecureStore.getItemAsync(KEY_PREFIX + userId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProfileCache;
    return parsed && typeof parsed.first_name === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

export async function setProfileCache(userId: string, data: ProfileCache): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY_PREFIX + userId, JSON.stringify(data));
  } catch {
    // ignore
  }
}
