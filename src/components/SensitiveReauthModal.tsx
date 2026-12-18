import React, { useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { safeParseJson } from '../lib/http';

export function SensitiveReauthModal({
  open,
  hasPassword,
  onCancel,
  onVerified,
}: {
  open: boolean;
  hasPassword?: boolean;
  onCancel: () => void;
  onVerified: (reauthToken: string) => void;
}) {
  const { apiFetch } = useAuth();
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const resetAndClose = () => {
    setPassword('');
    setTotpCode('');
    setError(null);
    onCancel();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password && !totpCode.trim()) {
      setError('Enter your administrator password or 6-digit authenticator code.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/reverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: password || undefined,
          totpCode: totpCode.trim() || undefined,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok || !data?.reauthToken) {
        throw new Error(data?.error || 'Identity verification failed.');
      }
      setPassword('');
      setTotpCode('');
      onVerified(data.reauthToken);
    } catch (err: any) {
      setError(err?.message || 'Unable to verify identity.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gmg-reauth-title"
      className="fixed inset-0 z-[90] bg-[#07111E]/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
        <div className="bg-[#10243A] text-white px-5 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#D6A83E] text-[#10243A] flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F3D48B]">
                Sensitive Action Check
              </p>
              <h2 id="gmg-reauth-title" className="font-display font-bold text-base">
                Confirm Administrator Identity
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="p-1 rounded text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Re-verification is enabled for sensitive actions (such as changing security settings,
            updating passwords, or deleting records). Confirm your identity once—valid for 5
            minutes.
          </p>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
              {error}
            </div>
          )}

          {hasPassword !== false && (
            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Administrator Password
              </label>
              <input
                type="password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#10243A] mb-1">
              Authenticator App 6-Digit Code {hasPassword !== false ? '(optional fallback)' : ''}
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={resetAndClose}
              className="px-4 py-2 border border-slate-300 text-xs font-semibold text-slate-700 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] disabled:opacity-60 cursor-pointer inline-flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#D6A83E]" />
              {loading ? 'Verifying...' : 'Confirm & Continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
