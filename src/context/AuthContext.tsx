import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { safeParseJson } from '../lib/http';
import type { AuthUser } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  signInWithGoogle: () => Promise<AuthUser>;
  setSession: (token: string, user: AuthUser) => void;
  updateUserState: (user: AuthUser) => void;
  refreshUser: () => Promise<AuthUser | null>;
  logout: () => Promise<void>;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (fbUser) {
          const idToken = await fbUser.getIdToken();
          const res = await fetch('/api/auth/me', {
            credentials: 'include',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'X-Requested-With': 'XMLHttpRequest',
            },
          });
          if (res.ok && active) {
            const data = await safeParseJson(res);
            setToken(idToken);
            setUser(data.user);
          }
        } else {
          // Restore HttpOnly cookie session on page reload
          const res = await fetch('/api/auth/me', {
            credentials: 'include',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
          });
          if (res.ok && active) {
            const data = await safeParseJson(res);
            setUser(data.user);
          }
        }
      } catch (err) {
        console.error('Auth sync failed:', err);
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    const idToken = await cred.user.getIdToken();
    const res = await fetch('/api/auth/me', {
      credentials: 'include',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
    if (!res.ok) {
      const errData = await safeParseJson(res).catch((e) => ({ error: e.message }));
      throw new Error(errData?.error || 'Unable to verify Google account with server.');
    }
    const data = await safeParseJson(res);
    setToken(idToken);
    setUser(data.user);
    return data.user as AuthUser;
  }, []);

  const setSession = useCallback((newToken: string, newUser: AuthUser) => {
    setToken(newToken);
    setUser(newUser);
  }, []);

  const updateUserState = useCallback((nextUser: AuthUser) => {
    setUser(nextUser);
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
    } catch {
      // Ignore network errors on logout
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed in via Firebase
    }
    setToken(null);
    setUser(null);
  }, []);

  const apiFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const headers = new Headers(init.headers || {});
      headers.set('X-Requested-With', 'XMLHttpRequest');
      let activeToken = token;
      if (auth.currentUser && (!activeToken || !activeToken.startsWith('gmg.'))) {
        activeToken = await auth.currentUser.getIdToken();
        setToken(activeToken);
      }
      if (activeToken) {
        headers.set('Authorization', `Bearer ${activeToken}`);
      }
      const res = await fetch(input, { ...init, credentials: 'include', headers });
      if (res.status === 502 || res.status === 503 || res.status === 504) {
        await new Promise((resolve) => window.setTimeout(resolve, 900));
        return fetch(input, { ...init, credentials: 'include', headers });
      }
      return res;
    },
    [token]
  );

  const refreshUser = useCallback(async () => {
    const res = await apiFetch('/api/auth/me');
    if (res.ok) {
      const data = await safeParseJson(res);
      setUser(data.user);
      return data.user as AuthUser;
    }
    return null;
  }, [apiFetch]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        signInWithGoogle,
        setSession,
        updateUserState,
        refreshUser,
        logout,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
