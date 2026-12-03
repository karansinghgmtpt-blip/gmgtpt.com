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
      const probe = await fetch('/api/health', {
        credentials: 'include',
        cache: 'no-store',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const probeCt = (probe.headers.get('content-type') || '').toLowerCase();
      if (probe.ok && !probe.redirected && probeCt.includes('application/json')) {
        return true;
      }

      // If the preview hosting proxy redirected to /__cookie_check.html or auth bridge,
      // load /api/health inside a hidden same-origin iframe so cookie checks can run silently.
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

      const recheck = await fetch('/api/health', {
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
    return JSON.parse(text) as T;
  } catch {
    throw new Error(
      `Invalid response received from server (HTTP ${res.status}). Please refresh the page and try again.`
    );
  }
}

export async function fetchJsonWithRetry<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit,
  retries = 2
): Promise<{ res: Response; data: T }> {
  let lastRes: Response | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(input, { credentials: 'include', ...init });
    lastRes = res;

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const isTransientGateway =
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504 ||
      (ct.includes('text/html') && attempt < retries);

    if (isTransientGateway && attempt < retries) {
      if (isProxyHtmlResponse(res)) {
        await refreshProxySessionIfNeeded();
      }
      await new Promise((resolve) => window.setTimeout(resolve, 650 * (attempt + 1)));
      continue;
    }

    const data = await safeParseJson<T>(res);
    return { res, data };
  }

  const data = await safeParseJson<T>(lastRes!);
  return { res: lastRes!, data };
}
