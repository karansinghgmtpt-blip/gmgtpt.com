import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import {
  fetchJsonWithRetry,
  isProxyHtmlResponse,
  refreshProxySessionIfNeeded,
  resolveApiUrl,
  safeParseJson,
} from '../lib/http';
import {
  registerCustomerPushToken,
  unregisterDevicePushToken,
} from '../lib/pushNotifications';
import type { AuthUser, UserRole } from '../types';

export const PORTAL_INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
export const PORTAL_INACTIVITY_WARNING_MS = 60 * 1000; // Show 60-second countdown warning at 14m

const LAST_ACTIVITY_STORAGE_KEY = 'gmg_portal_last_activity';

export type LogoutReason = 'manual' | 'inactivity' | null;

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  inactivityWarningSeconds: number | null;
  logoutReason: LogoutReason;
  timedOutRole: UserRole | null;
  signInWithGoogle: () => Promise<AuthUser>;
  setSession: (token: string, user: AuthUser) => void;
  updateUserState: (user: AuthUser) => void;
  refreshUser: () => Promise<AuthUser | null>;
  extendSession: () => Promise<void>;
  clearLogoutNotice: () => void;
  logout: (reason?: 'manual' | 'inactivity') => Promise<void>;
  apiFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredLastActivity(): number | null {
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredLastActivity(ts: number) {
  try {
    window.localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(ts));
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

function clearStoredLastActivity() {
  try {
    window.localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [inactivityWarningSeconds, setInactivityWarningSeconds] = useState<number | null>(null);
  const [logoutReason, setLogoutReason] = useState<LogoutReason>(null);
  const [timedOutRole, setTimedOutRole] = useState<UserRole | null>(null);

  const userRef = useRef<AuthUser | null>(null);
  const tokenRef = useRef<string | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const warningActiveRef = useRef<boolean>(false);
  const signingInRef = useRef<boolean>(false);
  const loggingOutRef = useRef<boolean>(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  const markActivity = useCallback((ts = Date.now()) => {
    lastActivityRef.current = ts;
    writeStoredLastActivity(ts);
  }, []);

  const clearLogoutNotice = useCallback(() => {
    setLogoutReason(null);
    setTimedOutRole(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('reason')) {
        url.searchParams.delete('reason');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore URL cleanup errors
    }
  }, []);

  const logout = useCallback(async (reason: 'manual' | 'inactivity' = 'manual') => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    const previousRole = userRef.current?.role ?? null;
    const currentToken = tokenRef.current;

    warningActiveRef.current = false;
    setInactivityWarningSeconds(null);
    clearStoredLastActivity();

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      };
      if (currentToken) {
        headers.Authorization = `Bearer ${currentToken}`;
      }
      await unregisterDevicePushToken((input, init = {}) =>
        fetch(resolveApiUrl(input), {
          ...init,
          credentials: 'include',
          headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
        })
      );
      await fetch(resolveApiUrl('/api/auth/logout'), {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ reason }),
      });
    } catch {
      // Ignore network errors on logout
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed in via Firebase
    }

    if (reason === 'inactivity') {
      setLogoutReason('inactivity');
      setTimedOutRole(previousRole);
    } else {
      setLogoutReason('manual');
      setTimedOutRole(null);
    }

    setToken(null);
    setUser(null);
    loggingOutRef.current = false;
  }, []);

  useEffect(() => {
    let active = true;
    void getRedirectResult(auth).catch((err) => {
      console.warn('Google redirect sign-in check:', err);
    });
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      try {
        // If returning to an existing session after >= 15 minutes of inactivity, terminate it immediately
        if (!signingInRef.current) {
          const storedActivity = readStoredLastActivity();
          if (storedActivity && Date.now() - storedActivity >= PORTAL_INACTIVITY_TIMEOUT_MS) {
            clearStoredLastActivity();
            try {
              await fetch(resolveApiUrl('/api/auth/logout'), {
                method: 'POST',
                credentials: 'include',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({ reason: 'inactivity' }),
              });
            } catch {
              // Ignore
            }
            if (fbUser) {
              try {
                await signOut(auth);
              } catch {
                // Ignore
              }
            }
            if (active) {
              setToken(null);
              setUser(null);
              setLogoutReason('inactivity');
              setLoading(false);
            }
            return;
          }
        }

        if (fbUser) {
          const idToken = await fbUser.getIdToken();
          const { res, data } = await fetchJsonWithRetry('/api/auth/me', {
            credentials: 'include',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'X-Requested-With': 'XMLHttpRequest',
            },
          });
          if (res.ok && active) {
            if (!readStoredLastActivity()) markActivity();
            setToken(idToken);
            setUser(data.user);
          }
        } else {
          // Restore HttpOnly cookie session on page reload
          const { res, data } = await fetchJsonWithRetry('/api/auth/me', {
            credentials: 'include',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
          });
          if (res.ok && active) {
            if (!readStoredLastActivity()) markActivity();
            setUser(data.user);
          } else if (res.status === 401 && active && data?.idleExpired) {
            clearStoredLastActivity();
            setLogoutReason('inactivity');
          }
        }
      } catch (err) {
        console.warn('Auth sync retry exhausted:', err);
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, [markActivity]);

  const signInWithGoogle = useCallback(async () => {
    signingInRef.current = true;
    try {
      let cred;
      try {
        cred = await signInWithPopup(auth, googleAuthProvider);
      } catch (fbErr: any) {
        const code = fbErr?.code || '';
        if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
          const isInIframe = typeof window !== 'undefined' && window.top !== window.self;
          if (!isInIframe) {
            await signInWithRedirect(auth, googleAuthProvider);
            return new Promise<AuthUser>(() => {});
          }
          throw new Error(
            'Google Sign-In popup was blocked in this embedded preview. Please allow popups or open this page in a new browser tab.'
          );
        }
        if (code === 'auth/popup-closed-by-user') {
          throw new Error('Google Sign-In was cancelled before completion.');
        }
        if (code === 'auth/unauthorized-domain') {
          const currentHost =
            typeof window !== 'undefined' ? window.location.hostname : 'this domain';
          const domainErr = new Error(
            `Google Sign-In is not enabled for ${currentHost} yet. Sign in with your email and password below, or contact your administrator to authorize ${currentHost}.`
          ) as Error & { code?: string };
          domainErr.code = 'auth/unauthorized-domain';
          throw domainErr;
        }
        throw new Error(fbErr?.message || 'Google Sign-In failed.');
      }
      const idToken = await cred.user.getIdToken();
      const { res, data } = await fetchJsonWithRetry('/api/auth/me', {
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      if (!res.ok) {
        throw new Error(data?.error || 'Unable to verify Google account with server.');
      }
      warningActiveRef.current = false;
      setInactivityWarningSeconds(null);
      setLogoutReason(null);
      setTimedOutRole(null);
      markActivity();
      setToken(idToken);
      setUser(data.user);
      return data.user as AuthUser;
    } finally {
      signingInRef.current = false;
    }
  }, [markActivity]);

  const setSession = useCallback(
    (newToken: string, newUser: AuthUser) => {
      warningActiveRef.current = false;
      setInactivityWarningSeconds(null);
      setLogoutReason(null);
      setTimedOutRole(null);
      markActivity();
      setToken(newToken);
      setUser(newUser);
    },
    [markActivity]
  );

  const updateUserState = useCallback((nextUser: AuthUser) => {
    setUser(nextUser);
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
      const target = resolveApiUrl(input);
      let res = await fetch(target, { ...init, credentials: 'include', headers });
      if (isProxyHtmlResponse(res)) {
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          await new Promise((resolve) => window.setTimeout(resolve, 900));
        } else {
          await refreshProxySessionIfNeeded();
        }
        res = await fetch(target, { ...init, credentials: 'include', headers });
      }
      if (res.status === 401 && userRef.current) {
        try {
          const cloneData = await res.clone().json();
          if (cloneData?.idleExpired) {
            void logout('inactivity');
          }
        } catch {
          // Ignore non-JSON 401 body
        }
      }
      return res;
    },
    [token, logout]
  );

  const extendSession = useCallback(async () => {
    warningActiveRef.current = false;
    setInactivityWarningSeconds(null);
    markActivity();
    try {
      const res = await apiFetch('/api/auth/keepalive', { method: 'POST' });
      if (res.status === 401) {
        await logout('inactivity');
      }
    } catch {
      // Keep client session active if transient network blip while user is interacting
    }
  }, [apiFetch, logout, markActivity]);

  const refreshUser = useCallback(async () => {
    const res = await apiFetch('/api/auth/me');
    if (res.ok) {
      const data = await safeParseJson(res);
      setUser(data.user);
      return data.user as AuthUser;
    }
    return null;
  }, [apiFetch]);

  // 15-minute portal inactivity tracker (Customer, Driver, and Admin portals)
  useEffect(() => {
    if (!user) {
      warningActiveRef.current = false;
      setInactivityWarningSeconds(null);
      return;
    }

    const stored = readStoredLastActivity();
    if (!stored) {
      markActivity();
    } else {
      lastActivityRef.current = Math.max(lastActivityRef.current, stored);
    }

    const handleUserActivity = () => {
      // Require explicit "Stay Signed In" confirmation once the 60s countdown modal appears
      if (warningActiveRef.current) return;
      const now = Date.now();
      if (now - lastActivityRef.current >= 3000) {
        markActivity(now);
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      const latestStored = readStoredLastActivity();
      const latest = Math.max(lastActivityRef.current, latestStored ?? 0);
      if (latest > 0 && Date.now() - latest >= PORTAL_INACTIVITY_TIMEOUT_MS) {
        void logout('inactivity');
      }
    };

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key !== LAST_ACTIVITY_STORAGE_KEY) return;
      if (e.newValue === null) {
        // Signed out from another tab
        if (userRef.current) {
          void logout('manual');
        }
        return;
      }
      const nextTs = Number(e.newValue);
      if (Number.isFinite(nextTs) && nextTs > lastActivityRef.current) {
        lastActivityRef.current = nextTs;
        if (warningActiveRef.current) {
          warningActiveRef.current = false;
          setInactivityWarningSeconds(null);
        }
      }
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
      'pointerdown',
    ];
    for (const evt of events) {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    }
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('storage', handleStorageSync);

    const intervalId = window.setInterval(() => {
      const latestStored = readStoredLastActivity();
      if (latestStored && latestStored > lastActivityRef.current) {
        lastActivityRef.current = latestStored;
      }
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = PORTAL_INACTIVITY_TIMEOUT_MS - elapsed;

      if (remaining <= 0) {
        warningActiveRef.current = false;
        setInactivityWarningSeconds(null);
        void logout('inactivity');
      } else if (remaining <= PORTAL_INACTIVITY_WARNING_MS) {
        warningActiveRef.current = true;
        setInactivityWarningSeconds(Math.max(1, Math.ceil(remaining / 1000)));
      } else if (warningActiveRef.current) {
        warningActiveRef.current = false;
        setInactivityWarningSeconds(null);
      }
    }, 1000);

    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, handleUserActivity);
      }
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('storage', handleStorageSync);
      window.clearInterval(intervalId);
    };
  }, [user, logout, markActivity]);

  // Automatically sync/refresh customer push device token on login & session restore (when permission already granted)
  useEffect(() => {
    if (!user || user.role !== 'customer') return;
    void registerCustomerPushToken(apiFetch, { requestPermission: false });
  }, [user, apiFetch]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        inactivityWarningSeconds,
        logoutReason,
        timedOutRole,
        signInWithGoogle,
        setSession,
        updateUserState,
        refreshUser,
        extendSession,
        clearLogoutNotice,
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
