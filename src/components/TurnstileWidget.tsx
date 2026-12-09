import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useOptionalSite } from '../context/SiteContext';
import { fetchJsonWithRetry } from '../lib/http';

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          theme?: 'light' | 'dark' | 'auto';
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: (errorCode?: string | number) => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

export const TURNSTILE_RESET_EVENT = 'gmg:turnstile-reset';

export function resetTurnstileWidgets(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TURNSTILE_RESET_EVENT));
  }
}

interface FallbackTurnstileConfig {
  enabled: boolean;
  siteKey: string;
}

let cachedFallbackConfig: FallbackTurnstileConfig | null = null;
let fallbackConfigPromise: Promise<FallbackTurnstileConfig | null> | null = null;

async function fetchFallbackTurnstileConfig(): Promise<FallbackTurnstileConfig | null> {
  if (cachedFallbackConfig !== null) return cachedFallbackConfig;
  if (!fallbackConfigPromise) {
    fallbackConfigPromise = (async (): Promise<FallbackTurnstileConfig | null> => {
      try {
        const { res, data } = await fetchJsonWithRetry('/api/auth/setup-status', undefined, 1);
        if (res.ok && typeof data === 'object' && data !== null) {
          const config: FallbackTurnstileConfig = {
            enabled: Boolean(data.turnstileEnabled),
            siteKey: typeof data.turnstileSiteKey === 'string' ? data.turnstileSiteKey.trim() : '',
          };
          cachedFallbackConfig = config;
          return config;
        }
      } catch {
        // Ignore network errors; SiteContext or retry will handle
      }
      return null;
    })();
  }
  const resolved = await fallbackConfigPromise;
  if (!resolved) fallbackConfigPromise = null;
  return resolved;
}

function isPreviewOrLocalBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app');
}

export function TurnstileWidget({
  siteKey,
  theme = 'light',
  adminFallbackHint = false,
  onToken,
  onStatusChange,
}: {
  siteKey?: string;
  theme?: 'light' | 'dark' | 'auto';
  adminFallbackHint?: boolean;
  onToken: (token: string) => void;
  onStatusChange?: (status: { required: boolean; errored: boolean }) => void;
}) {
  const siteCtx = useOptionalSite();
  const [fallbackConfig, setFallbackConfig] = useState<FallbackTurnstileConfig | null>(
    cachedFallbackConfig
  );
  const [resolvingKey, setResolvingKey] = useState<boolean>(false);
  const [hasToken, setHasToken] = useState(false);

  const siteReady = Boolean(siteCtx && !siteCtx.loading);
  const backendEnabled = siteKey
    ? true
    : siteReady
      ? Boolean(siteCtx?.turnstileEnabled)
      : fallbackConfig
        ? fallbackConfig.enabled
        : false;
  const backendKey = (siteCtx?.turnstileSiteKey || fallbackConfig?.siteKey || '').trim();
  const buildKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();
  const effectiveKey = siteKey
    ? siteKey.trim()
    : backendEnabled
      ? (backendKey || buildKey).trim()
      : '';
  const isPreviewHost = isPreviewOrLocalBrowser();

  useEffect(() => {
    if (siteKey || siteReady || fallbackConfig !== null) return;
    if (siteCtx?.loading) return;
    let active = true;
    setResolvingKey(true);
    void fetchFallbackTurnstileConfig().then((resolved) => {
      if (active) {
        if (resolved) setFallbackConfig(resolved);
        setResolvingKey(false);
      }
    });
    return () => {
      active = false;
    };
  }, [siteKey, siteReady, siteCtx?.loading, fallbackConfig]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;
  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;

  const [widgetError, setWidgetError] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  useEffect(() => {
    onStatusChangeRef.current?.({
      required: !isPreviewHost && Boolean(effectiveKey),
      errored: widgetError,
    });
  }, [isPreviewHost, effectiveKey, widgetError]);

  const renderWidget = useCallback(() => {
    if (isPreviewHost || !containerRef.current || !window.turnstile || !effectiveKey) return false;
    if (widgetIdRef.current) {
      try {
        window.turnstile.remove(widgetIdRef.current);
      } catch {
        // Ignore cleanup
      }
      widgetIdRef.current = null;
    }
    setWidgetError(false);
    setErrorCode(null);
    setHasToken(false);
    try {
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: effectiveKey,
        theme,
        callback: (token) => {
          setWidgetError(false);
          setErrorCode(null);
          setHasToken(Boolean(token));
          onTokenRef.current(token);
        },
        'expired-callback': () => {
          setHasToken(false);
          onTokenRef.current('');
        },
        'error-callback': (code) => {
          setHasToken(false);
          onTokenRef.current('');
          setErrorCode(code !== undefined && code !== null ? String(code) : null);
          setWidgetError(true);
        },
      });
      return true;
    } catch {
      setHasToken(false);
      onTokenRef.current('');
      setWidgetError(true);
      return false;
    }
  }, [effectiveKey, isPreviewHost, theme]);

  const refreshChallenge = useCallback(() => {
    setHasToken(false);
    onTokenRef.current('');
    if (widgetIdRef.current && window.turnstile) {
      try {
        setWidgetError(false);
        setErrorCode(null);
        window.turnstile.reset(widgetIdRef.current);
        return;
      } catch {
        // Fall through to full re-render
      }
    }
    void renderWidget();
  }, [renderWidget]);

  useEffect(() => {
    if (isPreviewHost) return;
    const handleReset = () => {
      refreshChallenge();
    };
    window.addEventListener(TURNSTILE_RESET_EVENT, handleReset);
    return () => {
      window.removeEventListener(TURNSTILE_RESET_EVENT, handleReset);
    };
  }, [isPreviewHost, refreshChallenge]);

  useEffect(() => {
    if (isPreviewHost || !effectiveKey || !containerRef.current) return;

    let cancelled = false;
    let pollTimer: number | undefined;
    let pollAttempts = 0;

    const tryMount = () => {
      if (cancelled) return;
      if (window.turnstile) {
        renderWidget();
        return;
      }
      pollAttempts += 1;
      if (pollAttempts < 40) {
        pollTimer = window.setTimeout(tryMount, 150);
      } else {
        setWidgetError(true);
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src^="https://challenges.cloudflare.com/turnstile/"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.onload = tryMount;
      script.onerror = () => {
        if (!cancelled) setWidgetError(true);
      };
      document.head.appendChild(script);
    } else if (!window.turnstile) {
      existingScript.addEventListener('load', tryMount);
    }

    tryMount();

    return () => {
      cancelled = true;
      if (pollTimer !== undefined) window.clearTimeout(pollTimer);
      existingScript?.removeEventListener('load', tryMount);
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore cleanup
        }
        widgetIdRef.current = null;
      }
    };
  }, [effectiveKey, isPreviewHost, renderWidget]);

  if (isPreviewHost) {
    return null;
  }

  if (!effectiveKey) {
    if (resolvingKey || siteCtx?.loading) {
      return (
        <div
          className={`my-2 px-3 py-2 rounded border text-xs ${
            theme === 'dark'
              ? 'border-slate-700 bg-slate-900/50 text-slate-300'
              : 'border-slate-200 bg-slate-50 text-slate-500'
          }`}
        >
          Loading security verification...
        </div>
      );
    }
    return null;
  }

  const currentHostname =
    typeof window !== 'undefined' ? window.location.hostname : 'this domain';
  const isDomainUnauthorized = errorCode === '110200';

  return (
    <div className="my-2 space-y-1.5">
      <div
        ref={containerRef}
        className={widgetError ? 'hidden' : 'min-h-[65px]'}
      />
      {!widgetError && hasToken && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={refreshChallenge}
            className={`text-[11px] underline cursor-pointer ${
              theme === 'dark'
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-500 hover:text-[#10243A]'
            }`}
          >
            Refresh verification check
          </button>
        </div>
      )}
      {widgetError && (
        <div
          className={`text-xs flex items-start justify-between gap-2 px-3 py-2.5 rounded border ${
            theme === 'dark'
              ? 'bg-amber-950/50 border-amber-500/40 text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span className="leading-relaxed">
            {isDomainUnauthorized ? (
              adminFallbackHint ? (
                <>
                  Security verification is not authorized for <strong>{currentHostname}</strong>{' '}
                  (code 110200). Use <strong>Owner Google Sign-In</strong> or{' '}
                  <strong>Passkey</strong> above, or authorize <code>{currentHostname}</code> in
                  your Cloudflare Turnstile Allowed Hostnames.
                </>
              ) : (
                <>
                  Human verification could not connect for <strong>{currentHostname}</strong>{' '}
                  (code 110200). Please try Retry or contact support if the issue persists.
                </>
              )
            ) : (
              <>
                Human verification could not load{errorCode ? ` (code ${errorCode})` : ''}. Click
                Retry to reload the security check.
              </>
            )}
          </span>
          <button
            type="button"
            onClick={() => void refreshChallenge()}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
