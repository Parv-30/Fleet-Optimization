import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

/**
 * Fake authentication -- explicitly cosmetic, per product decision. No
 * credential is ever validated: any (or empty) email/password submitted to
 * the login form succeeds. This exists purely so the marketing site can
 * gate "real product" pages (Voyage Setup, Results) behind a login step,
 * matching a real SaaS's shape, without standing up actual auth. Do not
 * add real validation here without also adding a real backend for it.
 */
const STORAGE_KEY = 'qfleet-auth';

interface AuthContextValue {
  isLoggedIn: boolean;
  login: () => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getInitialAuth(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(getInitialAuth);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, isLoggedIn ? 'true' : 'false');
    } catch {
      // ignore write failures (private browsing, etc.)
    }
  }, [isLoggedIn]);

  const login = useCallback(() => setIsLoggedIn(true), []);
  const logout = useCallback(() => setIsLoggedIn(false), []);

  return (
    <AuthContext.Provider value={{ isLoggedIn, login, logout }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
