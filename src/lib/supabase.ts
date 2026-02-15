import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { log as diag } from './diagnostics';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

const nativeFetch = globalThis.fetch.bind(globalThis);
async function loggedFetch(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
  const method = (init?.method ?? 'GET').toUpperCase();
  let path = urlStr;
  try {
    path = new URL(urlStr).pathname || urlStr;
  } catch {
    path = String(urlStr).slice(0, 50);
  }
  diag('Fetch', 'start', 'info', { path, method });
  const start = Date.now();
  try {
    const res = await nativeFetch(input, init);
    diag('Fetch', 'done', 'info', { path, method, status: res.status, elapsed: Date.now() - start });
    return res;
  } catch (e) {
    diag('Fetch', 'error', 'error', { path, method, elapsed: Date.now() - start, err: String(e) });
    throw e;
  }
}

export const isSupabaseConfigured = (): boolean =>
  Boolean(supabaseUrl && supabaseAnonKey && supabaseUrl.startsWith('http'));

// SecureStore has a ~2048 byte limit per key. Supabase session often exceeds this.
// Chunk large values across multiple keys so the session persists reliably.
const MAX_CHUNK_BYTES = 2000;

function chunkKey(key: string, index: number): string {
  return `${key}_chunk_${index}`;
}

async function getItemChunked(key: string): Promise<string | null> {
  const first = await SecureStore.getItemAsync(key);
  if (first !== null && first !== undefined) {
    if (first !== '') return first;
  }
  const chunkBytes: Uint8Array[] = [];
  for (let i = 0; ; i++) {
    const b64 = await SecureStore.getItemAsync(chunkKey(key, i));
    if (b64 == null) break;
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let j = 0; j < binary.length; j++) bytes[j] = binary.charCodeAt(j);
    chunkBytes.push(bytes);
  }
  if (chunkBytes.length === 0) return first === '' ? null : first;
  const totalLen = chunkBytes.reduce((n, b) => n + b.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const b of chunkBytes) {
    out.set(b, offset);
    offset += b.length;
  }
  return new TextDecoder().decode(out);
}

async function setItemChunked(key: string, value: string): Promise<void> {
  const bytes = new TextEncoder().encode(value);
  if (bytes.length <= MAX_CHUNK_BYTES) {
    await SecureStore.setItemAsync(key, value);
    for (let i = 0; ; i++) {
      try {
        await SecureStore.deleteItemAsync(chunkKey(key, i));
      } catch {
        break;
      }
    }
    return;
  }
  await SecureStore.setItemAsync(key, '');
  for (let i = 0; i < bytes.length; i += MAX_CHUNK_BYTES) {
    const chunk = bytes.slice(i, i + MAX_CHUNK_BYTES);
    let binary = '';
    for (let j = 0; j < chunk.length; j++) binary += String.fromCharCode(chunk[j]!);
    const b64 = btoa(binary);
    await SecureStore.setItemAsync(chunkKey(key, Math.floor(i / MAX_CHUNK_BYTES)), b64);
  }
  const numChunks = Math.ceil(bytes.length / MAX_CHUNK_BYTES);
  for (let i = numChunks; ; i++) {
    try {
      await SecureStore.deleteItemAsync(chunkKey(key, i));
    } catch {
      break;
    }
  }
}

async function removeItemChunked(key: string, skipMain = false): Promise<void> {
  if (!skipMain) await SecureStore.deleteItemAsync(key);
  for (let i = 0; ; i++) {
    try {
      await SecureStore.deleteItemAsync(chunkKey(key, i));
    } catch {
      break;
    }
  }
}

const STORAGE_GET_TIMEOUT_MS = 5000;
function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`${label} timeout after ${ms}ms`)), ms)),
  ]);
}

const ExpoSecureStoreAdapter = {
  getItem: async (key: string) => {
    diag('Storage', 'getItem start', 'info', { key: key.slice(0, 30) });
    const start = Date.now();
    try {
      const value = await withTimeout(getItemChunked(key), STORAGE_GET_TIMEOUT_MS, 'Storage getItem');
      diag('Storage', 'getItem done', 'info', { key: key.slice(0, 30), elapsed: Date.now() - start, hasValue: !!value });
      return value;
    } catch (e) {
      diag('Storage', 'getItem error', 'error', { key: key.slice(0, 30), elapsed: Date.now() - start, err: String(e) });
      throw e;
    }
  },
  setItem: async (key: string, value: string) => {
    diag('Storage', 'setItem start (non-blocking)', 'info', { key: key.slice(0, 30), size: value?.length });
    // Persist in background so refreshSession() can resolve immediately. Chunked SecureStore
    // can take 20+ seconds and was blocking the auth client, which then blocked all REST requests.
    setItemChunked(key, value).then(
      () => diag('Storage', 'setItem done (background)', 'info', { key: key.slice(0, 30) }),
      (e) => diag('Storage', 'setItem error (background)', 'error', { key: key.slice(0, 30), err: String(e) })
    );
    // Return immediately so Supabase auth doesn't block for 20+ seconds.
  },
  removeItem: async (key: string) => removeItemChunked(key),
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  global: { fetch: loggedFetch },
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
