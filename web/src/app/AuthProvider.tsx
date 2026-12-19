import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiPost, readSession, writeSession, type WebSession } from '../api/client';

interface AuthValue {
  authenticated: boolean;
  setSession: (session: WebSession) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<WebSession | null>(() => readSession());

  useEffect(() => {
    const expire = () => {
      writeSession(null);
      setSessionState(null);
    };
    window.addEventListener('localshop:session-expired', expire);
    return () => window.removeEventListener('localshop:session-expired', expire);
  }, []);

  const value = useMemo<AuthValue>(() => ({
    authenticated: session !== null,
    setSession: (next) => {
      writeSession(next);
      setSessionState(next);
    },
    signOut: async () => {
      const current = readSession();
      try {
        if (current?.refreshToken) {
          await apiPost<void>('/api/v1/auth/tokens/revoke', { refreshToken: current.refreshToken });
        }
      } finally {
        writeSession(null);
        setSessionState(null);
      }
    },
  }), [session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
