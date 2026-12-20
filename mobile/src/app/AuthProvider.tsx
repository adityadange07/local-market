import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { apiMutate, apiPost, type TokenResponse } from '@/api/client';

const REFRESH_TOKEN_KEY = 'localshop.customer.refresh.v1';
const DEVICE_ID_KEY = 'localshop.customer.device.v1';
const PUSH_REGISTRATION_KEY = 'localshop.customer.push-registration.v1';

async function getStored(key: string) {
  if (Platform.OS === 'web') return typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(key);
  return SecureStore.getItemAsync(key);
}

async function setStored(key: string, value: string) {
  if (Platform.OS === 'web') { if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(key, value); return; }
  await SecureStore.setItemAsync(key, value);
}

async function deleteStored(key: string) {
  if (Platform.OS === 'web') { if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(key); return; }
  await SecureStore.deleteItemAsync(key);
}

interface AuthContextValue {
  ready: boolean;
  tokens: TokenResponse | null;
  accessToken: string | null;
  deviceId: string;
  setTokens: (next: TokenResponse) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function createDeviceId() {
  return `android-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [tokens, setCurrentTokens] = useState<TokenResponse | null>(null);
  const [deviceId, setDeviceId] = useState('');

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [savedRefreshToken, savedDeviceId] = await Promise.all([
          getStored(REFRESH_TOKEN_KEY),
          getStored(DEVICE_ID_KEY),
        ]);
        const id = savedDeviceId ?? createDeviceId();
        if (!savedDeviceId) await setStored(DEVICE_ID_KEY, id);
        if (active) setDeviceId(id);
        if (savedRefreshToken) {
          try {
            const next = await apiPost<TokenResponse>('/api/v1/auth/tokens/refresh', { refreshToken: savedRefreshToken });
            await setStored(REFRESH_TOKEN_KEY, next.refreshToken);
            if (active) setCurrentTokens(next);
          } catch {
            await deleteStored(REFRESH_TOKEN_KEY);
          }
        }
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => { active = false; };
  }, []);

  const setTokens = useCallback(async (next: TokenResponse) => {
    await setStored(REFRESH_TOKEN_KEY, next.refreshToken);
    setCurrentTokens(next);
  }, []);

  const signOut = useCallback(async () => {
    const refreshToken = tokens?.refreshToken;
    const accessToken = tokens?.accessToken;
    setCurrentTokens(null);
    await deleteStored(REFRESH_TOKEN_KEY);
    const registrationId = await getStored(PUSH_REGISTRATION_KEY);
    if (accessToken && registrationId) await apiMutate<void>(`/api/v1/customer/devices/${encodeURIComponent(registrationId)}`, 'DELETE', undefined, accessToken).catch(() => undefined);
    await deleteStored(PUSH_REGISTRATION_KEY);
    if (refreshToken) {
      await apiPost<void>('/api/v1/auth/tokens/revoke', { refreshToken }).catch(() => undefined);
    }
  }, [tokens]);

  const value = useMemo(() => ({ ready, tokens, accessToken: tokens?.accessToken ?? null, deviceId, setTokens, signOut }), [ready, tokens, deviceId, setTokens, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
