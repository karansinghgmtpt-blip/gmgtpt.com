import React, { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, Truck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, signInWithGoogle, setSession } = useAuth();
  const [tab, setTab] = useState<'customer' | 'driver' | 'admin'>('customer');
  const [customerMode, setCustomerMode] = useState<'login' | 'register'>('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');

  const [needsAdminClaim, setNeedsAdminClaim] = useState(false);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [otpStepEmail, setOtpStepEmail] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/setup-status')
      .then((r) => r.json())
      .then((d) => {
        setNeedsAdminClaim(Boolean(d.needsAdminClaim));
        setSmtpConfigured(Boolean(d.smtpConfigured));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      if (user.role === 'admin') onNavigate('/admin');
      else if (user.role === 'driver') onNavigate('/driver');
      else onNavigate('/dashboard');
    }
  }, [user, onNavigate]);

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      const loggedUser = await signInWithGoogle();
      if (loggedUser.role === 'admin') onNavigate('/admin');
      else if (loggedUser.role === 'driver') onNavigate('/driver');
      else onNavigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Google Sign-In cancelled or failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        customerMode === 'register'
          ? '/api/auth/customer/register'
          : '/api/auth/customer/login';
      const body =
        customerMode === 'register'
          ? { name, companyName, phone, email, password }
          : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed.');
      setSession(data.token, data.user);
      if (data.user.role === 'admin') onNavigate('/admin');
      else if (data.user.role === 'driver') onNavigate('/driver');
      else onNavigate('/dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDriverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/driver/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Driver login failed.');
      setSession(data.token, data.user);
      onNavigate('/driver');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (otpStepEmail) {
        const res = await fetch('/api/auth/admin/verify-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: otpStepEmail, otp: otpCode }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'OTP verification failed.');
        setSession(data.token, data.user);
        onNavigate('/admin');
        return;
      }

      const endpoint = needsAdminClaim ? '/api/auth/admin/claim' : '/api/auth/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(needsAdminClaim ? { email, name, password } : { email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Administrator sign-in failed.');

      if (data.requiresOtp) {
        setOtpStepEmail(data.email);
      } else {
        setSession(data.token, data.user);
        onNavigate('/admin');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)] py-14 px-4">
      <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
            GMG TRANSPORT LLC
          </p>
          <h1 className="font-display font-bold text-2xl text-[#10243A]">
            Operations & Client Portal Sign In
          </h1>
          <p className="text-xs text-slate-600">
            Select your account portal below. Sessions use server-verified Bearer tokens.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-[#F2F5F8] rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setTab('customer');
              setError(null);
            }}
            className={`py-2 px-2 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'customer' ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            Customer
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('driver');
              setError(null);
            }}
            className={`py-2 px-2 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'driver' ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            Driver
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('admin');
              setError(null);
            }}
            className={`py-2 px-2 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'admin' ? 'bg-white text-[#10243A] shadow-sm' : 'text-slate-600'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Owner / Admin
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
            {error}
          </div>
        )}

        {tab === 'customer' && (
          <div className="space-y-5">
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleLogin}
              className="w-full py-2.5 px-4 border border-slate-300 rounded-md text-sm font-semibold text-[#10243A] hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Continue with Google Account
            </button>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-slate-200 w-full" />
              <span className="px-3 text-xs text-slate-400 bg-white">or</span>
              <div className="border-t border-slate-200 w-full" />
            </div>

            <div className="flex gap-4 text-xs font-semibold border-b border-slate-200 pb-2">
              <button
                type="button"
                onClick={() => setCustomerMode('login')}
                className={`cursor-pointer ${
                  customerMode === 'login' ? 'text-[#10243A]' : 'text-slate-400'
                }`}
              >
                Customer Sign In
              </button>
              <button
                type="button"
                onClick={() => setCustomerMode('register')}
                className={`cursor-pointer ${
                  customerMode === 'register' ? 'text-[#10243A]' : 'text-slate-400'
                }`}
              >
                Create Customer Account
              </button>
            </div>

            <form onSubmit={handleCustomerSubmit} className="space-y-3.5">
              {customerMode === 'register' && (
                <>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full Name *"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
                  />
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Company Name (Optional)"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
                  />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone Number (+971...)"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
                  />
                </>
              )}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email Address *"
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 8 characters) *"
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
              >
                {loading
                  ? 'Authenticating...'
                  : customerMode === 'register'
                  ? 'Register & Open Dashboard'
                  : 'Sign In to Customer Dashboard'}
              </button>
            </form>
          </div>
        )}

        {tab === 'driver' && (
          <form onSubmit={handleDriverSubmit} className="space-y-4">
            <p className="text-xs text-slate-600 bg-[#F2F5F8] p-3 rounded-md border border-slate-200">
              Driver credentials are issued by the GMG TRANSPORT LLC operations administrator.
              Drivers only access their own assigned trips and Proof of Delivery uploads.
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Driver Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="driver@gmgtransport.ae"
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
            >
              {loading ? 'Signing In...' : 'Sign In to Driver Portal'}
            </button>
          </form>
        )}

        {tab === 'admin' && (
          <div className="space-y-5">
            {!otpStepEmail && (
              <>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleLogin}
                  className="w-full py-2.5 px-4 border border-slate-300 rounded-md text-sm font-semibold text-[#10243A] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Owner Google Sign-In (Authorized Owner Email)
                </button>
                <div className="relative flex items-center justify-center">
                  <div className="border-t border-slate-200 w-full" />
                  <span className="px-3 text-xs text-slate-400 bg-white">or</span>
                  <div className="border-t border-slate-200 w-full" />
                </div>
              </>
            )}

            {otpStepEmail ? (
              <form onSubmit={handleAdminSubmit} className="space-y-4">
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-md">
                  A 6-digit Email OTP verification code was sent to{' '}
                  <strong>{otpStepEmail}</strong>. Enter it below within 10 minutes.
                </div>
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="6-digit OTP code"
                  className="w-full px-3 py-2.5 text-center font-mono text-lg tracking-widest border border-slate-300 rounded-md"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                >
                  {loading ? 'Verifying OTP...' : 'Verify & Open Admin Console'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleAdminSubmit} className="space-y-3.5">
                {needsAdminClaim && (
                  <div className="p-3 bg-[#F2F5F8] border border-slate-200 rounded-md text-xs text-[#10243A] space-y-1">
                    <p className="font-semibold flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-[#D6A83E]" />
                      First-Run Owner Setup
                    </p>
                    <p className="text-slate-600">
                      No admin password is configured yet. Set the initial owner password below
                      (locked permanently once claimed).
                    </p>
                  </div>
                )}
                {needsAdminClaim && (
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Owner Full Name *"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Owner / Admin Email *"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsAdminClaim ? 'Choose Owner Password (min 8 chars) *' : 'Admin Password / Passcode *'}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
                />
                <p className="text-[11px] text-slate-500">
                  {smtpConfigured
                    ? 'Email OTP two-factor verification is active via SMTP.'
                    : 'Tip: Configure SMTP secrets to enable Email OTP 2FA on password login.'}
                </p>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                >
                  {loading
                    ? 'Processing...'
                    : needsAdminClaim
                    ? 'Claim Owner Admin Account'
                    : 'Sign In to Admin Dashboard'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
