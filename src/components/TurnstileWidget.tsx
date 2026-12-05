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

let cachedFallbackSiteKey: string | null = null;
let fallbackSiteKeyPromise: Promise<string> | null = null;

async function fetchFallbackTurnstileKey(): Promise<string> {
  if (cachedFallbackSiteKey !== null) return cachedFallbackSiteKey;
  if (!fallbackSiteKeyPromise) {
    fallbackSiteKeyPromise = (async (): Promise<string> => {
      try {
        const { res, data } = await fetchJsonWithRetry('/api/auth/setup-status', undefined, 1);
        if (res.ok && typeof data?.turnstileSiteKey === 'string') {
          const trimmed = data.turnstileSiteKey.trim();
          cachedFallbackSiteKey = trimmed;
          return trimmed;
        }
      } catch {
        // Ignore network errors; SiteContext or retry will handle
      }
      return '';
    })();
  }
  const key = await fallbackSiteKeyPromise;
  if (!key) fallbackSiteKeyPromise = null;
  return key;
}

function isPreviewOrLocalBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app');
}

export function TurnstileWidget({
  siteKey,
  theme = 'light',
  onToken,
}: {
  siteKey?: string;
  theme?: 'light' | 'dark' | 'auto';
  onToken: (token: string) => void;
}) {
  const siteCtx = useOptionalSite();
  const [fallbackKey, setFallbackKey] = useState<string>(cachedFallbackSiteKey || '');
  const [resolvingKey, setResolvingKey] = useState<boolean>(false);

  const directKey = (
    siteKey ||
    import.meta.env.VITE_TURNSTILE_SITE_KEY ||
    siteCtx?.turnstileSiteKey ||
    ''
  ).trim();
  const effectiveKey = directKey || fallbackKey;
  const isPreviewHost = isPreviewOrLocalBrowser();

  useEffect(() => {
    if (directKey) return;
    let active = true;
    setResolvingKey(true);
    void fetchFallbackTurnstileKey().then((resolved) => {
      if (active) {
        if (resolved) setFallbackKey(resolved);
        setResolvingKey(false);
      }
    });
    return () => {
      active = false;
    };
  }, [directKey]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  const [widgetError, setWidgetError] = useState(false);

  const renderWidget = useCallback(() => {
    if (!containerRef.current || !window.turnstile || !effectiveKey) return false;
    if (widgetIdRef.current) {
      try {
        window.turnstile.remove(widgetIdRef.current);
      } catch {
        // Ignore cleanup
      }
      widgetIdRef.current = null;
    }
    setWidgetError(false);
    try {
      widgetIdRef.current = window.turnstile.render(containerRef.current, {
        sitekey: effectiveKey,
        theme,
        callback: (token) => {
          setWidgetError(false);
          onTokenRef.current(token);
        },
        'expired-callback': () => {
          onTokenRef.current('');
        },
        'error-callback': () => {
          onTokenRef.current('');
          setWidgetError(true);
        },
      });
      return true;
    } catch {
      onTokenRef.current('');
      setWidgetError(true);
      return false;
    }
  }, [effectiveKey, theme]);

  useEffect(() => {
    if (!effectiveKey || !containerRef.current) return;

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
  }, [effectiveKey, renderWidget]);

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

  return (
    <div className="my-2 space-y-1.5">
      <div
        ref={containerRef}
        className={widgetError && isPreviewHost ? 'hidden' : 'min-h-[65px]'}
      />
      {widgetError && isPreviewHost && (
        <p
          className={`text-[11px] ${
            theme === 'dark' ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          Turnstile challenge skipped on preview hostname; active on production domains.
        </p>
      )}
      {widgetError && !isPreviewHost && (
        <div
          className={`text-xs flex items-center justify-between gap-2 px-3 py-2 rounded border ${
            theme === 'dark'
              ? 'bg-amber-950/50 border-amber-500/40 text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span>
            Human verification widget could not load on this domain. Allow this hostname in Cloudflare Turnstile or disable adblockers, then retry.
          </span>
          <button
            type="button"
            onClick={() => void renderWidget()}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
