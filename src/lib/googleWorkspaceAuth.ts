import { resolveApiUrl } from './http';

export const WORKSPACE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.responses.readonly',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/drive.file',
] as const;

export const IDENTITY_SCOPES = ['openid', 'email', 'profile'] as const;

export const GMAIL_AUTOREPLY_SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.modify',
] as const;

export const SCOPES = WORKSPACE_SCOPES;

export const MISSING_CLIENT_ID_BANNER = 'Google Client ID missing or invalid – see Settings';

export type GoogleOAuthErrorKind =
  | 'missing_client_id'
  | 'missing_client_secret'
  | 'missing_refresh_token'
  | 'missing_scope'
  | 'invalid_grant'
  | 'invalid_client'
  | 'redirect_uri_mismatch'
  | 'origin_mismatch'
  | 'access_denied'
  | 'unverified_app'
  | 'popup_blocked'
  | 'user_cancelled'
  | 'token_expired'
  | 'unknown';

export interface GoogleWorkspaceUser {
  email: string;
  name?: string;
  picture?: string;
  sub?: string;
  email_verified?: boolean;
}

export interface GoogleDiagnosticsPayload {
  origin: string;
  redirectUri: string;
  clientIdPrefix: string;
  scopes: string[];
  errorCode?: string;
  errorMessage?: string;
}

export class GoogleAuthDiagnosticError extends Error {
  readonly kind: GoogleOAuthErrorKind;
  readonly rawCode: string;
  readonly diagnostics: GoogleDiagnosticsPayload;

  constructor(params: {
    kind: GoogleOAuthErrorKind;
    message: string;
    rawCode?: string;
    diagnostics: GoogleDiagnosticsPayload;
  }) {
    super(params.message);
    this.name = 'GoogleAuthDiagnosticError';
    this.kind = params.kind;
    this.rawCode = params.rawCode || params.kind;
    this.diagnostics = params.diagnostics;
  }
}

export interface ResolvedGoogleClientConfig {
  clientId: string;
  source: 'env' | 'database' | 'none';
  isValid: boolean;
  redirectUri: string;
  origins: string[];
  redirectUris: string[];
  rawIssue?: string;
}

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
  error_uri?: string;
}

interface GisCodeResponse {
  code?: string;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GisErrorPayload {
  type?: string;
  message?: string;
}

interface GoogleOAuth2Client {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    prompt?: string;
    hint?: string;
    include_granted_scopes?: boolean;
    callback: (resp: GisTokenResponse) => void;
    error_callback?: (err: GisErrorPayload) => void;
  }) => { requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void };
  initCodeClient: (config: {
    client_id: string;
    scope: string;
    ux_mode: 'popup' | 'redirect';
    redirect_uri?: string;
    hint?: string;
    select_account?: boolean;
    include_granted_scopes?: boolean;
    access_type?: string;
    prompt?: string;
    callback: (resp: GisCodeResponse) => void;
    error_callback?: (err: GisErrorPayload) => void;
  }) => { requestCode: () => void };
  revoke: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleOAuth2Client;
      };
    };
  }
}

export function cleanGoogleClientId(raw: string | undefined | null): string {
  const trimmed = String(raw || '')
    .replace(/[\r\n\0]+/g, '')
    .trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function isValidGoogleClientId(clientId: string | undefined | null): boolean {
  const clean = cleanGoogleClientId(clientId);
  if (!clean) return false;
  if (/[\s:/]/.test(clean)) return false;
  if (!clean.endsWith('.apps.googleusercontent.com')) return false;
  return clean.length > '.apps.googleusercontent.com'.length + 5;
}

export function getEnvGoogleClientId(): string {
  return cleanGoogleClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined);
}

export function getDefaultRedirectUri(): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : 'http://localhost:3000';
  return `${origin}/api/auth/google/callback`;
}

// Strict in-memory state (never persisted to localStorage or sessionStorage)
let cachedClientConfig: ResolvedGoogleClientConfig | null = null;
let cachedAccessToken: string | null = null;
let cachedExpiresAtMs = 0;
let cachedGrantedScopes: string[] = [];
let cachedUser: GoogleWorkspaceUser | null = null;
let refreshTimerId: number | null = null;
let gisScriptPromise: Promise<void> | null = null;
let preloadPromise: Promise<{
  config: ResolvedGoogleClientConfig;
  oauth2: GoogleOAuth2Client | null;
}> | null = null;

type WorkspaceAuthListener = () => void;
const listeners = new Set<WorkspaceAuthListener>();

function notifyListeners() {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber failure
    }
  }
}

export function invalidateCachedGoogleClientConfig() {
  cachedClientConfig = null;
}

export function setResolvedGoogleClientConfig(next: Partial<ResolvedGoogleClientConfig>) {
  const currentOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : '';
  const clientId = cleanGoogleClientId(next.clientId ?? getEnvGoogleClientId());
  const redirectUri = (next.redirectUri || getDefaultRedirectUri()).trim();
  const baseOrigins = Array.isArray(next.origins) ? next.origins : [];
  const origins = Array.from(new Set([currentOrigin, ...baseOrigins].filter(Boolean)));
  const redirectUris = Array.isArray(next.redirectUris)
    ? Array.from(new Set([...next.redirectUris, redirectUri].filter(Boolean)))
    : origins.map((o) => `${o.replace(/\/+$/, '')}/api/auth/google/callback`);

  cachedClientConfig = {
    clientId,
    source: next.source || (getEnvGoogleClientId() ? 'env' : clientId ? 'database' : 'none'),
    isValid: isValidGoogleClientId(clientId),
    redirectUri,
    origins,
    redirectUris,
    rawIssue: next.rawIssue,
  };
  notifyListeners();
}

export async function fetchResolvedGoogleClientConfig(
  force = false
): Promise<ResolvedGoogleClientConfig> {
  if (cachedClientConfig && !force) {
    return cachedClientConfig;
  }

  const envClientId = getEnvGoogleClientId();
  let serverConfig: Partial<ResolvedGoogleClientConfig> | null = null;

  try {
    const res = await fetch(resolveApiUrl('/api/auth/google-config'), {
      credentials: 'include',
    });
    if (res.ok) {
      serverConfig = (await res.json()) as Partial<ResolvedGoogleClientConfig>;
    }
  } catch {
    // Non-blocking fallback to env config
  }

  const serverClientId = cleanGoogleClientId(serverConfig?.clientId || '');
  let finalClientId = '';
  let source: 'env' | 'database' | 'none' = 'none';

  if (isValidGoogleClientId(envClientId)) {
    finalClientId = envClientId;
    source = 'env';
  } else if (isValidGoogleClientId(serverClientId)) {
    finalClientId = serverClientId;
    source = serverConfig?.source || 'database';
  } else if (envClientId || serverClientId) {
    finalClientId = envClientId || serverClientId;
    source = envClientId ? 'env' : serverConfig?.source || 'database';
  }

  const currentOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : 'http://localhost:3000';
  const origins = Array.from(
    new Set([currentOrigin, ...(serverConfig?.origins || [])].filter(Boolean))
  );
  const redirectUri = (serverConfig?.redirectUri || getDefaultRedirectUri()).trim();
  const redirectUris = Array.from(
    new Set([redirectUri, ...(serverConfig?.redirectUris || [])].filter(Boolean))
  );

  let rawIssue: string | undefined;
  if (!finalClientId) {
    rawIssue = MISSING_CLIENT_ID_BANNER;
  } else if (!isValidGoogleClientId(finalClientId)) {
    rawIssue = `${MISSING_CLIENT_ID_BANNER} (Client ID must end with .apps.googleusercontent.com)`;
  }

  cachedClientConfig = {
    clientId: finalClientId,
    source,
    isValid: isValidGoogleClientId(finalClientId),
    redirectUri,
    origins,
    redirectUris,
    rawIssue,
  };
  return cachedClientConfig;
}

export function getSyncGoogleClientConfig(): ResolvedGoogleClientConfig {
  if (cachedClientConfig) return cachedClientConfig;
  const envClientId = getEnvGoogleClientId();
  const currentOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : 'http://localhost:3000';
  return {
    clientId: envClientId,
    source: envClientId ? 'env' : 'none',
    isValid: isValidGoogleClientId(envClientId),
    redirectUri: getDefaultRedirectUri(),
    origins: [currentOrigin],
    redirectUris: [getDefaultRedirectUri()],
    rawIssue: isValidGoogleClientId(envClientId) ? undefined : MISSING_CLIENT_ID_BANNER,
  };
}

export function buildGoogleDiagnosticsPayload(params: {
  clientId?: string;
  redirectUri?: string;
  scopes?: readonly string[];
  errorCode?: string;
  errorMessage?: string;
}): GoogleDiagnosticsPayload {
  const cfg = getSyncGoogleClientConfig();
  const clientId = cleanGoogleClientId(params.clientId ?? cfg.clientId);
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost:3000';
  return {
    origin,
    redirectUri: params.redirectUri || cfg.redirectUri || getDefaultRedirectUri(),
    clientIdPrefix: clientId ? `${clientId.slice(0, 12)}...` : '(missing)',
    scopes: [...(params.scopes || WORKSPACE_SCOPES)],
    errorCode: params.errorCode,
    errorMessage: params.errorMessage,
  };
}

export function formatGoogleDiagnosticsText(diag: GoogleDiagnosticsPayload): string {
  return [
    'GMG Transport — Google OAuth Diagnostics',
    `Origin: ${diag.origin}`,
    `Redirect URI: ${diag.redirectUri}`,
    `Client ID (first 12 chars): ${diag.clientIdPrefix}`,
    `Scopes requested (${diag.scopes.length}): ${diag.scopes.join(' ')}`,
    diag.errorCode ? `Error Code: ${diag.errorCode}` : '',
    diag.errorMessage ? `Detail: ${diag.errorMessage}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function classifyGoogleOAuthError(params: {
  rawError?: string;
  rawDescription?: string;
  clientId?: string;
  redirectUri?: string;
  scopes?: readonly string[];
}): GoogleAuthDiagnosticError {
  const rawCode = String(params.rawError || '').trim();
  const rawDesc = String(params.rawDescription || '').trim();
  const combined = `${rawCode} ${rawDesc}`.toLowerCase();
  const cfg = getSyncGoogleClientConfig();
  const effectiveClientId = cleanGoogleClientId(params.clientId ?? cfg.clientId);
  const effectiveRedirectUri = params.redirectUri || cfg.redirectUri || getDefaultRedirectUri();
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'http://localhost:3000';

  const diagnostics = buildGoogleDiagnosticsPayload({
    clientId: effectiveClientId,
    redirectUri: effectiveRedirectUri,
    scopes: params.scopes,
    errorCode: rawCode || 'oauth_error',
    errorMessage: rawDesc || rawCode,
  });

  if (!effectiveClientId || !isValidGoogleClientId(effectiveClientId)) {
    return new GoogleAuthDiagnosticError({
      kind: 'missing_client_id',
      rawCode: rawCode || 'missing_client_id',
      message: `${MISSING_CLIENT_ID_BANNER}. Set VITE_GOOGLE_CLIENT_ID or paste your Web OAuth Client ID in Admin Settings → Google Integration.`,
      diagnostics,
    });
  }

  if (
    combined.includes('missing_client_secret') ||
    combined.includes('client secret') ||
    combined.includes('google_client_secret') ||
    combined.includes('google_oauth_client_secret')
  ) {
    return new GoogleAuthDiagnosticError({
      kind: 'missing_client_secret',
      rawCode: rawCode || 'missing_client_secret',
      message:
        rawDesc ||
        'Missing Google OAuth Client Secret on the server. Set GOOGLE_CLIENT_SECRET (or GOOGLE_OAUTH_CLIENT_SECRET) in your environment variables.',
      diagnostics,
    });
  }

  if (
    combined.includes('invalid_grant') ||
    combined.includes('expired or revoked') ||
    combined.includes('rejected the refresh token')
  ) {
    return new GoogleAuthDiagnosticError({
      kind: 'invalid_grant',
      rawCode: rawCode || 'invalid_grant',
      message:
        rawDesc ||
        'invalid_grant: Google rejected the authorization code or refresh token (expired or revoked). Click Reconnect Gmail and ensure OAuth Consent Screen is "In production".',
      diagnostics,
    });
  }

  if (
    combined.includes('missing_scope') ||
    combined.includes('insufficient authentication scopes') ||
    combined.includes('insufficientpermissions')
  ) {
    return new GoogleAuthDiagnosticError({
      kind: 'missing_scope',
      rawCode: rawCode || 'missing_scope',
      message:
        rawDesc ||
        'missing_scope: Required Gmail scopes (gmail.send, gmail.readonly, gmail.modify) are missing. Click Reconnect Gmail and approve all requested Gmail permissions.',
      diagnostics,
    });
  }

  if (combined.includes('missing_refresh_token') || combined.includes('no gmail offline refresh token')) {
    return new GoogleAuthDiagnosticError({
      kind: 'missing_refresh_token',
      rawCode: rawCode || 'missing_refresh_token',
      message:
        rawDesc ||
        'missing_refresh_token: No Gmail offline refresh token is configured yet. Set GMAIL_REFRESH_TOKEN or click Reconnect Gmail.',
      diagnostics,
    });
  }

  if (
    combined.includes('invalid_client') ||
    combined.includes('oauth client was not found') ||
    combined.includes('401') ||
    combined.includes('deleted_client')
  ) {
    return new GoogleAuthDiagnosticError({
      kind: 'invalid_client',
      rawCode: rawCode || 'invalid_client',
      message: `Google OAuth Error 401 (invalid_client): Client ID "${effectiveClientId.slice(0, 12)}..." was not found or client authentication failed. Verify VITE_GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET match the same Google Cloud Console Web application client.`,
      diagnostics,
    });
  }

  if (combined.includes('redirect_uri_mismatch')) {
    return new GoogleAuthDiagnosticError({
      kind: 'redirect_uri_mismatch',
      rawCode: rawCode || 'redirect_uri_mismatch',
      message: `Google OAuth redirect_uri_mismatch: Add "${effectiveRedirectUri}" under Authorized redirect URIs for this OAuth Client ID in Google Cloud Console.`,
      diagnostics,
    });
  }

  if (
    combined.includes('origin_mismatch') ||
    combined.includes('idpiframe_initialization_failed') ||
    combined.includes('storagerelay') ||
    combined.includes('not a valid origin') ||
    combined.includes('javascript origin')
  ) {
    return new GoogleAuthDiagnosticError({
      kind: 'origin_mismatch',
      rawCode: rawCode || 'origin_mismatch',
      message: `Google OAuth origin_mismatch: Add "${origin}" under Authorized JavaScript origins in Google Cloud Console → Credentials.`,
      diagnostics,
    });
  }

  if (
    combined.includes('unverified') ||
    combined.includes('verification') ||
    combined.includes('org_internal') ||
    combined.includes('access blocked') ||
    combined.includes('app has not completed')
  ) {
    return new GoogleAuthDiagnosticError({
      kind: 'unverified_app',
      rawCode: rawCode || 'unverified_app',
      message:
        'Google OAuth notice (App in Testing / Unverified): Ensure karansinghgmtpt@gmail.com is added under OAuth consent screen → Test users (or publish the consent screen). If Google shows "Google hasn\'t verified this app", click Advanced → Go to GMG Transport Admin Console.',
      diagnostics,
    });
  }

  if (combined.includes('access_denied') || combined.includes('consent')) {
    return new GoogleAuthDiagnosticError({
      kind: 'access_denied',
      rawCode: rawCode || 'access_denied',
      message:
        'Google permission consent was denied (access_denied). Please approve the requested Gmail, Forms, Docs, and Drive permissions, and ensure your Google account is listed as a Test user if the app is in Testing mode.',
      diagnostics,
    });
  }

  if (
    combined.includes('popup_failed_to_open') ||
    combined.includes('popup_blocked') ||
    combined.includes('popup blocked')
  ) {
    return new GoogleAuthDiagnosticError({
      kind: 'popup_blocked',
      rawCode: rawCode || 'popup_blocked',
      message:
        'Google Sign-In popup was blocked by your browser. Allow popups for this site (or open the Admin Console in a dedicated browser tab) and click Sign in with Google again.',
      diagnostics,
    });
  }

  if (
    combined.includes('popup_closed') ||
    combined.includes('user_cancel') ||
    combined.includes('cancelled')
  ) {
    return new GoogleAuthDiagnosticError({
      kind: 'user_cancelled',
      rawCode: rawCode || 'popup_closed',
      message: 'Google Sign-In was cancelled before completion. Click Sign in with Google to try again.',
      diagnostics,
    });
  }

  return new GoogleAuthDiagnosticError({
    kind: 'unknown',
    rawCode: rawCode || 'oauth_error',
    message: rawDesc || rawCode || 'Google Sign-In failed.',
    diagnostics,
  });
}

export async function loadGoogleIdentityServices(): Promise<GoogleOAuth2Client> {
  if (typeof window === 'undefined') {
    throw new Error('Google Sign-In requires a browser environment.');
  }
  if (window.google?.accounts?.oauth2) {
    return window.google.accounts.oauth2;
  }
  if (!gisScriptPromise) {
    gisScriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[src="https://accounts.google.com/gsi/client"]'
      );
      if (existing) {
        if (window.google?.accounts?.oauth2) {
          resolve();
          return;
        }
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener(
          'error',
          () => {
            gisScriptPromise = null;
            reject(new Error('Unable to load Google Identity Services script (accounts.google.com).'));
          },
          { once: true }
        );
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gisScriptPromise = null;
        reject(new Error('Unable to load Google Identity Services script (accounts.google.com).'));
      };
      document.head.appendChild(script);
    });
  }
  await gisScriptPromise;
  if (!window.google?.accounts?.oauth2) {
    throw new Error('Google Identity Services loaded, but oauth2 client is unavailable.');
  }
  return window.google.accounts.oauth2;
}

export function preloadGoogleWorkspaceOAuth(): Promise<{
  config: ResolvedGoogleClientConfig;
  oauth2: GoogleOAuth2Client | null;
}> {
  if (typeof window === 'undefined') {
    return Promise.resolve({
      config: getSyncGoogleClientConfig(),
      oauth2: null,
    });
  }
  if (!preloadPromise) {
    preloadPromise = Promise.all([
      fetchResolvedGoogleClientConfig(false),
      loadGoogleIdentityServices().catch(() => null),
    ]).then(([config, oauth2]) => ({ config, oauth2 }));
  }
  return preloadPromise;
}

function scheduleSilentRefresh(_expiresInSeconds: number) {
  if (typeof window === 'undefined') return;
  if (refreshTimerId !== null) {
    window.clearTimeout(refreshTimerId);
    refreshTimerId = null;
  }
  // Never spawn unattended GIS popups from setTimeout (browsers block non-gesture popups).
  // Token expiry is checked safely in getWorkspaceAccessToken() and refreshed on user action.
}

async function fetchGoogleUserProfile(accessToken: string): Promise<GoogleWorkspaceUser> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    return { email: cachedUser?.email || 'Authorized Google Account' };
  }
  const info = (await res.json().catch(() => ({}))) as {
    email?: string;
    name?: string;
    picture?: string;
    sub?: string;
    email_verified?: boolean;
  };
  return {
    email: (info.email || '').trim().toLowerCase(),
    name: info.name,
    picture: info.picture,
    sub: info.sub,
    email_verified: info.email_verified,
  };
}

export async function requestGoogleTokenViaGis(params?: {
  scopes?: readonly string[];
  prompt?: string;
  hint?: string;
  storeAsWorkspaceSession?: boolean;
}): Promise<{
  user: GoogleWorkspaceUser;
  accessToken: string;
  expiresIn: number;
  grantedScopes: string[];
}> {
  const scopes = params?.scopes || WORKSPACE_SCOPES;

  // Preserve synchronous transient user activation whenever config + GIS are already preloaded.
  const syncCfg = getSyncGoogleClientConfig();
  const syncOauth2 =
    typeof window !== 'undefined' ? window.google?.accounts?.oauth2 : undefined;

  let config: ResolvedGoogleClientConfig;
  let oauth2: GoogleOAuth2Client;

  if (syncCfg.isValid && syncCfg.clientId && syncOauth2) {
    config = syncCfg;
    oauth2 = syncOauth2;
  } else {
    config = await fetchResolvedGoogleClientConfig(true);

    if (!config.clientId || !config.isValid) {
      throw classifyGoogleOAuthError({
        rawError: 'missing_client_id',
        rawDescription: config.rawIssue || MISSING_CLIENT_ID_BANNER,
        clientId: config.clientId,
        redirectUri: config.redirectUri,
        scopes,
      });
    }

    try {
      oauth2 = await loadGoogleIdentityServices();
    } catch (err: any) {
      throw new GoogleAuthDiagnosticError({
        kind: 'unknown',
        rawCode: 'gis_script_load_failed',
        message: err?.message || 'Unable to load Google Identity Services.',
        diagnostics: buildGoogleDiagnosticsPayload({
          clientId: config.clientId,
          redirectUri: config.redirectUri,
          scopes,
          errorCode: 'gis_script_load_failed',
          errorMessage: err?.message,
        }),
      });
    }
  }

  const tokenResp = await new Promise<GisTokenResponse>((resolve, reject) => {
    let settled = false;
    const finishError = (rawCode: string, rawDesc: string) => {
      if (settled) return;
      settled = true;
      reject(
        classifyGoogleOAuthError({
          rawError: rawCode,
          rawDescription: rawDesc,
          clientId: config.clientId,
          redirectUri: config.redirectUri,
          scopes,
        })
      );
    };

    try {
      const client = oauth2.initTokenClient({
        client_id: config.clientId,
        scope: scopes.join(' '),
        prompt: params?.prompt ?? 'consent select_account',
        hint: params?.hint,
        include_granted_scopes: true,
        callback: (resp) => {
          if (settled) return;
          if (resp.error || !resp.access_token) {
            finishError(
              resp.error || 'access_denied',
              resp.error_description || resp.error || 'Google did not return an access token.'
            );
            return;
          }
          settled = true;
          resolve(resp);
        },
        error_callback: (err) => {
          finishError(err?.type || 'popup_error', err?.message || err?.type || 'Popup error.');
        },
      });
      client.requestAccessToken({
        prompt: params?.prompt ?? 'consent select_account',
        hint: params?.hint,
      });
    } catch (initErr: any) {
      finishError('init_error', initErr?.message || 'Failed to initialize Google OAuth popup.');
    }
  });

  const accessToken = String(tokenResp.access_token || '');
  const expiresIn = Math.max(300, Number(tokenResp.expires_in || 3600));
  const grantedScopes = String(tokenResp.scope || scopes.join(' '))
    .split(/\s+/)
    .filter(Boolean);

  const user = await fetchGoogleUserProfile(accessToken);

  if (params?.storeAsWorkspaceSession !== false) {
    cachedAccessToken = accessToken;
    cachedExpiresAtMs = Date.now() + expiresIn * 1000;
    cachedGrantedScopes = grantedScopes;
    cachedUser = user;
    scheduleSilentRefresh(expiresIn);
    notifyListeners();
  }

  return {
    user,
    accessToken,
    expiresIn,
    grantedScopes,
  };
}

export async function refreshWorkspaceTokenSilently(): Promise<string | null> {
  const config = await fetchResolvedGoogleClientConfig();
  if (!config.isValid || !cachedUser?.email) return null;
  try {
    const res = await requestGoogleTokenViaGis({
      scopes: WORKSPACE_SCOPES,
      prompt: '',
      hint: cachedUser.email,
      storeAsWorkspaceSession: true,
    });
    return res.accessToken;
  } catch {
    return null;
  }
}

export async function requestGoogleAuthCodeViaGis(params?: {
  scopes?: readonly string[];
  hint?: string;
  uxMode?: 'popup' | 'redirect';
  redirectUri?: string;
}): Promise<string> {
  const scopes = params?.scopes || WORKSPACE_SCOPES;

  // Preserve synchronous transient user activation whenever config + GIS are already preloaded.
  const syncCfg = getSyncGoogleClientConfig();
  const syncOauth2 =
    typeof window !== 'undefined' ? window.google?.accounts?.oauth2 : undefined;

  let config: ResolvedGoogleClientConfig;
  let oauth2: GoogleOAuth2Client;

  if (syncCfg.isValid && syncCfg.clientId && syncOauth2) {
    config = syncCfg;
    oauth2 = syncOauth2;
  } else {
    config = await fetchResolvedGoogleClientConfig(true);
    if (!config.clientId || !config.isValid) {
      throw classifyGoogleOAuthError({
        rawError: 'missing_client_id',
        rawDescription: config.rawIssue || MISSING_CLIENT_ID_BANNER,
        clientId: config.clientId,
        redirectUri: config.redirectUri,
        scopes,
      });
    }

    oauth2 = await loadGoogleIdentityServices();
  }

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const finishError = (rawCode: string, rawDesc: string) => {
      if (settled) return;
      settled = true;
      reject(
        classifyGoogleOAuthError({
          rawError: rawCode,
          rawDescription: rawDesc,
          clientId: config.clientId,
          redirectUri: params?.redirectUri || config.redirectUri,
          scopes,
        })
      );
    };

    try {
      const client = oauth2.initCodeClient({
        client_id: config.clientId,
        scope: scopes.join(' '),
        ux_mode: params?.uxMode || 'popup',
        ...(params?.uxMode === 'redirect' && params?.redirectUri
          ? { redirect_uri: params.redirectUri }
          : {}),
        hint: params?.hint,
        select_account: true,
        include_granted_scopes: true,
        access_type: 'offline',
        prompt: 'consent',
        callback: (resp) => {
          if (settled) return;
          if (resp.error || !resp.code) {
            finishError(
              resp.error || 'access_denied',
              resp.error_description || resp.error || 'Google did not return an authorization code.'
            );
            return;
          }
          settled = true;
          resolve(resp.code);
        },
        error_callback: (err) => {
          finishError(err?.type || 'popup_error', err?.message || err?.type || 'Popup error.');
        },
      });
      client.requestCode();
    } catch (err: any) {
      finishError('init_error', err?.message || 'Unable to start Google code flow.');
    }
  });
}

export const initWorkspaceAuth = (
  onAuthSuccess?: (user: GoogleWorkspaceUser, token: string) => void,
  onAuthFailure?: () => void
) => {
  void preloadGoogleWorkspaceOAuth().catch(() => null);
  const emit = () => {
    if (cachedAccessToken && cachedUser && Date.now() < cachedExpiresAtMs - 15_000) {
      onAuthSuccess?.(cachedUser, cachedAccessToken);
    } else {
      onAuthFailure?.();
    }
  };
  listeners.add(emit);
  emit();
  return () => {
    listeners.delete(emit);
  };
};

export const workspaceGoogleSignIn = async (
  hintEmail?: string
): Promise<{ user: GoogleWorkspaceUser; accessToken: string; grantedScopes: string[] }> => {
  const result = await requestGoogleTokenViaGis({
    scopes: WORKSPACE_SCOPES,
    prompt: 'consent select_account',
    hint: hintEmail,
    storeAsWorkspaceSession: true,
  });
  return {
    user: result.user,
    accessToken: result.accessToken,
    grantedScopes: result.grantedScopes,
  };
};

export const getWorkspaceAccessToken = (): string | null => {
  if (!cachedAccessToken) return null;
  if (cachedExpiresAtMs > 0 && Date.now() >= cachedExpiresAtMs - 10_000) {
    cachedAccessToken = null;
    return null;
  }
  return cachedAccessToken;
};

export const getWorkspaceUser = (): GoogleWorkspaceUser | null => cachedUser;
export const getWorkspaceGrantedScopes = (): string[] => [...cachedGrantedScopes];
export const getWorkspaceTokenExpiresAt = (): number => cachedExpiresAtMs;

export const clearWorkspaceAccessToken = () => {
  cachedAccessToken = null;
  cachedExpiresAtMs = 0;
  cachedGrantedScopes = [];
  cachedUser = null;
  if (refreshTimerId !== null && typeof window !== 'undefined') {
    window.clearTimeout(refreshTimerId);
    refreshTimerId = null;
  }
  notifyListeners();
};

export const workspaceLogout = async () => {
  const tokenToRevoke = cachedAccessToken;
  clearWorkspaceAccessToken();
  if (tokenToRevoke && window.google?.accounts?.oauth2?.revoke) {
    await new Promise<void>((resolve) => {
      try {
        window.google!.accounts!.oauth2!.revoke(tokenToRevoke, () => resolve());
      } catch {
        resolve();
      }
    });
  }
};
