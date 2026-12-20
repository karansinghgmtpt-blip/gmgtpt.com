import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  Power,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getGmailAccessToken } from '../lib/gmail';
import {
  classifyGoogleOAuthError,
  fetchResolvedGoogleClientConfig,
  getSyncGoogleClientConfig,
  GMAIL_AUTOREPLY_SCOPES,
  preloadGoogleWorkspaceOAuth,
  requestGoogleAuthCodeViaGis,
} from '../lib/googleWorkspaceAuth';
import { safeParseJson } from '../lib/http';
import { GoogleAuthErrorCard } from './GoogleAuthErrorCard';

export interface GmailAutomationStatus {
  mailboxEmail: string;
  enabled: boolean;
  hasRefreshToken: boolean;
  tokenStatus: string;
  tokenError: string | null;
  lastHistoryId: string | null;
  watchExpiration: string | null;
  watchTopic: string | null;
  watchError: string | null;
  vacationEnabled: boolean;
  vacationUpdatedAt: string | null;
  lastCheckedAt: string | null;
  lastReplySentAt: string | null;
  pollerRunning: boolean;
  pollerLastHeartbeatAt: string | null;
  oauthClientConfigured: boolean;
  clientSecretConfigured?: boolean;
  oauthClientId: string;
  pubsubConfigured: boolean;
}

export interface AutoReplyLogItem {
  id: number;
  channel: string;
  senderEmail: string;
  senderName: string | null;
  subject: string | null;
  status: string;
  skipReason: string | null;
  attemptCount?: number;
  lastError?: string | null;
  createdAt: string;
}

export interface AutoReplyStatusResponse {
  counts: { sent: number; skipped: number; failed: number };
  smtpConfigured: boolean;
  smtpIssue: string | null;
  dnsAuth?: {
    domain: string;
    senderSource: string;
    senderEmail: string;
    domainExists: boolean;
    spf: { present: boolean; record: string | null };
    dkim: { present: boolean; selectors: Record<string, string> };
    dmarc: { present: boolean; record: string | null };
    readyForExternalRecipients: boolean;
    warnings: string[];
  };
  gmailAutomation?: GmailAutomationStatus;
  logs: AutoReplyLogItem[];
}

function formatDateTime(iso: string | null | undefined, fallback: string): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  return d.toLocaleString();
}

export function PermanentGmailAutoReplyPanel({
  status: externalStatus,
  onStatusUpdated,
  onOpenDispatchGmail,
  showLogs = true,
  compact = false,
}: {
  status?: AutoReplyStatusResponse | null;
  onStatusUpdated?: (next: AutoReplyStatusResponse) => void;
  onOpenDispatchGmail?: () => void;
  showLogs?: boolean;
  compact?: boolean;
}) {
  const { apiFetch, user } = useAuth();
  const [internalStatus, setInternalStatus] = useState<AutoReplyStatusResponse | null>(
    externalStatus || null
  );
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [sweeping, setSweeping] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<unknown>(null);

  const status = externalStatus ?? internalStatus;
  const gmail = status?.gmailAutomation;

  const refreshStatus = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/auto-reply/status');
      const data = await safeParseJson<AutoReplyStatusResponse>(res);
      if (res.ok && data) {
        setInternalStatus(data);
        onStatusUpdated?.(data);
      }
    } catch {
      // Non-blocking refresh
    } finally {
      setLoading(false);
    }
  }, [apiFetch, onStatusUpdated, user]);

  useEffect(() => {
    void preloadGoogleWorkspaceOAuth().catch(() => null);
    if (!externalStatus && user) {
      void refreshStatus();
    }
  }, [externalStatus, refreshStatus, user]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const connected = url.searchParams.get('gmail_connected');
      const oauthErr = url.searchParams.get('gmail_oauth_error');
      const errCode = url.searchParams.get('gmail_error_code');
      if (connected === '1') {
        setBannerNotice(
          'Permanent Gmail auto-reply reconnected! Server refresh token saved and 24/7 polling active.'
        );
        void refreshStatus();
      } else if (oauthErr) {
        setBannerError(
          classifyGoogleOAuthError({
            rawError: errCode || 'oauth_error',
            rawDescription: oauthErr,
            scopes: GMAIL_AUTOREPLY_SCOPES,
          })
        );
      }
      if (connected || oauthErr || errCode) {
        url.searchParams.delete('gmail_connected');
        url.searchParams.delete('gmail_oauth_error');
        url.searchParams.delete('gmail_error_code');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    } catch {
      // Ignore query parse failures
    }
  }, [refreshStatus]);

  const handleConnectGmail = async () => {
    setConnecting(true);
    setBannerError(null);
    setBannerNotice(null);

    try {
      const isStandaloneWindow = typeof window !== 'undefined' && window.top === window.self;
      const syncCfg = getSyncGoogleClientConfig();
      const resolvedCfg =
        !isStandaloneWindow && syncCfg.isValid && syncCfg.clientId
          ? syncCfg
          : await fetchResolvedGoogleClientConfig(true);

      if (!resolvedCfg.isValid || !resolvedCfg.clientId) {
        throw classifyGoogleOAuthError({
          rawError: 'missing_client_id',
          rawDescription: resolvedCfg.rawIssue,
          clientId: resolvedCfg.clientId,
          redirectUri: resolvedCfg.redirectUri,
          scopes: GMAIL_AUTOREPLY_SCOPES,
        });
      }

      const secretConfigured =
        gmail?.clientSecretConfigured ?? gmail?.oauthClientConfigured ?? false;
      if (!secretConfigured) {
        throw classifyGoogleOAuthError({
          rawError: 'missing_client_secret',
          rawDescription:
            'Missing Google OAuth Client Secret (GOOGLE_CLIENT_SECRET or GOOGLE_OAUTH_CLIENT_SECRET). Add it in your environment variables so the server can exchange codes and refresh GMAIL_REFRESH_TOKEN automatically.',
          clientId: resolvedCfg.clientId,
          redirectUri: resolvedCfg.redirectUri,
          scopes: GMAIL_AUTOREPLY_SCOPES,
        });
      }

      if (isStandaloneWindow) {
        const currentTab =
          new URLSearchParams(window.location.search).get('tab') || (compact ? 'gmail' : 'reports');
        const urlRes = await apiFetch(
          `/api/admin/gmail/oauth-url?origin=${encodeURIComponent(window.location.origin)}&returnTab=${encodeURIComponent(currentTab)}`
        );
        const urlData = await safeParseJson<{
          url?: string;
          error?: string;
          errorCode?: string;
        }>(urlRes);
        if (!urlRes.ok || !urlData?.url) {
          throw classifyGoogleOAuthError({
            rawError: urlData?.errorCode || 'oauth_error',
            rawDescription: urlData?.error || 'Unable to build Gmail OAuth redirect URL.',
            clientId: resolvedCfg.clientId,
            redirectUri: resolvedCfg.redirectUri,
            scopes: GMAIL_AUTOREPLY_SCOPES,
          });
        }
        window.location.assign(urlData.url);
        return;
      }

      const code = await requestGoogleAuthCodeViaGis({
        scopes: GMAIL_AUTOREPLY_SCOPES,
        hint: gmail?.mailboxEmail || 'karansinghgmtpt@gmail.com',
        uxMode: 'popup',
      });

      const res = await apiFetch('/api/admin/gmail/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, flow: 'popup' }),
      });
      const data = await safeParseJson<{
        error?: string;
        errorCode?: string;
        gmailAutomation?: GmailAutomationStatus;
      }>(res);
      if (!res.ok) {
        throw classifyGoogleOAuthError({
          rawError: data?.errorCode || 'oauth_error',
          rawDescription: data?.error || 'Failed to save permanent Gmail connection.',
          clientId: resolvedCfg.clientId,
          redirectUri: resolvedCfg.redirectUri,
          scopes: GMAIL_AUTOREPLY_SCOPES,
        });
      }
      setBannerNotice(
        'Permanent Gmail auto-reply connected! The server will now refresh tokens and reply 24/7 automatically.'
      );
      await refreshStatus();
    } catch (err: any) {
      setBannerError(err || new Error('Unable to connect Gmail.'));
    } finally {
      setConnecting(false);
    }
  };

  const handleToggleEnabled = async () => {
    if (!gmail) return;
    setToggling(true);
    setBannerError(null);
    setBannerNotice(null);
    try {
      const nextEnabled = !gmail.enabled;
      const activeToken = getGmailAccessToken();
      const res = await apiFetch('/api/admin/gmail/auto-reply/toggle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(activeToken ? { 'x-gmail-access-token': activeToken } : {}),
        },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = await safeParseJson<{ error?: string }>(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Unable to update auto-reply switch.');
      }
      setBannerNotice(
        nextEnabled
          ? 'Permanent Gmail Auto-Reply switched ON.'
          : 'Permanent Gmail Auto-Reply paused (Kill Switch OFF).'
      );
      await refreshStatus();
    } catch (err: any) {
      setBannerError(err?.message || 'Unable to toggle auto-reply.');
    } finally {
      setToggling(false);
    }
  };

  const handleManualSweep = async () => {
    setSweeping(true);
    setBannerError(null);
    setBannerNotice(null);
    try {
      const resolvedCfg = await fetchResolvedGoogleClientConfig();
      const res = await apiFetch('/api/admin/gmail/auto-reply/sweep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await safeParseJson<{
        ok?: boolean;
        error?: string;
        errorCode?: string;
        summary?: {
          ran?: boolean;
          dryRun?: boolean;
          trigger?: string;
          checked: number;
          sent: number;
          skipped: number;
          failed: number;
          note?: string;
          errorCode?: string;
        };
      }>(res);
      if (!res.ok) {
        throw classifyGoogleOAuthError({
          rawError: data?.errorCode || data?.summary?.errorCode || 'oauth_error',
          rawDescription: data?.error || data?.summary?.note || 'Failed to run Gmail sweep.',
          clientId: resolvedCfg.clientId,
          redirectUri: resolvedCfg.redirectUri,
          scopes: GMAIL_AUTOREPLY_SCOPES,
        });
      }
      const s = data?.summary;
      if (s?.note) {
        setBannerNotice(s.note);
      } else if (s) {
        setBannerNotice(
          `Inbox check complete: ${s.checked} checked · ${s.sent} sent · ${s.skipped} skipped · ${s.failed} failed.`
        );
      }
      await refreshStatus();
    } catch (err: any) {
      setBannerError(err || new Error('Unable to run sweep.'));
    } finally {
      setSweeping(false);
    }
  };

  const isRevokedOrError =
    gmail?.tokenStatus === 'revoked' || gmail?.tokenStatus === 'error';
  const isPermanentActive = Boolean(
    gmail?.enabled && gmail?.hasRefreshToken && gmail?.tokenStatus === 'healthy'
  );
  const isPaused = gmail ? !gmail.enabled : false;

  const statusBadge = isRevokedOrError
    ? {
        label: 'Token Action Required',
        classes: 'bg-rose-100 text-rose-800 border-rose-300',
      }
    : isPaused
    ? {
        label: 'Auto-Reply: PAUSED (OFF)',
        classes: 'bg-amber-100 text-amber-900 border-amber-300',
      }
    : isPermanentActive
    ? {
        label: 'Auto-Reply: ACTIVE (permanent)',
        classes: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      }
    : gmail?.tokenStatus === 'vacation_only'
    ? {
        label: 'Google Vacation Backup Active',
        classes: 'bg-blue-100 text-blue-900 border-blue-300',
      }
    : {
        label: 'Awaiting One-Time Gmail Connect',
        classes: 'bg-slate-100 text-slate-700 border-slate-300',
      };

  const tokenHealthText =
    gmail?.tokenStatus === 'healthy' && gmail.hasRefreshToken
      ? 'Healthy (24/7 Offline Refresh)'
      : gmail?.tokenStatus === 'revoked'
      ? 'Revoked / Expired'
      : gmail?.tokenStatus === 'error'
      ? 'Error (Needs Reconnect)'
      : gmail?.tokenStatus === 'vacation_only'
      ? 'Session + Google Vacation Backup'
      : 'Not Connected';

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-start gap-2.5">
          <Bot className="w-5 h-5 text-[#B68924] mt-0.5 shrink-0" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display font-bold text-sm text-[#10243A]">
                24/7 Permanent Gmail &amp; Enquiry Auto-Reply
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-bold ${statusBadge.classes}`}
              >
                {isPermanentActive ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : isRevokedOrError ? (
                  <AlertTriangle className="w-3 h-3" />
                ) : (
                  <Clock className="w-3 h-3" />
                )}
                {statusBadge.label}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Runs automatically on the server for{' '}
              <span className="font-mono font-semibold text-[#10243A]">
                {gmail?.mailboxEmail || 'karansinghgmtpt@gmail.com'}
              </span>{' '}
              with no browser tab required (Pub/Sub watch + 45s poller + Google Vacation backup, max
              3 replies/sender/day, loop &amp; no-reply protection).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={connecting}
            onClick={() => void handleConnectGmail()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer disabled:opacity-60 ${
              isRevokedOrError || !gmail?.hasRefreshToken
                ? 'bg-[#10243A] text-white hover:bg-[#193554]'
                : 'border border-slate-300 text-[#10243A] hover:bg-slate-50'
            }`}
          >
            <Mail className="w-3.5 h-3.5 text-[#D6A83E]" />
            {connecting
              ? 'Connecting...'
              : isRevokedOrError || gmail?.hasRefreshToken
              ? 'Reconnect Gmail'
              : 'Connect Gmail'}
          </button>

          {gmail && (
            <button
              type="button"
              disabled={toggling}
              onClick={() => void handleToggleEnabled()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer disabled:opacity-60 ${
                gmail.enabled
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-amber-600 text-white hover:bg-amber-700'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {gmail.enabled ? 'Switch: ON' : 'Switch: OFF'}
            </button>
          )}

          <button
            type="button"
            disabled={sweeping || loading}
            onClick={() => void handleManualSweep()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#10243A] text-[#10243A] rounded-md text-xs font-semibold hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${sweeping ? 'animate-spin' : ''}`} />
            {sweeping ? 'Checking...' : 'Check Inbox Now'}
          </button>

          {onOpenDispatchGmail && (
            <button
              type="button"
              onClick={onOpenDispatchGmail}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-slate-700 rounded-md text-xs font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Open Mailbox
            </button>
          )}
        </div>
      </div>

      {isRevokedOrError && gmail?.tokenError && (
        <div className="p-3.5 rounded-md bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <div className="space-y-2 flex-1">
            <div className="space-y-0.5">
              <p className="font-bold">Gmail Token Needs Reconnection</p>
              <p>{gmail.tokenError}</p>
            </div>
            {gmail.tokenError.toLowerCase().includes('invalid_client') && (
              <div className="rounded bg-white/80 border border-rose-200 p-2.5 text-[11px] text-rose-950 space-y-1.5">
                <p className="font-semibold">How to fix this in 1 minute:</p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Open your Web OAuth client starting with{' '}
                    <span className="font-mono font-semibold">212440251531-…</span> in Google Cloud
                    Console → <strong>APIs &amp; Services → Credentials</strong>.
                  </li>
                  <li>
                    Copy its current <strong>Client secret</strong> (or click{' '}
                    <strong>Add secret / Reset secret</strong> if old/rotated).
                  </li>
                  <li>
                    Update <span className="font-mono font-semibold">GOOGLE_CLIENT_SECRET</span> (and
                    remove any stale <span className="font-mono">GOOGLE_OAUTH_CLIENT_SECRET</span>) in
                    your app&apos;s Secrets / environment variables, restart, then click{' '}
                    <strong>Reconnect Gmail</strong>.
                  </li>
                </ol>
                <a
                  href="https://console.cloud.google.com/apis/credentials"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 mt-1 font-semibold text-[#10243A] hover:underline"
                >
                  Open Google Cloud Credentials
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {!isRevokedOrError && gmail && !gmail.clientSecretConfigured && (
        <div className="p-3 rounded-md bg-rose-50 border border-rose-300 text-rose-900 text-xs">
          <strong>Missing Server Client Secret:</strong> Add{' '}
          <span className="font-mono font-semibold">GOOGLE_CLIENT_SECRET</span> (or{' '}
          <span className="font-mono font-semibold">GOOGLE_OAUTH_CLIENT_SECRET</span>) in your
          environment variables so the server can refresh <span className="font-mono">GMAIL_REFRESH_TOKEN</span>{' '}
          and run <strong>Check Inbox Now</strong> / <strong>Reconnect Gmail</strong> automatically.
        </div>
      )}

      {!isRevokedOrError && gmail && gmail.clientSecretConfigured && !gmail.hasRefreshToken && (
        <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-900 text-xs">
          <strong>One-time permanent setup:</strong> Click <strong>Connect Gmail</strong> once (with
          your Google Cloud OAuth consent screen set to <strong>In production</strong>) so the
          server keeps auto-replying 24/7 even when all browsers are closed.
        </div>
      )}

      {bannerNotice && (
        <div className="p-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
          {bannerNotice}
        </div>
      )}

      {Boolean(bannerError) &&
        !(
          isRevokedOrError &&
          gmail?.tokenError &&
          String((bannerError as any)?.message || bannerError || '').includes('invalid_client') &&
          gmail.tokenError.toLowerCase().includes('invalid_client')
        ) && (
          <GoogleAuthErrorCard error={bannerError} onDismiss={() => setBannerError(null)} />
        )}

      {/* Health & Status Metrics Grid */}
      <div className={`grid grid-cols-2 ${compact ? 'sm:grid-cols-4' : 'sm:grid-cols-3 lg:grid-cols-6'} gap-2.5 text-xs`}>
        <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-2.5">
          <p className="text-[11px] text-slate-500">Token Health</p>
          <p
            className={`font-semibold text-xs mt-1 ${
              isRevokedOrError
                ? 'text-rose-700'
                : gmail?.hasRefreshToken
                ? 'text-emerald-700'
                : 'text-[#10243A]'
            }`}
          >
            {tokenHealthText}
          </p>
        </div>

        <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-2.5">
          <p className="text-[11px] text-slate-500">Last Check Time</p>
          <p className="font-mono font-semibold text-[11px] text-[#10243A] mt-1">
            {formatDateTime(gmail?.lastCheckedAt, 'Pending')}
          </p>
        </div>

        <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-2.5">
          <p className="text-[11px] text-slate-500">Last Reply Sent</p>
          <p className="font-mono font-semibold text-[11px] text-[#10243A] mt-1">
            {formatDateTime(gmail?.lastReplySentAt, 'None yet')}
          </p>
        </div>

        <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-2.5">
          <p className="text-[11px] text-slate-500">Watch Expiry</p>
          <p className="font-mono font-semibold text-[11px] text-[#10243A] mt-1">
            {gmail?.watchExpiration
              ? formatDateTime(gmail.watchExpiration, 'Active')
              : gmail?.pubsubConfigured
              ? 'Pending Watch'
              : gmail?.pollerRunning
              ? '45s Poller Active'
              : 'Standby'}
          </p>
        </div>

        {!compact && (
          <>
            <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-2.5">
              <p className="text-[11px] text-slate-500">Auto-Replies Sent</p>
              <p className="font-mono font-bold text-base text-emerald-700 tabular-nums">
                {status?.counts?.sent ?? 0}
              </p>
            </div>
            <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-2.5">
              <p className="text-[11px] text-slate-500">Skipped / Failed</p>
              <p className="font-mono font-bold text-base text-[#10243A] tabular-nums">
                {status?.counts?.skipped ?? 0}{' '}
                <span className="text-xs font-normal text-rose-700">
                  / {status?.counts?.failed ?? 0}
                </span>
              </p>
            </div>
          </>
        )}
      </div>

      {!compact && status?.dnsAuth && (
        <div className="p-3 rounded-md border border-slate-200 bg-slate-50 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[#10243A] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#B68924]" />
              Domain Auth ({status.dnsAuth.domain}) · Google Vacation Backup:{' '}
              {gmail?.vacationEnabled ? 'Active' : 'Off'}
            </span>
            <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
              <span
                className={`px-2 py-0.5 rounded font-semibold ${
                  status.dnsAuth.spf.present
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                SPF: {status.dnsAuth.spf.present ? 'OK' : 'Missing'}
              </span>
              <span
                className={`px-2 py-0.5 rounded font-semibold ${
                  status.dnsAuth.dkim.present
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                DKIM: {status.dnsAuth.dkim.present ? 'OK' : 'Missing'}
              </span>
              <span
                className={`px-2 py-0.5 rounded font-semibold ${
                  status.dnsAuth.dmarc.present
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                DMARC: {status.dnsAuth.dmarc.present ? 'OK' : 'Missing'}
              </span>
            </div>
          </div>
          {status.dnsAuth.warnings.length > 0 && (
            <ul className="list-disc pl-4 space-y-0.5 text-amber-900">
              {status.dnsAuth.warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {showLogs && status?.logs && status.logs.length > 0 && (
        <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-md divide-y divide-slate-200 text-xs">
          {status.logs.slice(0, 20).map((item) => (
            <div
              key={item.id}
              className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <span
                  className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase mr-2 ${
                    item.status === 'sent'
                      ? 'bg-emerald-100 text-emerald-800'
                      : item.status === 'failed'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {item.status}
                </span>
                <span className="font-mono font-medium text-[#10243A]">{item.senderEmail}</span>
                <span className="text-slate-500">
                  {' '}
                  · {item.channel}
                  {item.skipReason ? ` (${item.skipReason})` : ''}
                  {item.lastError ? ` — ${item.lastError}` : ''}
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                {new Date(item.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
