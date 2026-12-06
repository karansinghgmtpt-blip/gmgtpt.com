import React from 'react';
import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ForbiddenPage({
  requiredRole,
  onNavigate,
}: {
  requiredRole: 'customer' | 'driver' | 'admin';
  onNavigate: (path: string) => void;
}) {
  const { user, logout } = useAuth();

  const homeDashboard =
    user?.isOwner
      ? '/admin/dashboard'
      : user?.role === 'driver'
      ? '/driver/dashboard'
      : '/customer/dashboard';

  return (
    <div className="min-h-[calc(100vh-140px)] bg-[#F2F5F8] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-8 text-center space-y-5 shadow-sm">
        <div className="w-12 h-12 rounded-md bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-rose-700">
            HTTP 403 · Access Forbidden
          </p>
          <h1 className="font-display font-bold text-2xl text-[#10243A]">
            {requiredRole === 'admin' ? 'Owner-Only Access' : 'Wrong Portal Permissions'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {requiredRole === 'admin' ? (
              <>Only the designated account owner can open the Admin Portal.</>
            ) : (
              <>
                This area requires a{' '}
                <span className="font-semibold text-[#10243A] capitalize">{requiredRole}</span> account.
              </>
            )}
            {user ? (
              <>
                {' '}
                You are currently signed in as{' '}
                <span className="font-semibold text-[#10243A]">{user.email}</span> (
                <span className="capitalize">{user.role}</span>).
              </>
            ) : null}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          {user && (
            <button
              type="button"
              onClick={() => onNavigate(homeDashboard)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Go to My Dashboard
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              await logout();
              onNavigate(requiredRole === 'admin' ? '/admin/login' : `/${requiredRole}/login`);
            }}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-slate-300 text-xs font-semibold text-[#10243A] rounded-md hover:bg-slate-50 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {requiredRole === 'admin' ? 'Sign Out' : 'Switch Account'}
          </button>
        </div>
      </div>
    </div>
  );
}
