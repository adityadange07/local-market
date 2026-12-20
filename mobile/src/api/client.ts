import { Platform } from 'react-native';

const configuredBase = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
const defaultBase = Platform.OS === 'android' ? 'http://10.0.2.2:8082' : 'http://localhost:8082';
const API_BASE = (configuredBase || defaultBase).replace(/\/$/, '');

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Request failed (${response.status}).`);
  return await response.json() as T;
}
