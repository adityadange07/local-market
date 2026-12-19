import type { ApiProblem, TokenResponse } from './contracts';

const SESSION_KEY = 'localshop.web.session.v1';
const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

export interface WebSession extends TokenResponse {}

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = 'ApiError';
  }
}

export function readSession(): WebSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as WebSession) : null;
  } catch {
    return null;
  }
}

export function writeSession(session: WebSession | null): void {
  if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else sessionStorage.removeItem(SESSION_KEY);
}

async function refreshSession(): Promise<WebSession | null> {
  const existing = readSession();
  if (!existing?.refreshToken) return null;
  const response = await fetch(`${API_BASE}/api/v1/auth/tokens/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: existing.refreshToken }),
  });
  if (!response.ok) {
    writeSession(null);
    return null;
  }
  const next = (await response.json()) as WebSession;
  writeSession(next);
  return next;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const session = readSession();
  const headers = new Headers(init.headers);
  const multipart = typeof FormData !== 'undefined' && init.body instanceof FormData;
  if (init.body && !multipart && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (session?.accessToken) headers.set('Authorization', `Bearer ${session.accessToken}`);
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });

  if (response.status === 401 && retry && session?.refreshToken) {
    const refreshed = await refreshSession();
    if (refreshed) return apiRequest<T>(path, init, false);
    window.dispatchEvent(new Event('localshop:session-expired'));
  }

  if (!response.ok) {
    let problem: ApiProblem = {};
    try {
      problem = (await response.json()) as ApiProblem;
    } catch {
      // Non-JSON errors are presented with a stable, user-safe message.
    }
    throw new ApiError(problem.message ?? `Request failed (${response.status}).`, response.status, problem.code);
  }
  if (response.status === 204) return undefined as T;
  const raw = await response.text();
  return raw ? JSON.parse(raw) as T : undefined as T;
}

export function apiPost<T>(path: string, body: unknown, headers?: HeadersInit): Promise<T> {
  return apiRequest<T>(path, { method: 'POST', headers, body: JSON.stringify(body) });
}

export function apiPut<T>(path: string, body: unknown): Promise<T> {
  return apiRequest<T>(path, { method: 'PUT', body: JSON.stringify(body) });
}

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}
