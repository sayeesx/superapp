import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { useSessionStore } from '../store/session.store';

function extractHostFromUri(uri?: string | null): string | null {
  if (!uri) return null;
  const cleaned = uri.replace(/^https?:\/\//i, '').replace(/^exp:\/\//i, '');
  const host = cleaned.split(':')[0]?.split('/')[0]?.trim();
  if (!host || host === 'localhost' || host === '127.0.0.1') return null;
  return host;
}

function resolveMobileApiBase(): string {
  // 1. Prefer Expo Go / Dev Client hostUri (always works in RN New Architecture / SDK 58)
  if (Platform.OS !== 'web') {
    const expoHost =
      extractHostFromUri(Constants.expoConfig?.hostUri) ||
      extractHostFromUri(
        (Constants as unknown as { manifest2?: { extra?: { expoClient?: { hostUri?: string } } } })
          .manifest2?.extra?.expoClient?.hostUri,
      ) ||
      extractHostFromUri(Constants.linkingUri);

    if (expoHost) {
      return `http://${expoHost}:4100/v1`;
    }
  }

  // 2. Explicit EXPO_PUBLIC_API_URL (e.g. apps/mobile/.env -> http://192.168.1.107:4100/v1)
  const configured = process.env['EXPO_PUBLIC_API_URL']?.trim();
  if (configured && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(configured)) {
    return configured.replace(/\/$/, '');
  }

  // 3. Web LAN host or Android Emulator fallback
  if (Platform.OS === 'web') {
    const webLoc = (globalThis as { location?: { hostname?: string } }).location;
    const host = webLoc?.hostname;
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:4100/v1`;
    }
  } else if (Platform.OS === 'android') {
    return 'http://10.0.2.2:4100/v1';
  }

  return (configured || 'http://localhost:4100/v1').replace(/\/$/, '');
}

export const MOBILE_API_BASE = resolveMobileApiBase();

export async function mobileApiRequest<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown; idempotencyKey?: string } = {},
): Promise<T> {
  const token = useSessionStore.getState().accessToken;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

  const url = `${MOBILE_API_BASE}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Network error';
    throw new Error(`Could not connect to ${MOBILE_API_BASE}: ${detail}`);
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    throw new Error(data.message || `API Error ${res.status}`);
  }
  return data as T;
}
