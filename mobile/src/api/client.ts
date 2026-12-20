import { Platform } from 'react-native';

const configuredBase = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
const defaultBase = Platform.OS === 'android' ? 'http://10.0.2.2:8082' : 'http://localhost:8082';
export const API_BASE = (configuredBase || defaultBase).replace(/\/$/, '');

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshExpiresAt: string;
}

export interface OtpRequestResponse { challengeId: string; message: string; }
export interface OtpVerifyResponse { verified: boolean; nextAction: string; tokens: TokenResponse; message: string; }

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Request failed (${response.status}).`);
  return await response.json() as T;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => ({})) as { message?: string };
    throw new Error(problem.message ?? `Request failed (${response.status}).`);
  }
  return await response.json() as T;
}
