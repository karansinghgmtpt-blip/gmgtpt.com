import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  buildGoogleDiagnosticsPayload,
  cleanGoogleClientId,
  formatGoogleDiagnosticsText,
  getWorkspaceGrantedScopes,
  getWorkspaceAccessToken,
  getWorkspaceUser,
  initWorkspaceAuth,
  isValidGoogleClientId,
  MISSING_CLIENT_ID_BANNER,
  preloadGoogleWorkspaceOAuth,
  setResolvedGoogleClientConfig,
  WORKSPACE_SCOPES,
  workspaceGoogleSignIn,
  workspaceLogout,
} from '../lib/googleWorkspaceAuth';
import { safeParseJson } from '../lib/http';
import { GoogleAuthErrorCard } from './GoogleAuthErrorCard';

interface IntegrationStateResponse {
  clientId: string;
  source: 'env' | 'database' | 'none';
  isValid: boolean;
  configured: boolean;
  clientSecretConfigured: boolean;
  redirectUri: string;
  redirectUris: string[];
  origins: string[];
  scopes: string[];
  gmailAutomation?: {
    mailboxEmail: string;
    enabled: boolean;
    hasRefreshToken: boolean;
    tokenStatus: string;
  };
}

interface TestConnectionResponse {
  ok: boolean;
  status: string;
  clientIdValid: boolean;
  tokenVerified?: boolean;
  connectedEmail?: string | null;
  gmailOk?: boolean;
  gmailError?: string | null;
  driveOk?: boolean;
  driveError?: string | null;
  grantedScopes?: string[];
  missingScopes?: string[];
  error?: string | null;
}

export function GoogleIntegrationPanel({
  sensitiveApiFetch,
  onConfigChanged,
}: {
  sensitiveApiFetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  onConfigChanged?: () => void;
}) {
  const { apiFetch } = useAuth();
  const fetcher = sensitiveApiFetch || apiFetch;

  const [state, setState] = useState<IntegrationStateResponse | null>(null);
  const [clientIdDraft, setClientIdDraft] = useState('');
  const [redirectUriDraft, setRedirectUriDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [testing, setTesting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);

  const [workspaceToken, setWorkspaceToken] = useState<string | null>(() => getWorkspaceAccessToken());
  const [workspaceEmail, setWorkspaceEmail] = useState<string | null>(
    () => getWorkspaceUser()?.email || null
  );

  const [notice, setNotice] = useState<string | null>(null);
  const [authError, setAuthError] = useState<unknown>(null);
  const [testResult, setTestResult] = useState<TestConnectionResponse | null>(null);
  const [copiedDiag, setCopiedDiag] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const unsub = initWorkspaceAuth(
      (usr, tok) => {
        setWorkspaceToken(tok);
        setWorkspaceEmail(usr.email || null);
      },
      () => {
        setWorkspaceToken(null);
        setWorkspaceEmail(null);
      }
    );
    return () => unsub();
  }, []);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/google-integration');
      const data = await safeParseJson<IntegrationStateResponse>(res);
      if (res.ok && data) {
        setState(data);
        setClientIdDraft(data.clientId || '');
        setRedirectUriDraft(data.redirectUri || '');
        setResolvedGoogleClientConfig({
          clientId: data.clientId,
          source: data.source,
          redirectUri: data.redirectUri,
          origins: data.origins,
          redirectUris: data.redirectUris,
        });
      }
    } catch {
      // Non-blocking initial load
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void preloadGoogleWorkspaceOAuth().catch(() => null);
    void loadConfig();
  }, [loadConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setAuthError(null);
    const cleanId = cleanGoogleClientId(clientIdDraft);
    if (cleanId && !isValidGoogleClientId(cleanId)) {
      setAuthError(
        new Error('Google Client ID must not contain spaces and must end with ".apps.googleusercontent.com".')
      );
      setSaving(false);
      return;
    }

    try {
      const res = await fetcher('/api/admin/google-integration', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: cleanId,
          redirectUri: redirectUriDraft.trim(),
        }),
      });
      const data = await safeParseJson<IntegrationStateResponse & { error?: string }>(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to save Google Integration settings.');
      }
      setState(data);
      setClientIdDraft(data.clientId || cleanId);
      setRedirectUriDraft(data.redirectUri || redirectUriDraft.trim());
      setResolvedGoogleClientConfig({
        clientId: data.clientId || cleanId,
        source: data.source || 'database',
        redirectUri: data.redirectUri,
        origins: data.origins,
        redirectUris: data.redirectUris,
      });
      setNotice(
        cleanId
          ? 'Google OAuth Client ID saved to database and active across Dispatch Gmail, Google Forms, and Google Docs.'
          : 'Database Client ID override cleared.'
      );
      onConfigChanged?.();
    } catch (err) {
      setAuthError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    setNotice(null);
    setTestResult(null);
    try {
      const result = await workspaceGoogleSignIn(
        state?.gmailAutomation?.mailboxEmail || 'karansinghgmtpt@gmail.com'
      );
      setWorkspaceToken(result.accessToken);
      setWorkspaceEmail(result.user.email || 'Authorized Google Account');
      setNotice(
        `Connected as ${result.user.email || 'Authorized Account'} with ${result.grantedScopes.length} granted scopes.`
      );
    } catch (err) {
      setAuthError(err);
    } finally {
      setSigningIn(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setAuthError(null);
    setNotice(null);
    try {
      const activeTok = getWorkspaceAccessToken();
      const res = await apiFetch('/api/admin/google-integration/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(activeTok ? { 'x-gmail-access-token': activeTok } : {}),
        },
        body: JSON.stringify({}),
      });
      const data = await safeParseJson<TestConnectionResponse>(res);
      if (data) {
        setTestResult(data);
        if (data.ok) {
          setNotice(
            `Connection verified for ${data.connectedEmail || 'Google Account'} (Gmail + Drive + ${data.grantedScopes?.length || 0} scopes).`
          );
        } else if (data.error) {
          setAuthError(new Error(data.error));
        }
      }
    } catch (err) {
      setAuthError(err);
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setAuthError(null);
    setNotice(null);
    setTestResult(null);
    try {
      await workspaceLogout();
      await apiFetch('/api/admin/google-integration/disconnect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      setWorkspaceToken(null);
      setWorkspaceEmail(null);
      await loadConfig();
      setNotice('Disconnected active Google Workspace session and cleared server OAuth tokens.');
      onConfigChanged?.();
    } catch (err) {
      setAuthError(err);
    } finally {
      setDisconnecting(false);
    }
  };

  const handleCopyDiagnostics = async () => {
    const payload = buildGoogleDiagnosticsPayload({
      clientId: clientIdDraft || state?.clientId,
      redirectUri: redirectUriDraft || state?.redirectUri,
      scopes: WORKSPACE_SCOPES,
      errorCode: testResult && !testResult.ok ? testResult.status : undefined,
      errorMessage: testResult?.error || (!state?.isValid ? MISSING_CLIENT_ID_BANNER : undefined),
    });
    const text = formatGoogleDiagnosticsText(payload);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedDiag(true);
      window.setTimeout(() => setCopiedDiag(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const copyValue = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore
    }
  };

  const isClientIdConfigured = Boolean(state?.isValid || isValidGoogleClientId(clientIdDraft));
  const hasActiveSession = Boolean(workspaceToken);
  const serverTokenBroken =
    state?.gmailAutomation?.tokenStatus === 'error' ||
    state?.gmailAutomation?.tokenStatus === 'revoked';
  const statusBadge = !isClientIdConfigured
    ? { label: 'Not configured', classes: 'bg-rose-100 text-rose-800 border-rose-300' }
    : (testResult && !testResult.ok) || serverTokenBroken
    ? { label: serverTokenBroken ? 'Action Required' : 'Error', classes: 'bg-rose-100 text-rose-800 border-rose-300' }
    : hasActiveSession || state?.gmailAutomation?.hasRefreshToken
    ? { label: 'Connected', classes: 'bg-emerald-100 text-emerald-800 border-emerald-300' }
    : { label: 'Ready (Sign in required)', classes: 'bg-amber-100 text-amber-900 border-amber-300' };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display font-bold text-base text-[#10243A] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#D6A83E]" />
              Google Integration (OAuth 2.0 &amp; Workspace Modules 15–17)
            </h2>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded border text-[11px] font-bold ${statusBadge.classes}`}
            >
              {statusBadge.label === 'Connected' ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <AlertTriangle className="w-3 h-3" />
              )}
              {statusBadge.label}
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Single source of truth for Google Sign-In, Dispatch Gmail, Google Forms, and Google Docs.
            Never stores Client Secret or OAuth tokens in browser localStorage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyDiagnostics()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-[#10243A] text-xs font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
          >
            {copiedDiag ? (
              <Check className="w-3.5 h-3.5 text-emerald-700" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedDiag ? 'Diagnostics Copied' : 'Copy diagnostics'}
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadConfig()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-[#10243A] text-xs font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {!isClientIdConfigured && !loading && (
        <div className="p-3 rounded-md bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <div>
            <strong>{MISSING_CLIENT_ID_BANNER}</strong> — Paste your Google Cloud Web OAuth Client
            ID ending in <code className="font-mono">.apps.googleusercontent.com</code> below or set{' '}
            <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code> in server environment variables.
          </div>
        </div>
      )}

      {notice && (
        <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
          {notice}
        </div>
      )}

      <GoogleAuthErrorCard error={authError} onDismiss={() => setAuthError(null)} />

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-[#10243A] mb-1">
            Google OAuth 2.0 Client ID (Web application)
          </label>
          <input
            type="text"
            value={clientIdDraft}
            onChange={(e) => setClientIdDraft(e.target.value)}
            placeholder="1234567890-xxxxxxxxxxxxxxxxxxxxxxxx.apps.googleusercontent.com"
            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Active source:{' '}
            <strong className="font-mono">
              {state?.source === 'env'
                ? 'VITE_GOOGLE_CLIENT_ID (env)'
                : state?.source === 'database'
                ? 'PostgreSQL Settings'
                : 'Not set'}
            </strong>
            {state?.source === 'env' &&
              ' (VITE_GOOGLE_CLIENT_ID env var takes precedence over database override)'}
          </p>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#10243A] mb-1">
            Authorized Redirect URI (GOOGLE_REDIRECT_URI)
          </label>
          <input
            type="text"
            value={redirectUriDraft}
            onChange={(e) => setRedirectUriDraft(e.target.value)}
            placeholder="https://gmgtpt.com/api/auth/google/callback"
            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Server Client Secret (<code className="font-mono">GOOGLE_CLIENT_SECRET</code> /{' '}
            <code className="font-mono">GOOGLE_OAUTH_CLIENT_SECRET</code>):{' '}
            <strong
              className={
                !state?.clientSecretConfigured || serverTokenBroken
                  ? 'text-rose-700'
                  : 'text-emerald-700'
              }
            >
              {!state?.clientSecretConfigured
                ? 'Not set (required for offline GMAIL_REFRESH_TOKEN & 24/7 auto-reply)'
                : serverTokenBroken
                ? 'Set on server (rejected by Google — update secret & reconnect)'
                : 'Configured on server'}
            </strong>
          </p>
        </div>

        <div className="lg:col-span-2 flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Google Client ID'}
          </button>

          <button
            type="button"
            disabled={signingIn || !isClientIdConfigured}
            onClick={() => void handleGoogleSignIn()}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#D6A83E] text-[#10243A] text-xs font-bold rounded-md hover:bg-[#e3b74d] disabled:opacity-50 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {signingIn ? 'Opening Google...' : hasActiveSession ? 'Reconnect Google' : 'Sign in with Google'}
          </button>

          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTestConnection()}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#10243A] text-[#10243A] text-xs font-semibold rounded-md hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <Wifi className="w-3.5 h-3.5" />
            {testing ? 'Testing...' : 'Test Connection'}
          </button>

          <button
            type="button"
            disabled={disconnecting}
            onClick={() => void handleDisconnect()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-rose-300 text-rose-800 bg-rose-50 hover:bg-rose-100 text-xs font-semibold rounded-md disabled:opacity-60 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {disconnecting ? 'Disconnecting...' : 'Disconnect'}
          </button>
        </div>
      </form>

      {(hasActiveSession || testResult) && (
        <div className="p-3.5 rounded-md bg-[#F2F5F8] border border-slate-200 text-xs space-y-1.5">
          <p className="font-semibold text-[#10243A]">
            Active Workspace Session:{' '}
            <span className="font-mono">{workspaceEmail || testResult?.connectedEmail || 'Authorized'}</span>
            {' · '}
            Scopes granted: {getWorkspaceGrantedScopes().length || testResult?.grantedScopes?.length || 0}
          </p>
          {testResult && (
            <p className="text-[11px] text-slate-700 font-mono">
              Client ID valid: {testResult.clientIdValid ? 'YES' : 'NO'} · Token verified:{' '}
              {testResult.tokenVerified ? 'YES' : 'NO'} · Gmail API:{' '}
              {testResult.gmailOk ? 'PASS' : testResult.gmailError || 'FAIL'} · Drive API:{' '}
              {testResult.driveOk ? 'PASS' : testResult.driveError || 'FAIL'}
            </p>
          )}
        </div>
      )}

      {state && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1 text-xs">
          <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-3.5 space-y-2">
            <p className="font-bold text-[#10243A]">
              Exact Authorized JavaScript Origins (add all to Google Cloud):
            </p>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {state.origins.map((origin) => (
                <div
                  key={origin}
                  className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2 py-1"
                >
                  <code className="font-mono text-[11px] text-slate-800 truncate">{origin}</code>
                  <button
                    type="button"
                    onClick={() => void copyValue(`orig:${origin}`, origin)}
                    className="text-[10px] font-semibold text-[#10243A] hover:underline shrink-0 cursor-pointer"
                  >
                    {copiedKey === `orig:${origin}` ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-3.5 space-y-2">
            <p className="font-bold text-[#10243A]">
              Exact Authorized Redirect URIs (add to Google Cloud):
            </p>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {state.redirectUris.map((uri) => (
                <div
                  key={uri}
                  className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded px-2 py-1"
                >
                  <code className="font-mono text-[11px] text-slate-800 truncate">{uri}</code>
                  <button
                    type="button"
                    onClick={() => void copyValue(`redir:${uri}`, uri)}
                    className="text-[10px] font-semibold text-[#10243A] hover:underline shrink-0 cursor-pointer"
                  >
                    {copiedKey === `redir:${uri}` ? 'Copied' : 'Copy'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
