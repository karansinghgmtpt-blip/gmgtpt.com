export const COOKIE_CONSENT_STORAGE_KEY = 'gmg_cookie_consent_v1';
export const COOKIE_CONSENT_COOKIE_NAME = 'gmg_cookie_consent';
export const COOKIE_CONSENT_MAX_AGE_SEC = 365 * 24 * 60 * 60; // 12 months

export interface CookiePreferences {
  necessary: true;
  analytics: boolean;
  functional: boolean;
  marketing: boolean;
  updatedAt: string;
  expiresAt: number;
}

declare global {
  interface Window {
    __gmgAnalyticsLoaded?: boolean;
    __gmgMarketingLoaded?: boolean;
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function readBrowserCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function readCookieConsent(): CookiePreferences | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw =
      window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY) ||
      readBrowserCookie(COOKIE_CONSENT_COOKIE_NAME);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<CookiePreferences>;
    if (
      typeof parsed.analytics !== 'boolean' ||
      typeof parsed.functional !== 'boolean' ||
      typeof parsed.marketing !== 'boolean' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }

    if (Date.now() > parsed.expiresAt) {
      window.localStorage.removeItem(COOKIE_CONSENT_STORAGE_KEY);
      return null;
    }

    return {
      necessary: true,
      analytics: parsed.analytics,
      functional: parsed.functional,
      marketing: parsed.marketing,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

export function saveCookieConsent(
  choices: Pick<CookiePreferences, 'analytics' | 'functional' | 'marketing'>
): CookiePreferences {
  const prefs: CookiePreferences = {
    necessary: true,
    analytics: Boolean(choices.analytics),
    functional: Boolean(choices.functional),
    marketing: Boolean(choices.marketing),
    updatedAt: new Date().toISOString(),
    expiresAt: Date.now() + COOKIE_CONSENT_MAX_AGE_SEC * 1000,
  };

  if (typeof window !== 'undefined') {
    const serialized = JSON.stringify(prefs);
    try {
      window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota / privacy mode errors
    }

    try {
      const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${COOKIE_CONSENT_COOKIE_NAME}=${encodeURIComponent(
        serialized
      )}; max-age=${COOKIE_CONSENT_MAX_AGE_SEC}; path=/; SameSite=Lax${secureFlag}`;
    } catch {
      // Ignore cookie write errors
    }

    applyConsentScripts(prefs);
    window.dispatchEvent(
      new CustomEvent<CookiePreferences>('gmg:cookie-consent-updated', { detail: prefs })
    );
  }

  return prefs;
}

/**
 * Loads optional analytics, functional, and marketing tools strictly AFTER user consent.
 */
export function applyConsentScripts(prefs: CookiePreferences): void {
  if (typeof window === 'undefined') return;

  if (prefs.analytics && !window.__gmgAnalyticsLoaded) {
    window.__gmgAnalyticsLoaded = true;
    // Plug in Google Analytics 4 (replace G-XXXXXXXXXX with your GA4 Measurement ID):
    // const gaId = 'G-XXXXXXXXXX';
    // const script = document.createElement('script');
    // script.async = true;
    // script.src = `https://www.googletagmanager.com/gtag/js?id=${gaId}`;
    // document.head.appendChild(script);
    // window.dataLayer = window.dataLayer || [];
    // window.gtag = function gtag() { window.dataLayer?.push(arguments); };
    // window.gtag('js', new Date());
    // window.gtag('config', gaId, { anonymize_ip: true });
  }

  if (prefs.marketing && !window.__gmgMarketingLoaded) {
    window.__gmgMarketingLoaded = true;
    // Plug in advertising/remarketing pixels (e.g., Meta Pixel or Google Ads) strictly after consent.
  }
}

export function clearCookieConsent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(COOKIE_CONSENT_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
  try {
    document.cookie = `${COOKIE_CONSENT_COOKIE_NAME}=; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
  } catch {
    // Ignore cookie removal errors
  }
  window.__gmgAnalyticsLoaded = false;
  window.__gmgMarketingLoaded = false;
  window.dispatchEvent(new Event('gmg:cookie-consent-cleared'));
}

export function openCookieSettings(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('gmg:open-cookie-settings'));
}
