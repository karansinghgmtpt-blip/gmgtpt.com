export function getApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname.toLowerCase();
    // AI Studio previews (*.run.app) and local dev run frontend + Express API on the same origin.
    if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app')) {
      return '';
    }
  }
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env
      ? String((import.meta.env as Record<string, unknown>).VITE_API_URL || '').trim()
      : '';
  if (!raw) return '';
  return raw.replace(/\/+$/, '').replace(/\/api$/i, '');
}

export function resolveApiUrl(input: RequestInfo | URL): RequestInfo | URL {
  if (typeof input !== 'string') return input;
  if (!input.startsWith('/api')) return input;
  const base = getApiBaseUrl();
  if (!base) return input;
  return `${base}${input}`;
}

export function isHtmlPayload(res: Response, text: string): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const trimmed = text.trimStart();
  return (
    ct.includes('text/html') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<HTML')
  );
}

export function isProxyHtmlResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (res.status === 502 || res.status === 503 || res.status === 504) {
    return true;
  }
  return (
    ct.includes('text/html') &&
    (res.redirected || res.status === 401 || res.status === 403 || res.status === 404)
  );
}

let pendingProxyRefresh: Promise<boolean> | null = null;

export async function refreshProxySessionIfNeeded(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  if (pendingProxyRefresh) {
    return pendingProxyRefresh;
  }

  pendingProxyRefresh = (async () => {
    try {
      const healthUrl = String(resolveApiUrl('/api/health'));
      const probe = await fetch(healthUrl, {
        credentials: 'include',
        cache: 'no-store',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const probeCt = (probe.headers.get('content-type') || '').toLowerCase();
      if (probe.ok && !probe.redirected && probeCt.includes('application/json')) {
        return true;
      }

      const shouldRunIframeBridge =
        !getApiBaseUrl() &&
        (probe.redirected ||
          probe.status === 401 ||
          probe.status === 403 ||
          probe.status === 502 ||
          probe.status === 503 ||
          probe.status === 504);

      if (!shouldRunIframeBridge) {
        return false;
      }

      // Only run the same-origin iframe cookie bridge when using same-origin /api and proxy challenged the request
      await new Promise<void>((resolve) => {
        const iframe = document.createElement('iframe');
        iframe.style.display = 'none';
        iframe.setAttribute('aria-hidden', 'true');
        iframe.src = `/api/health?__proxy_refresh=${Date.now()}`;

        let settled = false;
        const cleanup = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          try {
            iframe.remove();
          } catch {
            // Ignore removal error
          }
          resolve();
        };

        const timer = window.setTimeout(cleanup, 3200);
        iframe.onload = () => {
          window.setTimeout(cleanup, 350);
        };
        iframe.onerror = cleanup;
        document.body.appendChild(iframe);
      });

      const recheck = await fetch(healthUrl, {
        credentials: 'include',
        cache: 'no-store',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const recheckCt = (recheck.headers.get('content-type') || '').toLowerCase();
      return recheck.ok && !recheck.redirected && recheckCt.includes('application/json');
    } catch {
      return false;
    } finally {
      pendingProxyRefresh = null;
    }
  })();

  return pendingProxyRefresh;
}

export async function safeParseJson<T = any>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) {
    return {} as T;
  }

  if (isHtmlPayload(res, text)) {
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new Error(
        `Server is temporarily unavailable or restarting (HTTP ${res.status}). Please wait a moment and try again.`
      );
    }
    if (res.status === 401 || res.status === 403 || res.redirected) {
      throw new Error(
        'Your preview session expired or was interrupted by the hosting proxy. Please refresh the page and try again.'
      );
    }
    if (res.status === 404) {
      throw new Error(
        'API endpoint returned a web page instead of JSON (HTTP 404). Refresh the page to reconnect your preview session, or ensure your deployment routes /api/* to the Node backend.'
      );
    }
    throw new Error(
      `The server returned an unexpected web page instead of a JSON response (HTTP ${res.status}). Please refresh the page and try again.`
    );
  }

  try {
    const parsed = JSON.parse(text) as T;
    if (
      typeof window !== 'undefined' &&
      !res.ok &&
      parsed &&
      typeof parsed === 'object' &&
      ((parsed as any).turnstileResetRequired === true ||
        (typeof (parsed as any).error === 'string' &&
          /bot verification|human verification|security verification|turnstile/i.test(
            (parsed as any).error
          )))
    ) {
      window.dispatchEvent(new CustomEvent('gmg:turnstile-reset'));
    }
    return parsed;
  } catch {
    throw new Error(
      `Invalid response received from server (HTTP ${res.status}). Please refresh the page and try again.`
    );
  }
}

function requestHadTurnstileToken(init?: RequestInit): boolean {
  if (!init || (init.method || 'GET').toUpperCase() !== 'POST') return false;
  if (typeof init.body === 'string' && init.body.includes('cfTurnstileToken')) {
    return true;
  }
  if (init.headers && typeof init.headers === 'object') {
    const headersObj = init.headers as Record<string, string>;
    if (headersObj['x-turnstile-token'] || headersObj['X-Turnstile-Token']) {
      return true;
    }
  }
  return false;
}

export async function fetchJsonWithRetry<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit,
  retries = 2
): Promise<{ res: Response; data: T }> {
  const target = resolveApiUrl(input);
  let lastRes: Response | null = null;
  let lastNetworkErr: unknown = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    let res: Response;
    try {
      res = await fetch(target, { credentials: 'include', cache: 'no-store', ...init });
    } catch (err) {
      lastNetworkErr = err;
      if (attempt < retries) {
        await new Promise((resolve) => window.setTimeout(resolve, 650 * (attempt + 1)));
        continue;
      }
      throw err instanceof Error ? err : new Error('Network request failed.');
    }

    lastRes = res;

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const isUnredirectedHtml404 = res.status === 404 && !res.redirected && ct.includes('text/html');
    const isTransientGateway =
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504 ||
      (ct.includes('text/html') && attempt < retries);

    if (isTransientGateway && attempt < retries) {
      if (isUnredirectedHtml404) {
        const recovered = await refreshProxySessionIfNeeded();
        if (!recovered) {
          break;
        }
      } else if (isProxyHtmlResponse(res)) {
        await refreshProxySessionIfNeeded();
      }
      await new Promise((resolve) => window.setTimeout(resolve, 650 * (attempt + 1)));
      continue;
    }

    const data = await safeParseJson<T>(res);
    if (!res.ok && typeof window !== 'undefined' && requestHadTurnstileToken(init)) {
      // Single-use Turnstile tokens are consumed on the first verifyTurnstile attempt even if the route later returns 400/409
      window.dispatchEvent(new CustomEvent('gmg:turnstile-reset'));
    }
    return { res, data };
  }

  if (!lastRes) {
    throw lastNetworkErr instanceof Error
      ? lastNetworkErr
      : new Error('Unable to reach the server. Please try again.');
  }
  const data = await safeParseJson<T>(lastRes);
  if (!lastRes.ok && typeof window !== 'undefined' && requestHadTurnstileToken(init)) {
    window.dispatchEvent(new CustomEvent('gmg:turnstile-reset'));
  }
  return { res: lastRes, data };
}
