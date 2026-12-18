import React from 'react';
import { Clock, LogOut, ShieldAlert } from 'lucide-react';
import { formatIdleDurationLabel, useAuth } from '../context/AuthContext';

function roleTitle(role: string) {
  if (role === 'admin') return 'Administrator Console';
  if (role === 'driver') return 'Driver Portal';
  return 'Customer Portal';
}

export function InactivityWarningModal() {
  const { user, inactivityWarningSeconds, idleTimeoutSeconds, extendSession, logout } = useAuth();

  if (!user || inactivityWarningSeconds === null) {
    return null;
  }

  const idleLabel = formatIdleDurationLabel(idleTimeoutSeconds);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="gmg-idle-timeout-title"
      aria-describedby="gmg-idle-timeout-desc"
      className="fixed inset-0 z-[100] bg-[#07111E]/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
        <div className="bg-[#10243A] text-white px-5 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#D6A83E] text-[#10243A] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F3D48B]">
                Session Security Notice
              </p>
              <h2 id="gmg-idle-timeout-title" className="font-display font-bold text-base">
                Expiring {roleTitle(user.role)} Session
              </h2>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 font-mono text-xs font-bold text-[#F3D48B] tabular-nums">
            <Clock className="w-3.5 h-3.5" />
            {inactivityWarningSeconds}s
          </span>
        </div>

        <div className="p-5 space-y-4">
          <p id="gmg-idle-timeout-desc" className="text-sm text-slate-700 leading-relaxed">
            Your session is approaching the {idleLabel} inactivity limit. To protect your account,
            you will be automatically signed out in{' '}
            <span className="font-mono font-bold text-[#10243A]">
              {inactivityWarningSeconds} second{inactivityWarningSeconds === 1 ? '' : 's'}
            </span>
            .
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              autoFocus
              onClick={() => void extendSession()}
              className="flex-1 py-2.5 px-4 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] transition-colors cursor-pointer"
            >
              Stay signed in
            </button>
            <button
              type="button"
              onClick={() => void logout('manual')}
              className="py-2.5 px-4 border border-slate-300 text-slate-700 text-xs font-semibold rounded-md hover:bg-slate-50 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
