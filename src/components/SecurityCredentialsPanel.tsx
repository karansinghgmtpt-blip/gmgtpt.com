import React, { useCallback, useEffect, useState } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import {
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { safeParseJson } from '../lib/http';
import {
  PasskeyIframeBlockedError,
  formatWebAuthnError,
  getPasskeyEnvironmentStatus,
} from '../lib/webauthnClient';

interface PasskeyItem {
  id: number;
  label: string;
  deviceType?: string | null;
  backedUp?: boolean;
  createdAt: string;
  lastUsedAt?: string | null;
}

export function SecurityCredentialsPanel({
  showTotp = true,
}: {
  showTotp?: boolean;
}) {
  const { apiFetch } = useAuth();
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [passkeyLabel, setPasskeyLabel] = useState('');
  const [registeringPasskey, setRegisteringPasskey] = useState(false);

  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpSetup, setTotpSetup] = useState<{
    qrDataUrl: string;
    manualKey: string;
    setupToken: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [disableConfirm, setDisableConfirm] = useState('');
  const [totpLoading, setTotpLoading] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [iframeBlocked, setIframeBlocked] = useState(false);

  const passkeyEnv = getPasskeyEnvironmentStatus('publickey-credentials-create');
  const webAuthnAvailable = passkeyEnv.supported;

  const loadCredentials = useCallback(async () => {
    try {
      const [pkRes, totpRes] = await Promise.all([
        apiFetch('/api/auth/passkeys'),
        showTotp ? apiFetch('/api/auth/totp/status') : Promise.resolve(null),
      ]);
      if (pkRes.ok) {
        const pkData = await safeParseJson(pkRes);
        setPasskeys(Array.isArray(pkData.passkeys) ? pkData.passkeys : []);
      }
      if (totpRes && totpRes.ok) {
        const totpData = await safeParseJson(totpRes);
        setTotpEnabled(Boolean(totpData.totpEnabled));
      }
    } catch {
      // Non-fatal load error
    }
  }, [apiFetch, showTotp]);

  useEffect(() => {
    void loadCredentials();
  }, [loadCredentials]);

  const handleRegisterPasskey = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setRegisteringPasskey(true);
    try {
      const optRes = await apiFetch('/api/auth/passkey/register-options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const optData = await safeParseJson(optRes);
      if (!optRes.ok) {
        throw new Error(optData.error || 'Could not start passkey registration.');
      }

      const startedAt = Date.now();
      let attestation;
      try {
        attestation = await startRegistration({ optionsJSON: optData.options });
      } catch (webAuthnErr: any) {
        const formatted = formatWebAuthnError(webAuthnErr, 'register', Date.now() - startedAt);
        if (formatted instanceof PasskeyIframeBlockedError) {
          setIframeBlocked(true);
        }
        throw formatted;
      }

      const verifyRes = await apiFetch('/api/auth/passkey/register-verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeToken: optData.challengeToken,
          label: passkeyLabel.trim() || 'Device Passkey',
          response: attestation,
        }),
      });
      const verifyData = await safeParseJson(verifyRes);
      if (!verifyRes.ok) {
        throw new Error(verifyData.error || 'Passkey verification failed.');
      }

      setPasskeyLabel('');
      setIframeBlocked(false);
      setStatusMessage('Passkey registered! You can now sign in with biometrics or your security key.');
      await loadCredentials();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to register passkey.');
    } finally {
      setRegisteringPasskey(false);
    }
  };

  const handleDeletePasskey = async (id: number) => {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await apiFetch(`/api/auth/passkeys/${id}`, { method: 'DELETE' });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Unable to remove passkey.');
      setStatusMessage('Passkey removed.');
      await loadCredentials();
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to remove passkey.');
    }
  };

  const handleStartTotp = async () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setTotpLoading(true);
    try {
      const res = await apiFetch('/api/auth/totp/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Unable to start Authenticator setup.');
      setTotpSetup(data);
      setTotpCode('');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to initialize Authenticator 2FA.');
    } finally {
      setTotpLoading(false);
    }
  };

  const handleEnableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpSetup) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setTotpLoading(true);
    try {
      const res = await apiFetch('/api/auth/totp/enable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          setupToken: totpSetup.setupToken,
          code: totpCode.trim(),
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Invalid authenticator code.');
      setTotpEnabled(true);
      setTotpSetup(null);
      setTotpCode('');
      setStatusMessage(data.message || 'Authenticator App 2FA enabled.');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to verify authenticator code.');
    } finally {
      setTotpLoading(false);
    }
  };

  const handleDisableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setTotpLoading(true);
    try {
      const isSixDigits = /^\d{6}$/.test(disableConfirm.trim());
      const res = await apiFetch('/api/auth/totp/disable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isSixDigits ? { code: disableConfirm.trim() } : { password: disableConfirm }
        ),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Unable to disable Authenticator 2FA.');
      setTotpEnabled(false);
      setDisableConfirm('');
      setStatusMessage(data.message || 'Authenticator App 2FA disabled.');
    } catch (err: any) {
      setErrorMessage(err?.message || 'Unable to disable Authenticator 2FA.');
    } finally {
      setTotpLoading(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
      <div>
        <h3 className="font-display font-bold text-base text-[#10243A] flex items-center gap-2">
          <Fingerprint className="w-4 h-4 text-[#D6A83E]" />
          Passkeys &amp; Multi-Factor Protection
        </h3>
        <p className="text-xs text-slate-600 mt-1">
          Register phishing-resistant Passkeys (Face ID, Touch ID, Windows Hello, or hardware key)
          and Authenticator App 2FA.
        </p>
      </div>

      {statusMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md space-y-2">
          <p>{errorMessage}</p>
          {(iframeBlocked || passkeyEnv.blockedByIframePolicy) && typeof window !== 'undefined' && (
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block font-semibold underline text-[#10243A]"
            >
              Open in Standalone Browser Tab to Register Passkey →
            </a>
          )}
        </div>
      )}

      {/* Passkeys (WebAuthn) */}
      <div className="border border-slate-200 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-[#10243A] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#D6A83E]" />
              Passkeys (WebAuthn / FIDO2)
            </p>
            <p className="text-[11px] text-slate-500">
              Sign in without typing a password using your device biometrics or security key.
            </p>
          </div>
          {!webAuthnAvailable ? (
            <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
              Browser WebAuthn unavailable
            </span>
          ) : passkeyEnv.blockedByIframePolicy ? (
            <a
              href={typeof window !== 'undefined' ? window.location.href : '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded underline"
            >
              Open standalone tab for Passkeys
            </a>
          ) : null}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={passkeyLabel}
            onChange={(e) => setPasskeyLabel(e.target.value)}
            placeholder="Label (e.g. MacBook Touch ID, Work Phone)"
            maxLength={60}
            className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md"
          />
          <button
            type="button"
            disabled={!webAuthnAvailable || registeringPasskey}
            onClick={() => void handleRegisterPasskey()}
            className="px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] disabled:opacity-60 cursor-pointer inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            {registeringPasskey ? 'Waiting for Device...' : 'Add Passkey'}
          </button>
        </div>

        {passkeys.length > 0 ? (
          <div className="space-y-2 pt-1">
            {passkeys.map((pk) => (
              <div
                key={pk.id}
                className="flex items-center justify-between gap-3 bg-[#F2F5F8] border border-slate-200 rounded px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-[#10243A]">{pk.label}</p>
                  <p className="text-[11px] text-slate-500">
                    Added {new Date(pk.createdAt).toLocaleDateString()}
                    {pk.lastUsedAt
                      ? ` · Last used ${new Date(pk.lastUsedAt).toLocaleDateString()}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeletePasskey(pk.id)}
                  className="text-rose-700 hover:text-rose-900 p-1.5 rounded hover:bg-rose-50 cursor-pointer"
                  aria-label={`Remove passkey ${pk.label}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500">No passkeys registered on this account yet.</p>
        )}
      </div>

      {/* Authenticator App TOTP 2FA */}
      {showTotp && (
        <div className="border border-slate-200 rounded-md p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#10243A] flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-[#D6A83E]" />
                Authenticator App 2FA (TOTP)
              </p>
              <p className="text-[11px] text-slate-500">
                Works offline with Google Authenticator, Authy, or 1Password—even if SMTP email is unavailable.
              </p>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded text-[11px] font-semibold ${
                totpEnabled
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              {totpEnabled ? 'Active' : 'Not Configured'}
            </span>
          </div>

          {totpEnabled ? (
            <form onSubmit={handleDisableTotp} className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                type="password"
                value={disableConfirm}
                onChange={(e) => setDisableConfirm(e.target.value)}
                placeholder="Enter 6-digit TOTP code or account password to disable"
                required
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <button
                type="submit"
                disabled={totpLoading}
                className="px-4 py-2 border border-rose-300 text-rose-800 text-xs font-semibold rounded-md hover:bg-rose-50 cursor-pointer"
              >
                {totpLoading ? 'Disabling...' : 'Disable Authenticator 2FA'}
              </button>
            </form>
          ) : totpSetup ? (
            <form onSubmit={handleEnableTotp} className="space-y-3 pt-1">
              <div className="flex flex-col sm:flex-row items-start gap-4 bg-[#F2F5F8] p-3 rounded-md border border-slate-200">
                <img
                  src={totpSetup.qrDataUrl}
                  alt="Scan Authenticator QR Code"
                  className="w-36 h-36 bg-white p-1.5 rounded border border-slate-200 shrink-0"
                />
                <div className="space-y-2 text-xs text-slate-700">
                  <p className="font-semibold text-[#10243A]">
                    1. Scan this QR code in Google Authenticator, Authy, or 1Password
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Or enter the manual key:
                  </p>
                  <p className="font-mono text-[11px] bg-white border border-slate-200 px-2.5 py-1.5 rounded select-all break-all">
                    {totpSetup.manualKey}
                  </p>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code to confirm"
                  className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  disabled={totpLoading}
                  className="px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {totpLoading ? 'Verifying...' : 'Verify & Enable'}
                </button>
                <button
                  type="button"
                  onClick={() => setTotpSetup(null)}
                  className="px-3 py-2 border border-slate-300 text-xs font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              disabled={totpLoading}
              onClick={() => void handleStartTotp()}
              className="px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer inline-flex items-center gap-1.5"
            >
              <Smartphone className="w-3.5 h-3.5" />
              {totpLoading ? 'Generating QR...' : 'Set Up Authenticator App'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
