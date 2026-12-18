import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, ExternalLink, Settings, X } from 'lucide-react';
import {
  classifyGoogleOAuthError,
  formatGoogleDiagnosticsText,
  GoogleAuthDiagnosticError,
} from '../lib/googleWorkspaceAuth';

export function GoogleAuthErrorCard({
  error,
  onDismiss,
  onOpenSettings,
  className = '',
}: {
  error: unknown;
  onDismiss?: () => void;
  onOpenSettings?: () => void;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  if (!error) return null;

  const diagnosticErr =
    error instanceof GoogleAuthDiagnosticError
      ? error
      : classifyGoogleOAuthError({
          rawError: typeof error === 'string' ? error : (error as any)?.code || (error as any)?.message,
          rawDescription: typeof error === 'string' ? error : (error as any)?.message || String(error),
        });

  const diagText = formatGoogleDiagnosticsText(diagnosticErr.diagnostics);
  const isIframe =
    typeof window !== 'undefined' && window.top !== window.self;
  const needsSettings =
    diagnosticErr.kind === 'missing_client_id' ||
    diagnosticErr.kind === 'missing_client_secret' ||
    diagnosticErr.kind === 'invalid_client';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(diagText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback copy if clipboard API unavailable
      const ta = document.createElement('textarea');
      ta.value = diagText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
      } finally {
        ta.remove();
      }
    }
  };

  return (
    <div
      className={`p-3.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-950 text-xs space-y-2.5 ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold text-rose-900">{diagnosticErr.message}</p>
            <p className="text-[11px] text-rose-800/90 font-mono break-all">
              Origin: {diagnosticErr.diagnostics.origin} · Redirect URI:{' '}
              {diagnosticErr.diagnostics.redirectUri} · Client ID:{' '}
              {diagnosticErr.diagnostics.clientIdPrefix}
            </p>
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-rose-700 hover:text-rose-950 cursor-pointer shrink-0"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-rose-300 text-rose-900 text-[11px] font-semibold rounded hover:bg-rose-100 cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? 'Diagnostics Copied' : 'Copy diagnostics'}
        </button>

        {needsSettings && onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#10243A] text-white text-[11px] font-semibold rounded hover:bg-[#193555] cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5 text-[#D6A83E]" />
            Open Settings
          </button>
        )}

        {isIframe && diagnosticErr.kind === 'popup_blocked' && typeof window !== 'undefined' && (
          <a
            href={window.location.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-300 text-[#10243A] text-[11px] font-semibold rounded hover:bg-slate-50"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open in New Tab
          </a>
        )}
      </div>
    </div>
  );
}
