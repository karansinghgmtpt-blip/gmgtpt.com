import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signOut,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import {
  clearWorkspaceAccessToken,
  IDENTITY_SCOPES,
  preloadGoogleWorkspaceOAuth,
  requestGoogleTokenViaGis,
} from '../lib/googleWorkspaceAuth';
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

export const DEFAULT_INACTIVITY_TIMEOUT_SECONDS = 8 * 60 * 60; // 8 hours
export const PORTAL_INACTIVITY_TIMEOUT_MS = DEFAULT_INACTIVITY_TIMEOUT_SECONDS * 1000;
export const PORTAL_INACTIVITY_WARNING_MS = 60 * 1000; // Warn 60 seconds before sign-out
const BACKGROUND_REFRESH_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

const LAST_ACTIVITY_STORAGE_KEY = 'gmg_portal_last_activity';

export function formatIdleDurationLabel(seconds: number): string {
  const safeSec = Math.max(60, Math.round(seconds || DEFAULT_INACTIVITY_TIMEOUT_SECONDS));
  const mins = Math.max(1, Math.round(safeSec / 60));
  if (mins >= 60 && mins % 60 === 0) {
    const hrs = mins / 60;
    return `${hrs} hour${hrs === 1 ? '' : 's'}`;
  }
  return `${mins} minute${mins === 1 ? '' : 's'}`;
}

export type LogoutReason = 'manual' | 'inactivity' | null;

export interface SessionInitOptions {
  persistent?: boolean;
  idleTimeoutSeconds?: number;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  inactivityWarningSeconds: number | null;
  idleTimeoutSeconds: number;
  persistentSession: boolean;
  logoutReason: LogoutReason;
  timedOutRole: UserRole | null;
  signInWithGoogle: (keepSignedIn?: boolean) => Promise<AuthUser>;
  setSession: (token: string, user: AuthUser, options?: SessionInitOptions) => void;
  updateUserState: (user: AuthUser) => void;
  updateSessionPolicy: (nextIdleTimeoutSeconds?: number) => void;
  refreshUser: () => Promise<AuthUser | null>;
  extendSession: () => Promise<void>;
  clearLogoutNotice: () => void;
  logout: (reason?: 'manual' | 'inactivity') => Promise<void>;
  signOutAllDevices: () => Promise<void>;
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
  const [idleTimeoutSeconds, setIdleTimeoutSeconds] = useState<number>(
    DEFAULT_INACTIVITY_TIMEOUT_SECONDS
  );
  const [persistentSession, setPersistentSession] = useState<boolean>(false);
  const [logoutReason, setLogoutReason] = useState<LogoutReason>(null);
  const [timedOutRole, setTimedOutRole] = useState<UserRole | null>(null);

  const userRef = useRef<AuthUser | null>(null);
  const tokenRef = useRef<string | null>(null);
  const idleTimeoutSecondsRef = useRef<number>(DEFAULT_INACTIVITY_TIMEOUT_SECONDS);
  const persistentSessionRef = useRef<boolean>(false);
  const lastActivityRef = useRef<number>(Date.now());
  const warningActiveRef = useRef<boolean>(false);
  const signingInRef = useRef<boolean>(false);
  const loggingOutRef = useRef<boolean>(false);
  const refreshPromiseRef = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    idleTimeoutSecondsRef.current = idleTimeoutSeconds;
  }, [idleTimeoutSeconds]);

  useEffect(() => {
    persistentSessionRef.current = persistentSession;
  }, [persistentSession]);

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

  const applyServerSessionMeta = useCallback(
    (data: any, fallbackToken?: string | null) => {
      if (typeof data?.idleTimeoutSeconds === 'number' && data.idleTimeoutSeconds >= 60) {
        idleTimeoutSecondsRef.current = data.idleTimeoutSeconds;
        setIdleTimeoutSeconds(data.idleTimeoutSeconds);
      }
      if (typeof data?.persistent === 'boolean') {
        persistentSessionRef.current = data.persistent;
        setPersistentSession(data.persistent);
      }
      if (typeof data?.token === 'string' && data.token) {
        tokenRef.current = data.token;
        setToken(data.token);
      } else if (fallbackToken) {
        tokenRef.current = fallbackToken;
        setToken(fallbackToken);
      }
      if (data?.user) {
        userRef.current = data.user;
        setUser(data.user);
      }
    },
    []
  );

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
      clearWorkspaceAccessToken();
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

    persistentSessionRef.current = false;
    setPersistentSession(false);
    tokenRef.current = null;
    setToken(null);
    userRef.current = null;
    setUser(null);
    loggingOutRef.current = false;
  }, []);

  const trySilentRefresh = useCallback(async (): Promise<boolean> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const promise = (async () => {
      try {
        const res = await fetch(resolveApiUrl('/api/auth/refresh'), {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({}),
        });
        if (!res.ok) {
          if (res.status === 401) {
            const data = await safeParseJson(res);
            if (data?.sessionRevoked) {
              clearStoredLastActivity();
              persistentSessionRef.current = false;
              setPersistentSession(false);
              tokenRef.current = null;
              setToken(null);
              userRef.current = null;
              setUser(null);
              setLogoutReason('manual');
            }
          }
          return false;
        }
        const data = await safeParseJson(res);
        if (!data?.user) return false;
        warningActiveRef.current = false;
        setInactivityWarningSeconds(null);
        setLogoutReason(null);
        setTimedOutRole(null);
        markActivity();
        applyServerSessionMeta(data);
        return true;
      } catch {
        // Short network blip: never sign the user out
        return false;
      } finally {
        refreshPromiseRef.current = null;
      }
    })();

    refreshPromiseRef.current = promise;
    return promise;
  }, [applyServerSessionMeta, markActivity]);

  useEffect(() => {
    let active = true;
    void preloadGoogleWorkspaceOAuth().catch(() => null);
    void getRedirectResult(auth).catch((err) => {
      console.warn('Google redirect sign-in check:', err);
    });

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (signingInRef.current) {
          return;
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
            markActivity();
            applyServerSessionMeta(data, idToken);
          } else if (res.status === 401 && active) {
            if (data?.idleExpired) {
              clearStoredLastActivity();
              setLogoutReason('inactivity');
            } else {
              const refreshed = await trySilentRefresh();
              if (!refreshed && active && data?.sessionRevoked) {
                setToken(null);
                setUser(null);
              }
            }
          }
        } else {
          // Restore HttpOnly cookie session on page reload or reopen
          const { res, data } = await fetchJsonWithRetry('/api/auth/me', {
            credentials: 'include',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
          });
          if (res.ok && active) {
            markActivity();
            applyServerSessionMeta(data);
          } else if (res.status === 401 && active) {
            if (data?.sessionRevoked) {
              clearStoredLastActivity();
              setPersistentSession(false);
              setToken(null);
              setUser(null);
            } else if (data?.idleExpired) {
              clearStoredLastActivity();
              setPersistentSession(false);
              setToken(null);
              setUser(null);
              setLogoutReason('inactivity');
            } else {
              // Attempt silent refresh using 30-day HttpOnly gmg_refresh cookie
              await trySilentRefresh();
            }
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
  }, [applyServerSessionMeta, markActivity, trySilentRefresh]);

  const signInWithGoogle = useCallback(
    async (keepSignedIn = false) => {
      signingInRef.current = true;
      try {
        const gisResult = await requestGoogleTokenViaGis({
          scopes: IDENTITY_SCOPES,
          prompt: 'select_account',
          storeAsWorkspaceSession: false,
        });

        const { res, data } = await fetchJsonWithRetry('/api/auth/google-gis', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-Keep-Signed-In': keepSignedIn ? '1' : '0',
          },
          body: JSON.stringify({
            accessToken: gisResult.accessToken,
            keepSignedIn,
          }),
        });
        if (!res.ok) {
          throw new Error(data?.error || 'Unable to verify Google account with server.');
        }
        warningActiveRef.current = false;
        setInactivityWarningSeconds(null);
        setLogoutReason(null);
        setTimedOutRole(null);
        markActivity();
        applyServerSessionMeta(
          {
            ...data,
            persistent: typeof data?.persistent === 'boolean' ? data.persistent : keepSignedIn,
          },
          data.token
        );
        return data.user as AuthUser;
      } finally {
        signingInRef.current = false;
      }
    },
    [applyServerSessionMeta, markActivity]
  );

  const setSession = useCallback(
    (newToken: string, newUser: AuthUser, options?: SessionInitOptions) => {
      warningActiveRef.current = false;
      setInactivityWarningSeconds(null);
      setLogoutReason(null);
      setTimedOutRole(null);
      markActivity();
      if (typeof options?.idleTimeoutSeconds === 'number' && options.idleTimeoutSeconds >= 60) {
        idleTimeoutSecondsRef.current = options.idleTimeoutSeconds;
        setIdleTimeoutSeconds(options.idleTimeoutSeconds);
      }
      if (typeof options?.persistent === 'boolean') {
        persistentSessionRef.current = options.persistent;
        setPersistentSession(options.persistent);
      }
      tokenRef.current = newToken;
      setToken(newToken);
      userRef.current = newUser;
      setUser(newUser);
    },
    [markActivity]
  );

  const updateUserState = useCallback((nextUser: AuthUser) => {
    userRef.current = nextUser;
    setUser(nextUser);
  }, []);

  const updateSessionPolicy = useCallback((nextIdleTimeoutSeconds?: number) => {
    if (typeof nextIdleTimeoutSeconds === 'number' && nextIdleTimeoutSeconds >= 60) {
      idleTimeoutSecondsRef.current = nextIdleTimeoutSeconds;
      setIdleTimeoutSeconds(nextIdleTimeoutSeconds);
    }
  }, []);

  const signOutAllDevices = useCallback(async () => {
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
      await fetch(resolveApiUrl('/api/auth/logout-all'), {
        method: 'POST',
        credentials: 'include',
        headers,
      });
    } catch {
      // Ignore transient failure during revoke
    }
    try {
      await signOut(auth);
    } catch {
      // Ignore if not Firebase signed in
    }
    persistentSessionRef.current = false;
    setPersistentSession(false);
    tokenRef.current = null;
    setToken(null);
    userRef.current = null;
    setUser(null);
    setLogoutReason('manual');
    setTimedOutRole(null);
  }, []);

  const apiFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      if (userRef.current && !warningActiveRef.current) {
        markActivity();
      }

      const executeRequest = async (overrideToken?: string | null) => {
        const headers = new Headers(init.headers || {});
        headers.set('X-Requested-With', 'XMLHttpRequest');
        if (!headers.has('Content-Type') && typeof init.body === 'string') {
          const trimmedBody = init.body.trim();
          if (trimmedBody.startsWith('{') || trimmedBody.startsWith('[')) {
            headers.set('Content-Type', 'application/json');
          }
        }
        let activeToken = overrideToken !== undefined ? overrideToken : tokenRef.current;
        if (auth.currentUser && (!activeToken || !activeToken.startsWith('gmg.'))) {
          try {
            activeToken = await auth.currentUser.getIdToken();
            tokenRef.current = activeToken;
            setToken(activeToken);
          } catch {
            // Fall back to existing token/cookie if Firebase refresh has a brief network blip
          }
        }
        if (activeToken) {
          headers.set('Authorization', `Bearer ${activeToken}`);
        }
        const target = resolveApiUrl(input);
        let response = await fetch(target, { ...init, credentials: 'include', headers });
        if (isProxyHtmlResponse(response)) {
          if (response.status === 502 || response.status === 503 || response.status === 504) {
            await new Promise((resolve) => window.setTimeout(resolve, 900));
          } else {
            await refreshProxySessionIfNeeded();
          }
          response = await fetch(target, { ...init, credentials: 'include', headers });
        }
        return response;
      };

      let res = await executeRequest();

      if (res.status === 401 && userRef.current) {
        try {
          const cloneData = await res.clone().json();
          if (cloneData?.sessionRevoked) {
            void logout('manual');
            return res;
          }
          if (cloneData?.idleExpired) {
            void logout('inactivity');
            return res;
          }
          // Try a single silent refresh using 30-day HttpOnly refresh cookie before treating as logged out
          const refreshed = await trySilentRefresh();
          if (refreshed) {
            res = await executeRequest(tokenRef.current);
          }
        } catch {
          // Ignore non-JSON 401 body
        }
      }

      return res;
    },
    [logout, markActivity, trySilentRefresh]
  );

  const extendSession = useCallback(async () => {
    warningActiveRef.current = false;
    setInactivityWarningSeconds(null);
    markActivity();
    try {
      const res = await apiFetch('/api/auth/keepalive', { method: 'POST' });
      if (res.ok) {
        const data = await safeParseJson(res);
        applyServerSessionMeta(data);
      } else if (res.status === 401) {
        const data = await safeParseJson(res);
        if (data?.idleExpired || data?.sessionRevoked) {
          await logout(data?.idleExpired ? 'inactivity' : 'manual');
        }
      }
    } catch {
      // Keep client session active during transient network loss
    }
  }, [apiFetch, applyServerSessionMeta, logout, markActivity]);

  const refreshUser = useCallback(async () => {
    const res = await apiFetch('/api/auth/me');
    if (res.ok) {
      const data = await safeParseJson(res);
      applyServerSessionMeta(data);
      return data.user as AuthUser;
    }
    return null;
  }, [apiFetch, applyServerSessionMeta]);

  // Background silent refresh / keepalive so active use never triggers an unexpected expiry
  useEffect(() => {
    if (!user) return;
    const bgInterval = window.setInterval(() => {
      if (!userRef.current) return;
      if (persistentSessionRef.current) {
        void trySilentRefresh();
        return;
      }
      const idleLimitMs = idleTimeoutSecondsRef.current * 1000;
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed < idleLimitMs && !warningActiveRef.current) {
        void apiFetch('/api/auth/keepalive', { method: 'POST' })
          .then(async (res) => {
            if (res.ok) {
              const data = await safeParseJson(res);
              applyServerSessionMeta(data);
            }
          })
          .catch(() => {
            // Short network loss must never trigger sign-out
          });
      }
    }, BACKGROUND_REFRESH_INTERVAL_MS);

    return () => window.clearInterval(bgInterval);
  }, [user, apiFetch, applyServerSessionMeta, trySilentRefresh]);

  // Configurable portal inactivity tracker (skipped when "Keep me signed in on this device" is active)
  useEffect(() => {
    if (!user) {
      warningActiveRef.current = false;
      setInactivityWarningSeconds(null);
      return;
    }

    if (persistentSession) {
      warningActiveRef.current = false;
      setInactivityWarningSeconds(null);
      markActivity();
      return;
    }

    const stored = readStoredLastActivity();
    if (!stored) {
      markActivity();
    } else {
      lastActivityRef.current = Math.max(lastActivityRef.current, stored);
    }

    const handleUserActivity = () => {
      // Require explicit "Stay signed in" confirmation once the 60s countdown modal appears
      if (warningActiveRef.current) return;
      const now = Date.now();
      if (now - lastActivityRef.current >= 2000) {
        markActivity(now);
      }
    };

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key !== LAST_ACTIVITY_STORAGE_KEY) return;
      if (e.newValue === null) {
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
      'click',
      'mousedown',
      'keydown',
      'input',
      'scroll',
      'touchstart',
      'pointerdown',
      'popstate',
      'hashchange',
    ];
    for (const evt of events) {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    }
    window.addEventListener('storage', handleStorageSync);

    const intervalId = window.setInterval(() => {
      const latestStored = readStoredLastActivity();
      if (latestStored && latestStored > lastActivityRef.current) {
        lastActivityRef.current = latestStored;
      }
      const timeoutMs = idleTimeoutSecondsRef.current * 1000;
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = timeoutMs - elapsed;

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
      window.removeEventListener('storage', handleStorageSync);
      window.clearInterval(intervalId);
    };
  }, [user, persistentSession, logout, markActivity]);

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
        idleTimeoutSeconds,
        persistentSession,
        logoutReason,
        timedOutRole,
        signInWithGoogle,
        setSession,
        updateUserState,
        updateSessionPolicy,
        refreshUser,
        extendSession,
        clearLogoutNotice,
        logout,
        signOutAllDevices,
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
