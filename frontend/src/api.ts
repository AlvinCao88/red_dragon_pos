import Constants from 'expo-constants';
import { Platform } from 'react-native';

export class ApiError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

function findServer(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured;
  if (Platform.OS === 'web') {
    // The POS server normally serves this page itself; 8081 is the Expo dev server.
    const { protocol, hostname, port, origin } = window.location;
    return port === '8081' ? `${protocol}//${hostname}:3000` : origin;
  }
  const developmentHost = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${developmentHost ?? 'localhost'}:3000`;
}

const server = findServer();
let pin = '';
export const setPin = (value: string) => {
  pin = value;
};

export async function api<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: object): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let status: number;
  let data: unknown;
  try {
    const response = await fetch(`${server}/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-pos-pin': encodeURIComponent(pin) },
      body: body && JSON.stringify(body),
      signal: controller.signal,
    });
    status = response.status;
    data = await response.json();
  } catch {
    throw new ApiError('offline');
  } finally {
    clearTimeout(timeout);
  }
  if (status >= 400) throw new ApiError((data as { error?: string }).error ?? 'server_error');
  return data as T;
}

export const errorCode = (error: unknown) => (error instanceof ApiError ? error.code : 'server_error');
