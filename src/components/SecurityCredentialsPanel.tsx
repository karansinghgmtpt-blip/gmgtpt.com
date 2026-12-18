import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { safeParseJson } from '../lib/http';

export function SecurityCredentialsPanel({
  showTotp = true,
}: {
  showTotp?: boolean;
}) {
  const { apiFetch } = useAuth();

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

  const loadCredentials = useCallback(async () => {
    if (!showTotp) return;
    try {
      const totpRes = await apiFetch('/api/auth/totp/status');
      if (totpRes.ok) {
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

  if (!showTotp) {
    return null;
  }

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
          <ShieldCheck className="w-4 h-4 text-[#D6A83E]" />
          Multi-Factor Protection
        </h3>
        <p className="text-xs text-slate-600 mt-1">
          Configure Authenticator App 2FA for extra protection on your administrator account.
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
        </div>
      )}

      {/* Authenticator App TOTP 2FA */}
      <div className="border border-slate-200 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-[#10243A] flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#D6A83E]" />
              Authenticator App 2FA (TOTP)
            </p>
            <p className="text-[11px] text-slate-500">
              Works offline with Google Authenticator, Authy, or 1Password—even if email is unavailable.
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
                <p className="text-[11px] text-slate-600">Or enter the manual key:</p>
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
    </div>
  );
}
