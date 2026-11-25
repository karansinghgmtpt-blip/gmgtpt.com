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
  retries = 1
): Promise<{ res: Response; data: T }> {
  let lastRes: Response | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(input, init);
    lastRes = res;

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const isTransientGateway =
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504 ||
      (ct.includes('text/html') && attempt < retries);

    if (isTransientGateway && attempt < retries) {
      await new Promise((resolve) => window.setTimeout(resolve, 900));
      continue;
    }

    const data = await safeParseJson<T>(res);
    return { res, data };
  }

  const data = await safeParseJson<T>(lastRes!);
  return { res: lastRes!, data };
}
