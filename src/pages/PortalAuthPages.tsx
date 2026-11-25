import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Truck,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { fetchJsonWithRetry, safeParseJson } from '../lib/http';
import type { UserRole } from '../types';

type SmtpFailureCategory =
  | 'none'
  | 'credentials'
  | 'network_timeout'
  | 'mail_rejection'
  | 'unconfigured'
  | 'unknown';

interface SmtpDiagnosticInfo {
  id?: string;
  timestamp?: string;
  flow?: string;
  recipient?: string;
  sent: boolean;
  category: SmtpFailureCategory;
  smtpCode?: string;
  responseCode?: number;
  durationMs?: number;
  summary: string;
}

function useCooldown(initial = 0): [number, (sec?: number) => void] {
  const [seconds, setSeconds] = useState(initial);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setInterval(() => {
      setSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [seconds]);

  const start = (sec = 60) => {
    setSeconds(Math.max(0, Math.round(sec)));
  };

  return [seconds, start];
}

function categoryMeta(category: SmtpFailureCategory, sent: boolean) {
  if (sent || category === 'none') {
    return {
      label: 'SMTP Delivered',
      boxClass: 'bg-emerald-50 border-emerald-200 text-emerald-950',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    };
  }
  if (category === 'credentials') {
    return {
      label: 'SMTP Credentials Failure',
      boxClass: 'bg-rose-50 border-rose-200 text-rose-950',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    };
  }
  if (category === 'network_timeout') {
    return {
      label: 'Network Timeout',
      boxClass: 'bg-amber-50 border-amber-200 text-amber-950',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    };
  }
  if (category === 'mail_rejection') {
    return {
      label: 'Mail Service Rejection',
      boxClass: 'bg-rose-50 border-rose-200 text-rose-950',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    };
  }
  if (category === 'unconfigured') {
    return {
      label: 'SMTP Not Configured',
      boxClass: 'bg-slate-50 border-slate-200 text-slate-900',
      badgeClass: 'bg-slate-200 text-slate-800 border-slate-300',
    };
  }
  return {
    label: 'Delivery Diagnostic',
    boxClass: 'bg-rose-50 border-rose-200 text-rose-950',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
  };
}

function SmtpDiagnosticPanel({
  diagnostic,
  title = 'SMTP Email Delivery Diagnostic',
}: {
  diagnostic: SmtpDiagnosticInfo | null;
  title?: string;
}) {
  if (!diagnostic) return null;
  const meta = categoryMeta(diagnostic.category, diagnostic.sent);

  return (
    <div className={`p-3 border rounded-md text-xs space-y-1.5 ${meta.boxClass}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold flex items-center gap-1.5">
          {diagnostic.sent ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
          )}
          {title}
        </span>
        <span
          className={`px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide border rounded ${meta.badgeClass}`}
        >
          {meta.label}
        </span>
      </div>
      <p className="leading-relaxed opacity-90">{diagnostic.summary}</p>
      {(diagnostic.smtpCode || diagnostic.responseCode !== undefined || diagnostic.durationMs !== undefined) && (
        <div className="flex flex-wrap gap-3 text-[11px] font-mono opacity-80 pt-0.5">
          {diagnostic.smtpCode && <span>Code: {diagnostic.smtpCode}</span>}
          {diagnostic.responseCode !== undefined && <span>SMTP: {diagnostic.responseCode}</span>}
          {diagnostic.durationMs !== undefined && <span>Latency: {diagnostic.durationMs}ms</span>}
        </div>
      )}
    </div>
  );
}

function dashboardForRole(role: UserRole): string {
  if (role === 'admin') return '/admin/dashboard';
  if (role === 'driver') return '/driver/dashboard';
  return '/customer/dashboard';
}

function isStrongPasswordClient(pw: string): boolean {
  return pw.length >= 8 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw);
}

function ForgotPasswordBox({
  portalRole,
  accentClass,
  onBack,
}: {
  portalRole: UserRole;
  accentClass: string;
  onBack: () => void;
}) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [diagnostic, setDiagnostic] = useState<SmtpDiagnosticInfo | null>(null);
  const [cooldown, startCooldown] = useCooldown(0);

  const requestReset = async (isResend = false) => {
    setError(null);
    if (isResend) setResending(true);
    else setLoading(true);
    try {
      const { res, data } = await fetchJsonWithRetry('/api/auth/forgot-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email, portalRole }),
      });
      if (res.status === 429 && typeof data.retryAfterSec === 'number') {
        startCooldown(data.retryAfterSec);
        throw new Error(data.error || `Please wait ${data.retryAfterSec}s before resending.`);
      }
      if (!res.ok) throw new Error(data.error || 'Unable to request password reset.');
      setSentMessage(data.message);
      setDiagnostic(data.smtpDiagnostic || null);
      startCooldown(data.cooldownSeconds ?? 60);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestReset(false);
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#10243A] cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to sign in
      </button>

      <div>
        <h2 className="font-display font-bold text-lg text-[#10243A]">Reset Your Password</h2>
        <p className="text-xs text-slate-600 mt-1">
          Enter your registered email address and we will email a secure reset link if your{' '}
          <span className="capitalize">{portalRole}</span> account is active.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
          {error}
        </div>
      )}

      {sentMessage ? (
        <div className="space-y-3">
          <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md space-y-2">
            <div className="flex items-center gap-2 font-semibold">
              <Mail className="w-4 h-4 shrink-0" />
              <span>Password Reset Processed</span>
            </div>
            <p>{sentMessage}</p>
          </div>

          <SmtpDiagnosticPanel diagnostic={diagnostic} title="Reset Email SMTP Status" />

          <button
            type="button"
            disabled={resending || cooldown > 0}
            onClick={() => void requestReset(true)}
            className="w-full py-2.5 px-4 border border-slate-300 rounded-md text-xs font-semibold text-[#10243A] hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
            {resending
              ? 'Resending Reset Link...'
              : cooldown > 0
              ? `Resend Reset Link in ${cooldown}s`
              : 'Resend Reset Link'}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-[#10243A] mb-1">
              Registered Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.ae"
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#10243A]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className={`w-full py-2.5 text-sm font-semibold rounded-md cursor-pointer transition-colors ${accentClass}`}
          >
            {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
          </button>
        </form>
      )}
    </div>
  );
}

/* ---------------- CUSTOMER PORTAL AUTH ---------------- */
export function CustomerAuthPage({
  mode,
  onNavigate,
}: {
  mode: 'login' | 'signup';
  onNavigate: (path: string) => void;
}) {
  const { user, signInWithGoogle, setSession } = useAuth();
  const [forgotMode, setForgotMode] = useState(false);

  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signupConfirmation, setSignupConfirmation] = useState<{
    token: string;
    user: any;
    confirmationToken: string | null;
    diagnostic: SmtpDiagnosticInfo | null;
  } | null>(null);
  const [signupCooldown, startSignupCooldown] = useCooldown(0);
  const [resendingWelcome, setResendingWelcome] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setResendNotice(null);
    setForgotMode(false);
    setSignupConfirmation(null);
  }, [mode]);

  useEffect(() => {
    if (user && !signupConfirmation) {
      onNavigate(dashboardForRole(user.role));
    }
  }, [user, signupConfirmation, onNavigate]);

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      const logged = await signInWithGoogle();
      onNavigate(dashboardForRole(logged.role));
    } catch (err: any) {
      setError(err.message || 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'signup') {
      if (!isStrongPasswordClient(password)) {
        setError(
          'Password must be at least 8 characters and include uppercase, lowercase, and a number.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setError('Password and confirm password do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint =
        mode === 'signup' ? '/api/auth/customer/signup' : '/api/auth/customer/login';
      const payload =
        mode === 'signup'
          ? { fullName, companyName, phone, email, password, confirmPassword }
          : { email, password };

      const { res, data } = await fetchJsonWithRetry(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(data.error || 'Authentication failed.');

      if (mode === 'signup') {
        setSignupConfirmation({
          token: data.token,
          user: data.user,
          confirmationToken: data.confirmationToken || null,
          diagnostic: data.smtpDiagnostic || null,
        });
        startSignupCooldown(data.cooldownSeconds ?? 60);
        return;
      }

      setSession(data.token, data.user);
      onNavigate('/customer/dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResendWelcome = async () => {
    if (!signupConfirmation?.confirmationToken) return;
    setError(null);
    setResendNotice(null);
    setResendingWelcome(true);
    try {
      const { res, data } = await fetchJsonWithRetry('/api/auth/resend-confirmation', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ confirmationToken: signupConfirmation.confirmationToken }),
      });
      if (data.smtpDiagnostic) {
        setSignupConfirmation((prev) =>
          prev ? { ...prev, diagnostic: data.smtpDiagnostic } : prev
        );
      }
      if (res.status === 429 && typeof data.retryAfterSec === 'number') {
        startSignupCooldown(data.retryAfterSec);
        throw new Error(data.error || `Please wait ${data.retryAfterSec}s before resending.`);
      }
      startSignupCooldown(data.cooldownSeconds ?? 60);
      if (!res.ok) {
        throw new Error(data.error || 'Welcome email could not be delivered.');
      }
      setResendNotice(data.message || 'Welcome confirmation email re-sent.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setResendingWelcome(false);
    }
  };

  return (
    <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)] py-12 px-4">
      <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-lg overflow-hidden shadow-sm">
        <div className="bg-white border-b border-slate-200 px-6 py-5 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
              GMG Client Portal
            </p>
            <h1 className="font-display font-bold text-xl text-[#10243A] mt-0.5">
              {forgotMode
                ? 'Account Recovery'
                : signupConfirmation
                ? 'Customer Account Ready'
                : mode === 'signup'
                ? 'Customer Registration'
                : 'Customer Sign In'}
            </h1>
          </div>
          <div className="w-10 h-10 rounded-md bg-[#F2F5F8] border border-slate-200 flex items-center justify-center text-[#10243A]">
            <User className="w-5 h-5" />
          </div>
        </div>

        <div className="p-6 space-y-5">
          {forgotMode ? (
            <ForgotPasswordBox
              portalRole="customer"
              accentClass="bg-[#10243A] text-white hover:bg-[#193555]"
              onBack={() => setForgotMode(false)}
            />
          ) : signupConfirmation ? (
            <div className="space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
                  {error}
                </div>
              )}
              {resendNotice && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md">
                  {resendNotice}
                </div>
              )}
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-950 space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  Account Created for {signupConfirmation.user.email}
                </p>
                <p className="text-emerald-900">
                  Your customer account is active. Review welcome email delivery diagnostics below or
                  continue directly to your portal dashboard.
                </p>
              </div>

              <SmtpDiagnosticPanel
                diagnostic={signupConfirmation.diagnostic}
                title="Welcome Email SMTP Diagnostic"
              />

              {signupConfirmation.confirmationToken && (
                <button
                  type="button"
                  disabled={resendingWelcome || signupCooldown > 0}
                  onClick={() => void handleResendWelcome()}
                  className="w-full py-2.5 px-4 border border-slate-300 rounded-md text-xs font-semibold text-[#10243A] hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${resendingWelcome ? 'animate-spin' : ''}`} />
                  {resendingWelcome
                    ? 'Resending Welcome Email...'
                    : signupCooldown > 0
                    ? `Resend Welcome Email in ${signupCooldown}s`
                    : 'Resend Welcome Email'}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSession(signupConfirmation.token, signupConfirmation.user);
                  onNavigate('/customer/dashboard');
                }}
                className="w-full py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
              >
                Continue to Customer Dashboard
              </button>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogle}
                className="w-full py-2.5 px-4 border border-slate-300 rounded-md text-xs font-semibold text-[#10243A] hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Continue with Google Account
              </button>

              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200 w-full" />
                <span className="px-3 text-[11px] text-slate-400 bg-white">or with email</span>
                <div className="border-t border-slate-200 w-full" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'signup' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[#10243A] mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ahmed Al Mansoori"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#10243A] mb-1">
                          Phone Number *
                        </label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+971 50 123 4567"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#10243A] mb-1">
                          Company (Optional)
                        </label>
                        <input
                          type="text"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          placeholder="Emirates Trading LLC"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="client@company.ae"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-[#10243A]">Password *</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setForgotMode(true);
                        }}
                        className="text-[11px] font-semibold text-[#10243A] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 chars, A-Z, a-z, 0-9"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>

                {mode === 'signup' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1">
                      Confirm Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                >
                  {loading
                    ? 'Processing...'
                    : mode === 'signup'
                    ? 'Create Customer Account'
                    : 'Sign In to Customer Portal'}
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                {mode === 'signup' ? (
                  <>
                    <span>Already have an account?</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/customer/login')}
                      className="font-semibold text-[#10243A] hover:underline cursor-pointer"
                    >
                      Customer Sign In
                    </button>
                  </>
                ) : (
                  <>
                    <span>New to GMG Transport?</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/customer/signup')}
                      className="font-semibold text-[#10243A] hover:underline cursor-pointer"
                    >
                      Create Customer Account
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- DRIVER PORTAL AUTH ---------------- */
export function DriverAuthPage({
  mode,
  onNavigate,
}: {
  mode: 'login' | 'signup';
  onNavigate: (path: string) => void;
}) {
  const { user, setSession } = useAuth();
  const [forgotMode, setForgotMode] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [vehicleType, setVehicleType] = useState('40ft Container Truck');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [pendingNotice, setPendingNotice] = useState<string | null>(null);
  const [confirmationToken, setConfirmationToken] = useState<string | null>(null);
  const [driverDiagnostic, setDriverDiagnostic] = useState<SmtpDiagnosticInfo | null>(null);
  const [driverCooldown, startDriverCooldown] = useCooldown(0);
  const [resendingDriver, setResendingDriver] = useState(false);
  const [driverResendMessage, setDriverResendMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setDriverResendMessage(null);
    setForgotMode(false);
    setPendingNotice(null);
    setConfirmationToken(null);
    setDriverDiagnostic(null);
  }, [mode]);

  useEffect(() => {
    if (user) {
      onNavigate(dashboardForRole(user.role));
    }
  }, [user, onNavigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'signup') {
      if (!isStrongPasswordClient(password)) {
        setError(
          'Password must be at least 8 characters and include uppercase, lowercase, and a number.'
        );
        return;
      }
      if (password !== confirmPassword) {
        setError('Password and confirm password do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/driver/signup' : '/api/auth/driver/login';
      const payload =
        mode === 'signup'
          ? {
              fullName,
              email,
              phone,
              licenseNumber,
              vehicleType,
              vehicleNumber,
              password,
              confirmPassword,
            }
          : { email, password };

      const { res, data } = await fetchJsonWithRetry(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(data.error || 'Driver authentication failed.');

      if (data.pendingApproval) {
        setPendingNotice(data.message);
        setConfirmationToken(data.confirmationToken || null);
        setDriverDiagnostic(data.smtpDiagnostic || null);
        startDriverCooldown(data.cooldownSeconds ?? 60);
        return;
      }

      setSession(data.token, data.user);
      onNavigate('/driver/dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleResendDriverEmail = async () => {
    if (!confirmationToken) return;
    setError(null);
    setDriverResendMessage(null);
    setResendingDriver(true);
    try {
      const { res, data } = await fetchJsonWithRetry('/api/auth/resend-confirmation', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ confirmationToken }),
      });
      if (data.smtpDiagnostic) {
        setDriverDiagnostic(data.smtpDiagnostic);
      }
      if (res.status === 429 && typeof data.retryAfterSec === 'number') {
        startDriverCooldown(data.retryAfterSec);
        throw new Error(data.error || `Please wait ${data.retryAfterSec}s before resending.`);
      }
      startDriverCooldown(data.cooldownSeconds ?? 60);
      if (!res.ok) {
        throw new Error(data.error || 'Unable to resend application email.');
      }
      setDriverResendMessage(data.message || 'Driver application confirmation email re-sent.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setResendingDriver(false);
    }
  };

  return (
    <div className="bg-[#0B1726] min-h-[calc(100vh-140px)] py-12 px-4">
      <div className="max-w-lg mx-auto bg-white border border-slate-700/40 rounded-lg overflow-hidden shadow-xl">
        <div className="bg-[#10243A] text-white px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
              GMG Fleet Dispatch · UAE Drivers
            </p>
            <h1 className="font-display font-bold text-xl mt-0.5">
              {forgotMode
                ? 'Driver Password Recovery'
                : mode === 'signup'
                ? 'Driver Onboarding Application'
                : 'Driver Portal Sign In'}
            </h1>
          </div>
          <div className="w-10 h-10 rounded-md bg-[#D6A83E] text-[#10243A] flex items-center justify-center">
            <Truck className="w-5 h-5" />
          </div>
        </div>

        <div className="p-6 space-y-5">
          {forgotMode ? (
            <ForgotPasswordBox
              portalRole="driver"
              accentClass="bg-[#D6A83E] text-[#10243A] hover:bg-[#e3b74d]"
              onBack={() => setForgotMode(false)}
            />
          ) : pendingNotice ? (
            <div className="space-y-4 py-2">
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
                  {error}
                </div>
              )}
              {driverResendMessage && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md">
                  {driverResendMessage}
                </div>
              )}
              <div className="text-center space-y-3">
                <div className="w-12 h-12 rounded-md bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
                  <Clock className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display font-bold text-lg text-[#10243A]">
                    Pending Administrator Approval
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{pendingNotice}</p>
                </div>
              </div>

              <SmtpDiagnosticPanel
                diagnostic={driverDiagnostic}
                title="Application Email SMTP Diagnostic"
              />

              <div className="flex flex-col sm:flex-row gap-2.5">
                {confirmationToken && (
                  <button
                    type="button"
                    disabled={resendingDriver || driverCooldown > 0}
                    onClick={() => void handleResendDriverEmail()}
                    className="flex-1 py-2.5 px-4 border border-slate-300 rounded-md text-xs font-semibold text-[#10243A] hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${resendingDriver ? 'animate-spin' : ''}`}
                    />
                    {resendingDriver
                      ? 'Resending...'
                      : driverCooldown > 0
                      ? `Resend in ${driverCooldown}s`
                      : 'Resend Application Email'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPendingNotice(null);
                    setConfirmationToken(null);
                    onNavigate('/driver/login');
                  }}
                  className="flex-1 px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                >
                  Go to Driver Sign In
                </button>
              </div>
            </div>
          ) : (
            <>
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
                  {error}
                </div>
              )}

              {mode === 'signup' && (
                <p className="text-xs text-slate-600 bg-[#F2F5F8] border border-slate-200 rounded-md p-3">
                  New driver registrations start as <strong>Pending</strong>. Dispatch administration
                  verifies your UAE driving license and vehicle details before enabling login.
                </p>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'signup' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#10243A] mb-1">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Tariq Al Hashimi"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#10243A] mb-1">
                          Phone Number *
                        </label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+971 52 987 6543"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#10243A] mb-1">
                          Driving License No *
                        </label>
                        <input
                          type="text"
                          required
                          value={licenseNumber}
                          onChange={(e) => setLicenseNumber(e.target.value)}
                          placeholder="UAE-DL-99421"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md uppercase"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#10243A] mb-1">
                          Vehicle Type *
                        </label>
                        <select
                          value={vehicleType}
                          onChange={(e) => setVehicleType(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                        >
                          <option value="40ft Container Truck">40ft Container Truck</option>
                          <option value="20ft Container Truck">20ft Container Truck</option>
                          <option value="Flatbed Trailer">Flatbed Trailer</option>
                          <option value="Heavy Prime Mover">Heavy Prime Mover</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#10243A] mb-1">
                          Vehicle Plate No *
                        </label>
                        <input
                          type="text"
                          required
                          value={vehicleNumber}
                          onChange={(e) => setVehicleNumber(e.target.value)}
                          placeholder="DXB-44210"
                          className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md uppercase"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1">
                    Driver Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="driver@gmgtransport.ae"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>

                <div className={mode === 'signup' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-[#10243A]">
                        Password *
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setForgotMode(true);
                          }}
                          className="text-[11px] font-semibold text-[#10243A] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 chars, A-Z, a-z, 0-9"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>

                  {mode === 'signup' && (
                    <div>
                      <label className="block text-xs font-semibold text-[#10243A] mb-1">
                        Confirm Password *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 bg-[#D6A83E] text-[#10243A] text-sm font-bold rounded-md hover:bg-[#e3b74d] cursor-pointer"
                >
                  {loading
                    ? 'Submitting...'
                    : mode === 'signup'
                    ? 'Submit Driver Registration'
                    : 'Sign In to Driver Portal'}
                </button>
              </form>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                {mode === 'signup' ? (
                  <>
                    <span>Already approved?</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/driver/login')}
                      className="font-semibold text-[#10243A] hover:underline cursor-pointer"
                    >
                      Driver Sign In
                    </button>
                  </>
                ) : (
                  <>
                    <span>Joining GMG fleet?</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('/driver/signup')}
                      className="font-semibold text-[#10243A] hover:underline cursor-pointer"
                    >
                      Apply as Driver
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- ADMIN PORTAL LOGIN (NO PUBLIC SIGNUP) ---------------- */
export function AdminLoginPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, signInWithGoogle, setSession } = useAuth();
  const [forgotMode, setForgotMode] = useState(false);

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [needsAdminClaim, setNeedsAdminClaim] = useState(false);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [smtpIssue, setSmtpIssue] = useState<string | null>(null);
  const [smtpCategory, setSmtpCategory] = useState<SmtpFailureCategory>('unconfigured');
  const [otpStepEmail, setOtpStepEmail] = useState<string | null>(null);
  const [otpChallengeToken, setOtpChallengeToken] = useState<string | null>(null);
  const [otpDiagnostic, setOtpDiagnostic] = useState<SmtpDiagnosticInfo | null>(null);
  const [otpCooldown, startOtpCooldown] = useCooldown(0);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [resendOtpNotice, setResendOtpNotice] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/setup-status')
      .then((r) => safeParseJson(r))
      .then((d) => {
        setNeedsAdminClaim(Boolean(d.needsAdminClaim));
        setSmtpConfigured(Boolean(d.smtpConfigured));
        setSmtpIssue(d.smtpIssue || null);
        setSmtpCategory(d.smtpCategory || (d.smtpConfigured ? 'none' : 'unconfigured'));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      onNavigate(dashboardForRole(user.role));
    }
  }, [user, onNavigate]);

  const handleGoogleAdmin = async () => {
    setError(null);
    setLoading(true);
    try {
      const logged = await signInWithGoogle();
      onNavigate(dashboardForRole(logged.role));
    } catch (err: any) {
      setError(err.message || 'Owner Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpChallengeToken) return;
    setError(null);
    setResendOtpNotice(null);
    setResendingOtp(true);
    try {
      const { res, data } = await fetchJsonWithRetry('/api/auth/admin/resend-otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ otpChallengeToken }),
      });
      if (data.smtpDiagnostic) {
        setOtpDiagnostic(data.smtpDiagnostic);
      }
      if (res.status === 429 && typeof data.retryAfterSec === 'number') {
        startOtpCooldown(data.retryAfterSec);
        throw new Error(data.error || `Please wait ${data.retryAfterSec}s before resending OTP.`);
      }
      if (!res.ok) {
        throw new Error(data.error || 'Unable to resend verification code.');
      }
      startOtpCooldown(data.cooldownSeconds ?? 60);
      setResendOtpNotice(data.message || 'A new 6-digit verification code was sent.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setResendingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResendOtpNotice(null);
    setLoading(true);
    try {
      if (otpStepEmail) {
        const { res, data } = await fetchJsonWithRetry('/api/auth/admin/verify-otp', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ email: otpStepEmail, otp: otpCode }),
        });
        if (!res.ok) throw new Error(data.error || 'OTP verification failed.');
        setSession(data.token, data.user);
        onNavigate('/admin/dashboard');
        return;
      }

      const endpoint = needsAdminClaim ? '/api/auth/admin/claim' : '/api/auth/admin/login';
      const { res, data } = await fetchJsonWithRetry(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(needsAdminClaim ? { email, name, password } : { email, password }),
      });
      if (data.smtpDiagnostic) {
        setOtpDiagnostic(data.smtpDiagnostic);
      }
      if (!res.ok) throw new Error(data.error || 'Administrator sign-in failed.');

      if (data.requiresOtp) {
        setOtpStepEmail(data.email);
        setOtpChallengeToken(data.otpChallengeToken || null);
        startOtpCooldown(data.cooldownSeconds ?? 60);
      } else {
        setSession(data.token, data.user);
        onNavigate('/admin/dashboard');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const preflightDiagnostic: SmtpDiagnosticInfo | null =
    otpDiagnostic ||
    (!smtpConfigured && smtpIssue
      ? {
          sent: false,
          category: smtpCategory,
          summary: smtpIssue,
        }
      : null);

  return (
    <div className="bg-[#09131F] min-h-[calc(100vh-140px)] py-14 px-4">
      <div className="max-w-md mx-auto bg-white border border-slate-800 rounded-lg overflow-hidden shadow-2xl">
        <div className="bg-[#10243A] text-white px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
              Restricted Access · Executive Console
            </p>
            <h1 className="font-display font-bold text-xl mt-0.5">
              {forgotMode ? 'Admin Password Recovery' : 'Administrator Sign In'}
            </h1>
          </div>
          <div className="w-10 h-10 rounded-md bg-white/10 text-[#D6A83E] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="p-6 space-y-5">
          {forgotMode ? (
            <ForgotPasswordBox
              portalRole="admin"
              accentClass="bg-[#10243A] text-white hover:bg-[#193555]"
              onBack={() => setForgotMode(false)}
            />
          ) : (
            <>
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
                  {error}
                </div>
              )}

              {resendOtpNotice && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-md">
                  {resendOtpNotice}
                </div>
              )}

              <p className="text-[11px] text-slate-600 bg-[#F2F5F8] border border-slate-200 rounded-md p-3 flex items-start gap-2">
                <Lock className="w-3.5 h-3.5 text-[#10243A] shrink-0 mt-0.5" />
                <span>
                  Public signup is disabled for Administrator accounts. Only seeded or authorized
                  operations administrators can sign in here.
                </span>
              </p>

              {!otpStepEmail && !needsAdminClaim && (
                <>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleAdmin}
                    className="w-full py-2.5 px-4 border border-slate-300 rounded-md text-xs font-semibold text-[#10243A] hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Owner Google Sign-In
                  </button>
                  <div className="relative flex items-center justify-center">
                    <div className="border-t border-slate-200 w-full" />
                    <span className="px-3 text-[11px] text-slate-400 bg-white">
                      or credentials
                    </span>
                    <div className="border-t border-slate-200 w-full" />
                  </div>
                </>
              )}

              {otpStepEmail ? (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="p-3 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-md">
                    A 6-digit Email OTP code was sent to <strong>{otpStepEmail}</strong>.
                  </div>
                  <SmtpDiagnosticPanel diagnostic={otpDiagnostic} title="OTP Email SMTP Diagnostic" />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="6-digit OTP"
                    className="w-full px-3 py-2.5 text-center font-mono text-lg tracking-widest border border-slate-300 rounded-md"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                  >
                    {loading ? 'Verifying...' : 'Verify & Open Admin Dashboard'}
                  </button>
                  {otpChallengeToken && (
                    <button
                      type="button"
                      disabled={resendingOtp || otpCooldown > 0}
                      onClick={() => void handleResendOtp()}
                      className="w-full py-2.5 px-4 border border-slate-300 rounded-md text-xs font-semibold text-[#10243A] hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${resendingOtp ? 'animate-spin' : ''}`} />
                      {resendingOtp
                        ? 'Resending Verification Code...'
                        : otpCooldown > 0
                        ? `Resend Verification Code in ${otpCooldown}s`
                        : 'Resend Verification Code'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStepEmail(null);
                      setOtpChallengeToken(null);
                      setOtpCode('');
                      setError(null);
                      setResendOtpNotice(null);
                    }}
                    className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-[#10243A] cursor-pointer"
                  >
                    Back to Sign-In Options
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-3.5">
                  {needsAdminClaim && (
                    <div className="p-3 bg-[#F2F5F8] border border-slate-200 rounded-md text-xs text-[#10243A] space-y-1">
                      <p className="font-semibold flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-[#D6A83E]" />
                        Initial Admin Account Claim
                      </p>
                      <p className="text-slate-600">
                        Set the primary administrator password (locked once claimed).
                      </p>
                    </div>
                  )}

                  {needsAdminClaim && (
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Administrator Full Name *"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1">
                      Administrator Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@gmgtransport.ae"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-[#10243A]">
                        Password *
                      </label>
                      {!needsAdminClaim && (
                        <button
                          type="button"
                          onClick={() => {
                            setError(null);
                            setForgotMode(true);
                          }}
                          className="text-[11px] font-semibold text-[#10243A] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter administrator password"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>

                  {preflightDiagnostic ? (
                    <SmtpDiagnosticPanel
                      diagnostic={preflightDiagnostic}
                      title="Email OTP Transport Diagnostic"
                    />
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      {smtpConfigured
                        ? 'SMTP Email OTP 2FA is active when enabled on the admin account.'
                        : 'Configure SMTP environment secrets to enable Email OTP 2FA & password reset emails.'}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                  >
                    {loading
                      ? 'Authenticating...'
                      : needsAdminClaim
                      ? 'Claim Administrator Account'
                      : 'Sign In to Admin Dashboard'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- PASSWORD RESET COMPLETION ---------------- */
export function ResetPasswordPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const params = new URLSearchParams(window.location.search);
  const initialToken = params.get('token') || '';
  const initialPortal = params.get('portal') || 'customer';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [donePortal, setDonePortal] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isStrongPasswordClient(password)) {
      setError(
        'Password must be at least 8 characters and include uppercase, lowercase, and a number.'
      );
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const { res, data } = await fetchJsonWithRetry('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ token: initialToken, password, confirmPassword }),
      });
      if (!res.ok) throw new Error(data.error || 'Unable to reset password.');
      setDonePortal(data.portal || initialPortal);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loginPath =
    (donePortal || initialPortal) === 'admin'
      ? '/admin/login'
      : (donePortal || initialPortal) === 'driver'
      ? '/driver/login'
      : '/customer/login';

  return (
    <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)] py-14 px-4">
      <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
            GMG TRANSPORT LLC
          </p>
          <h1 className="font-display font-bold text-xl text-[#10243A] mt-0.5">
            Set a New Password
          </h1>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
            {error}
          </div>
        )}

        {donePortal ? (
          <div className="space-y-4 text-center py-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto" />
            <p className="text-sm text-slate-700">
              Your password has been updated successfully.
            </p>
            <button
              type="button"
              onClick={() => onNavigate(loginPath)}
              className="px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
            >
              Return to Sign In
            </button>
          </div>
        ) : !initialToken ? (
          <div className="space-y-3 text-xs text-slate-600">
            <p>Missing or invalid password reset token.</p>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="px-4 py-2 bg-[#10243A] text-white font-semibold rounded-md cursor-pointer"
            >
              Go to Login Portals
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                New Password *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 8 chars, uppercase, lowercase, number"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Confirm New Password *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
            >
              {loading ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
