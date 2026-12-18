import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { formatIdleDurationLabel, useAuth } from '../context/AuthContext';
import { fetchJsonWithRetry, refreshProxySessionIfNeeded } from '../lib/http';
import { launchConfettiBurst } from '../lib/confettiBurst';
import { GlassOTP } from '../components/GlassOTP';
import { GoogleAuthErrorCard } from '../components/GoogleAuthErrorCard';
import { LiveProfilePreviewCard } from '../components/LiveProfilePreviewCard';
import { ProfilePhotoUploadStep, type UploadedPhotoResult } from '../components/ProfilePhotoUploadStep';
import { TurnstileWidget, resetTurnstileWidgets } from '../components/TurnstileWidget';
import { ForbiddenPage } from './ForbiddenPage';
import type { UserRole } from '../types';

const SIGNUP_FLOATING_CARDS = [
  {
    src: '/assets/aistudio/driver_DSC_4230.jpg',
    rot: '-6deg',
    y: '-11px',
    dur: '7.2s',
    delay: '0s',
    posClass: 'top-8 left-6 xl:left-12',
  },
  {
    src: '/assets/aistudio/driver_IMG_0787.jpg',
    rot: '5deg',
    y: '-13px',
    dur: '6.4s',
    delay: '-2.2s',
    posClass: 'bottom-10 left-8 xl:left-16',
  },
  {
    src: '/assets/aistudio/WhatsApp_Image_2026-12-13_at_10.46.21_AM_fc154b8a.jpeg',
    rot: '6deg',
    y: '-10px',
    dur: '7.8s',
    delay: '-3.5s',
    posClass: 'top-10 right-6 xl:right-12',
  },
  {
    src: '/assets/aistudio/driver_portrait_6.jpg',
    rot: '-4deg',
    y: '-14px',
    dur: '6.8s',
    delay: '-1.4s',
    posClass: 'bottom-12 right-8 xl:right-16',
  },
];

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

function dashboardForUser(u: { role: UserRole; isOwner?: boolean }): string {
  if (u.isOwner) return '/admin/dashboard';
  if (u.role === 'driver') return '/driver/dashboard';
  return '/customer/dashboard';
}

function isStrongPasswordClient(pw: string): boolean {
  return pw.length >= 8 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw);
}

function ForgotPasswordBox({
  portalRole,
  accentClass,
  initialEmail = '',
  onGoogleSignIn,
  onBack,
}: {
  portalRole: UserRole;
  accentClass: string;
  initialEmail?: string;
  onGoogleSignIn?: () => Promise<void>;
  onBack: () => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [emailUnavailable, setEmailUnavailable] = useState(false);
  const [cooldown, startCooldown] = useCooldown(0);
  const [cfTurnstileToken, setCfTurnstileToken] = useState('');
  const [turnstileStatus, setTurnstileStatus] = useState({ required: false, errored: false });

  const requestReset = async (isResend = false) => {
    setError(null);
    if (turnstileStatus.required && !cfTurnstileToken) {
      setError(
        turnstileStatus.errored
          ? 'Human verification could not load or failed. Click Retry above before requesting a reset link.'
          : 'Please complete the human verification check above before requesting a reset link.'
      );
      return;
    }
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
        body: JSON.stringify({ email: email.trim(), portalRole, cfTurnstileToken }),
      });
      if (res.status === 429 && typeof data.retryAfterSec === 'number') {
        startCooldown(data.retryAfterSec);
        throw new Error(data.error || `Please wait ${data.retryAfterSec}s before resending.`);
      }
      if (!res.ok) throw new Error(data.error || 'Unable to request password reset.');
      setSentMessage(data.message);
      setEmailUnavailable(data.emailServiceAvailable === false);
      startCooldown(data.cooldownSeconds ?? 60);
    } catch (err: any) {
      setError(err.message);
      setCfTurnstileToken('');
      resetTurnstileWidgets();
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
          Enter your registered email address and we will email a secure 15-minute reset link if
          your <span className="capitalize">{portalRole}</span> account is active.
        </p>
      </div>

      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
          {error}
        </div>
      )}

      {sentMessage ? (
        <div className="space-y-3">
          {emailUnavailable ? (
            <>
              <div className="p-4 bg-amber-50 border border-amber-200 text-amber-950 text-xs rounded-md space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>Email service temporarily unavailable.</span>
                </div>
                <p className="leading-relaxed">
                  {portalRole === 'admin'
                    ? 'We could not deliver the reset email right now. Click "Sign In Now with Owner Google Sign-In" below to access your executive dashboard immediately and set your password under Settings.'
                    : 'We could not deliver the reset email right now. Please try again shortly or contact GMG Dispatch support.'}
                </p>
              </div>

              {portalRole === 'admin' && onGoogleSignIn && (
                <button
                  type="button"
                  onClick={() => void onGoogleSignIn()}
                  className="w-full py-2.5 px-4 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] transition-colors cursor-pointer"
                >
                  Sign In Now with Owner Google Sign-In
                </button>
              )}
            </>
          ) : (
            <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <Mail className="w-4 h-4 shrink-0" />
                <span>Reset email sent successfully.</span>
              </div>
              <p className="leading-relaxed">{sentMessage}</p>
            </div>
          )}

          {!emailUnavailable && (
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
          )}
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
          <TurnstileWidget
            adminFallbackHint={portalRole === 'admin'}
            onToken={setCfTurnstileToken}
            onStatusChange={setTurnstileStatus}
          />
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
  const {
    user,
    signInWithGoogle,
    setSession,
    idleTimeoutSeconds,
    logoutReason,
    timedOutRole,
    clearLogoutNotice,
  } = useAuth();
  const [forgotMode, setForgotMode] = useState(false);
  const showIdleNotice =
    (logoutReason === 'inactivity' && (!timedOutRole || timedOutRole === 'customer')) ||
    new URLSearchParams(window.location.search).get('reason') === 'idle';
  const idleDurationLabel = formatIdleDurationLabel(idleTimeoutSeconds);

  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleAuthError, setGoogleAuthError] = useState<unknown>(null);
  const [signupConfirmation, setSignupConfirmation] = useState<{
    token: string;
    user: any;
    confirmationToken: string | null;
    diagnostic: SmtpDiagnosticInfo | null;
  } | null>(null);
  const [signupCooldown, startSignupCooldown] = useCooldown(0);
  const [resendingWelcome, setResendingWelcome] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [cfTurnstileToken, setCfTurnstileToken] = useState('');
  const [uploadedAvatarUrl, setUploadedAvatarUrl] = useState<string | null>(null);
  const [avatarPreviewUrl, setAvatarPreviewUrl] = useState<string | null>(null);
  const [avatarProgress, setAvatarProgress] = useState(0);
  const [avatarPhase, setAvatarPhase] = useState<'idle' | 'uploading' | 'complete' | 'error'>('idle');
  const [shimmerKey, setShimmerKey] = useState(0);
  const [unlockPulseKey, setUnlockPulseKey] = useState(0);
  const welcomeHeadingRef = useRef<HTMLDivElement | null>(null);

  const handlePhotoProgress = useCallback(
    (
      nextProgress: number,
      nextPhase: 'idle' | 'uploading' | 'complete' | 'error',
      previewUrl: string | null
    ) => {
      setAvatarProgress(nextProgress);
      setAvatarPhase(nextPhase);
      if (previewUrl !== null || nextPhase === 'idle') {
        setAvatarPreviewUrl(previewUrl);
      }
    },
    []
  );

  const handlePhotoUploadComplete = useCallback((result: UploadedPhotoResult) => {
    setUploadedAvatarUrl(result.serverUrl);
    setAvatarPreviewUrl(result.previewObjectUrl);
    setAvatarProgress(1);
    setAvatarPhase('complete');
    setShimmerKey((prev) => prev + 1);
    setUnlockPulseKey((prev) => prev + 1);
  }, []);

  const handlePhotoReset = useCallback(() => {
    setUploadedAvatarUrl(null);
    setAvatarPreviewUrl(null);
    setAvatarProgress(0);
    setAvatarPhase('idle');
  }, []);

  useEffect(() => {
    setError(null);
    setGoogleAuthError(null);
    setResendNotice(null);
    setForgotMode(false);
    setSignupConfirmation(null);
    setUploadedAvatarUrl(null);
    setAvatarPreviewUrl(null);
    setAvatarProgress(0);
    setAvatarPhase('idle');
  }, [mode]);

  useEffect(() => {
    if (!signupConfirmation) return;
    const stopConfetti = launchConfettiBurst({
      originElement: welcomeHeadingRef.current,
      particleCount: 72,
      durationMs: 1750,
    });
    return () => {
      stopConfetti();
    };
  }, [signupConfirmation]);

  useEffect(() => {
    if (user && !signupConfirmation) {
      onNavigate(dashboardForUser(user));
    }
  }, [user, signupConfirmation, onNavigate]);

  const handleGoogle = async () => {
    setError(null);
    setGoogleAuthError(null);
    setLoading(true);
    try {
      const logged = await signInWithGoogle();
      onNavigate(dashboardForUser(logged));
    } catch (err: any) {
      setGoogleAuthError(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGoogleAuthError(null);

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
          ? {
              fullName,
              companyName,
              phone,
              email,
              password,
              confirmPassword,
              avatarUrl: uploadedAvatarUrl || undefined,
              cfTurnstileToken,
            }
          : { email, password, cfTurnstileToken };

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
      setCfTurnstileToken('');
      resetTurnstileWidgets();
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

  const isSignupWorkspace = mode === 'signup' && !forgotMode;
  const welcomeFirstName = (
    signupConfirmation?.user?.name ||
    fullName ||
    'Customer'
  )
    .trim()
    .split(/\s+/)[0];

  return (
    <div
      className={[
        'relative overflow-hidden min-h-[calc(100vh-140px)] py-12 px-4',
        isSignupWorkspace
          ? 'bg-gradient-to-br from-[#F2F5F8] via-[#EBF1F8] to-[#E2EAF3]'
          : 'bg-[#F2F5F8]',
      ].join(' ')}
    >
      {/* Floating Decorative Photo Cards behind Signup Workspace */}
      {isSignupWorkspace && (
        <div
          aria-hidden="true"
          className="hidden md:block pointer-events-none select-none absolute inset-0 overflow-hidden"
        >
          {SIGNUP_FLOATING_CARDS.map((card) => (
            <div
              key={card.src}
              style={
                {
                  '--gmg-float-rot': card.rot,
                  '--gmg-float-y': card.y,
                  '--gmg-float-dur': card.dur,
                  '--gmg-float-delay': card.delay,
                } as React.CSSProperties
              }
              className={`gmg-float-card absolute ${card.posClass} w-28 lg:w-36 aspect-[4/5] rounded-lg bg-white p-1.5 shadow-[0_18px_40px_-14px_rgba(16,36,58,0.22)] border border-white/80 opacity-30 lg:opacity-40`}
            >
              <img
                src={card.src}
                alt=""
                loading="lazy"
                className="w-full h-full object-cover rounded"
              />
            </div>
          ))}
        </div>
      )}

      <div
        className={
          isSignupWorkspace
            ? 'relative z-10 max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] gap-7 items-start'
            : 'relative z-10 max-w-md mx-auto'
        }
      >
        <div className="bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg overflow-hidden shadow-sm">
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

                <div ref={welcomeHeadingRef} className="gmg-welcome-slide-up space-y-1.5">
                  <h2 className="font-display font-bold text-2xl text-[#10243A]">
                    Welcome, {welcomeFirstName} 🎉
                  </h2>
                  <p className="text-sm text-slate-600">
                    Your GMG Transport client portal profile is active and ready for dispatch bookings.
                  </p>
                </div>

                <div
                  style={{ animationDelay: '70ms' }}
                  className="gmg-welcome-slide-up p-4 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-950 space-y-1"
                >
                  <p className="font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    Account Created for {signupConfirmation.user.email}
                  </p>
                  <p className="text-emerald-900">
                    Review welcome email delivery or continue directly to your portal dashboard.
                  </p>
                </div>

                {signupConfirmation.confirmationToken && signupConfirmation.diagnostic?.sent && (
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
              {showIdleNotice && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-950 text-xs rounded-md flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      You were signed out after {idleDurationLabel} of inactivity for your session
                      security.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={clearLogoutNotice}
                    className="text-[11px] font-semibold underline shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {googleAuthError && (
                <GoogleAuthErrorCard
                  error={googleAuthError}
                  onDismiss={() => setGoogleAuthError(null)}
                />
              )}

              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md space-y-1.5">
                  <p>{error}</p>
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogle}
                  className="w-full py-2.5 px-4 border border-slate-300 rounded-md text-xs font-semibold text-[#10243A] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Continue with Google Account
                </button>
              </div>

              <div className="relative flex items-center justify-center">
                <div className="border-t border-slate-200 w-full" />
                <span className="px-3 text-[11px] text-slate-400 bg-white">or with email</span>
                <div className="border-t border-slate-200 w-full" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'signup' && (
                  <>
                    <div className="pb-2 border-b border-slate-100">
                      <ProfilePhotoUploadStep
                        onProgressChange={handlePhotoProgress}
                        onUploadComplete={handlePhotoUploadComplete}
                        onPhotoReset={handlePhotoReset}
                        disabled={loading}
                      />
                    </div>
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

                <TurnstileWidget onToken={setCfTurnstileToken} />

                <button
                  key={unlockPulseKey}
                  type="submit"
                  disabled={loading || (mode === 'signup' && avatarPhase === 'uploading')}
                  className={[
                    'w-full py-2.5 text-sm font-semibold rounded-md cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed',
                    unlockPulseKey > 0 && mode === 'signup'
                      ? 'gmg-btn-unlock-pulse bg-[#10243A] text-white hover:bg-[#193555] ring-2 ring-[#D6A83E]/55 ring-offset-1'
                      : 'bg-[#10243A] text-white hover:bg-[#193555]',
                  ].join(' ')}
                >
                  {loading
                    ? 'Processing...'
                    : mode === 'signup' && avatarPhase === 'uploading'
                    ? 'Uploading profile photo...'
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

        {/* Right Column: Live Profile Preview Card */}
        {isSignupWorkspace && (
          <div className="lg:sticky lg:top-8">
            <LiveProfilePreviewCard
              fullName={signupConfirmation?.user?.name || fullName}
              companyName={signupConfirmation?.user?.companyName || companyName}
              email={signupConfirmation?.user?.email || email}
              avatarUrl={avatarPreviewUrl || signupConfirmation?.user?.avatarUrl || null}
              uploadProgress={avatarProgress}
              uploadPhase={avatarPhase}
              shimmerKey={shimmerKey}
              isAccountCreated={Boolean(signupConfirmation)}
            />
          </div>
        )}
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
  const { user, setSession, idleTimeoutSeconds, logoutReason, timedOutRole, clearLogoutNotice } =
    useAuth();
  const [forgotMode, setForgotMode] = useState(false);
  const showIdleNotice =
    (logoutReason === 'inactivity' && (!timedOutRole || timedOutRole === 'driver')) ||
    new URLSearchParams(window.location.search).get('reason') === 'idle';
  const idleDurationLabel = formatIdleDurationLabel(idleTimeoutSeconds);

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
  const [cfTurnstileToken, setCfTurnstileToken] = useState('');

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
      onNavigate(dashboardForUser(user));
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
              cfTurnstileToken,
            }
          : { email, password, cfTurnstileToken };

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
      setCfTurnstileToken('');
      resetTurnstileWidgets();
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

              {driverDiagnostic?.sent ? (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Application confirmation email sent to your registered address.</span>
                </div>
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 text-slate-700 text-xs rounded-md leading-relaxed">
                  Your application is saved in GMG Fleet Dispatch and queued for administrator verification. Once approved, sign in on the Driver Portal with your registered email and password.
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                {confirmationToken && driverDiagnostic?.sent && (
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
              {showIdleNotice && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-950 text-xs rounded-md flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      You were signed out after {idleDurationLabel} of inactivity for your session
                      security.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={clearLogoutNotice}
                    className="text-[11px] font-semibold underline shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md space-y-1.5">
                  <p>{error}</p>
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

                <TurnstileWidget onToken={setCfTurnstileToken} />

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
  const {
    user,
    signInWithGoogle,
    setSession,
    logout,
    idleTimeoutSeconds,
    logoutReason,
    timedOutRole,
    clearLogoutNotice,
  } = useAuth();
  const [forgotMode, setForgotMode] = useState(false);
  const showIdleNotice =
    (logoutReason === 'inactivity' && (!timedOutRole || timedOutRole === 'admin')) ||
    new URLSearchParams(window.location.search).get('reason') === 'idle';
  const idleDurationLabel = formatIdleDurationLabel(idleTimeoutSeconds);

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [keepSignedIn, setKeepSignedIn] = useState(false);
  const [needsAdminClaim, setNeedsAdminClaim] = useState(false);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [otpStepEmail, setOtpStepEmail] = useState<string | null>(null);
  const [otpChallengeToken, setOtpChallengeToken] = useState<string | null>(null);
  const [otpCooldown, startOtpCooldown] = useCooldown(0);
  const [pendingOtpSession, setPendingOtpSession] = useState<{
    token: string;
    user: any;
    persistent?: boolean;
    idleTimeoutSeconds?: number;
  } | null>(null);
  const [passwordNotSet, setPasswordNotSet] = useState(false);
  const [cfTurnstileToken, setCfTurnstileToken] = useState('');
  const [turnstileStatus, setTurnstileStatus] = useState({ required: false, errored: false });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleAuthError, setGoogleAuthError] = useState<unknown>(null);
  const postLoginPathRef = React.useRef('/admin/dashboard');
  const [setupStatusState, setSetupStatusState] = useState<'checking' | 'ready' | 'error'>(
    'checking'
  );
  const [apiConnectionError, setApiConnectionError] = useState<string | null>(null);
  const [dbConfigured, setDbConfigured] = useState<boolean | null>(null);
  const [isProxyRoutingError, setIsProxyRoutingError] = useState(false);

  const isProxyOrNetworkMessage = React.useCallback((message: string) => {
    const lower = message.toLowerCase();
    return (
      lower.includes('http 404') ||
      lower.includes('web page instead of') ||
      lower.includes('failed to fetch') ||
      lower.includes('network request failed') ||
      lower.includes('temporarily unavailable') ||
      lower.includes('preview session expired')
    );
  }, []);

  const loadSetupStatus = React.useCallback(async () => {
    setSetupStatusState('checking');
    setApiConnectionError(null);
    setIsProxyRoutingError(false);
    try {
      const { res, data } = await fetchJsonWithRetry('/api/auth/setup-status');
      if (!res.ok) {
        const msg = data?.error || `Unable to reach authentication service (HTTP ${res.status}).`;
        // Probe /api/health to see if /api/* proxy works even when /api/auth/setup-status errored
        let healthOk = false;
        try {
          const healthCheck = await fetchJsonWithRetry('/api/health', undefined, 0);
          healthOk = healthCheck.res.ok && healthCheck.data?.status === 'ok';
        } catch {
          healthOk = false;
        }
        setSetupStatusState('error');
        setIsProxyRoutingError(!healthOk && isProxyOrNetworkMessage(msg));
        setApiConnectionError(
          healthOk && msg.toLowerCase().includes('setup state')
            ? 'Backend database is not connected on this server. Configure DATABASE_URL or SQL_HOST/SQL_USER/SQL_PASSWORD/SQL_DB_NAME on the backend, or sign in via Owner Google Sign-In.'
            : msg
        );
        return;
      }
      setNeedsAdminClaim(Boolean(data.needsAdminClaim));
      setSmtpConfigured(Boolean(data.smtpConfigured));
      setDbConfigured(typeof data.dbConfigured === 'boolean' ? data.dbConfigured : null);
      if (data.dbConnected === false) {
        setSetupStatusState('error');
        setIsProxyRoutingError(false);
        setApiConnectionError(
          data.dbIssue ||
            'Backend database is not connected on this server. Configure DATABASE_URL or SQL_HOST/SQL_USER/SQL_PASSWORD/SQL_DB_NAME on the backend.'
        );
      } else {
        setSetupStatusState('ready');
      }
    } catch (err: any) {
      const msg =
        err?.message || 'Unable to reach the backend server. Please refresh the page and try again.';
      setSetupStatusState('error');
      setIsProxyRoutingError(isProxyOrNetworkMessage(msg));
      setApiConnectionError(msg);
    }
  }, [isProxyOrNetworkMessage]);

  const handleReconnectServer = React.useCallback(async () => {
    setSetupStatusState('checking');
    const recovered = await refreshProxySessionIfNeeded();
    if (!recovered && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    await loadSetupStatus();
  }, [loadSetupStatus]);

  useEffect(() => {
    void loadSetupStatus();
  }, [loadSetupStatus]);

  useEffect(() => {
    if (user?.isOwner) {
      onNavigate(postLoginPathRef.current || '/admin/dashboard');
    }
  }, [user, onNavigate]);

  const syncConnectionFailure = React.useCallback(
    (message: string): boolean => {
      const isApiFailure =
        isProxyOrNetworkMessage(message) || message.toLowerCase().includes('unable to reach');
      if (isApiFailure) {
        setSetupStatusState('error');
        setIsProxyRoutingError(isProxyOrNetworkMessage(message));
        setApiConnectionError(message);
      }
      return isApiFailure;
    },
    [isProxyOrNetworkMessage]
  );

  const handleGoogleAdmin = async (targetPath = '/admin/dashboard') => {
    setError(null);
    setGoogleAuthError(null);
    setPasswordNotSet(false);
    postLoginPathRef.current = targetPath;
    setLoading(true);
    try {
      const logged = await signInWithGoogle(keepSignedIn);
      if (!logged.isOwner) {
        await logout();
        postLoginPathRef.current = '/admin/dashboard';
        setError(
          `Access denied: Google account "${logged.email}" is not authorized as an Admin Portal owner. Please sign in with an authorized admin Google account.`
        );
        return;
      }
      onNavigate(targetPath);
    } catch (err: any) {
      postLoginPathRef.current = '/admin/dashboard';
      const msg = err?.message || 'Owner Google Sign-In failed.';
      if (!syncConnectionFailure(msg)) {
        setGoogleAuthError(err);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpChallengeToken) return;
    setError(null);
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
      if (res.status === 429 && typeof data.retryAfterSec === 'number') {
        startOtpCooldown(data.retryAfterSec);
        throw new Error(data.error || `Please wait ${data.retryAfterSec}s before resending OTP.`);
      }
      if (!res.ok) {
        throw new Error(data.error || 'Unable to resend verification code.');
      }
      startOtpCooldown(data.cooldownSeconds ?? 60);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleVerifyGlassOtp = async (submittedCode: string): Promise<boolean> => {
    if (!otpStepEmail) return false;
    setError(null);
    try {
      const { res, data } = await fetchJsonWithRetry('/api/auth/admin/verify-otp', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          email: otpStepEmail,
          otp: submittedCode,
          otpChallengeToken,
          keepSignedIn,
        }),
      });
      if (!res.ok) {
        setError(data.error || 'OTP verification failed.');
        return false;
      }
      setPendingOtpSession({
        token: data.token,
        user: data.user,
        persistent: data.persistent,
        idleTimeoutSeconds: data.idleTimeoutSeconds,
      });
      return true;
    } catch (err: any) {
      setError(err.message || 'OTP verification failed.');
      return false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setGoogleAuthError(null);
    setPasswordNotSet(false);
    if (!needsAdminClaim && turnstileStatus.required && !cfTurnstileToken) {
      setError(
        turnstileStatus.errored
          ? 'Cloudflare Turnstile verification failed or could not connect. Click Retry above or use Owner Google Sign-In.'
          : 'Please wait for or complete the Cloudflare Turnstile verification check before signing in.'
      );
      return;
    }
    setLoading(true);
    try {
      const trimmedEmail = email.trim();
      const endpoint = needsAdminClaim ? '/api/auth/admin/claim' : '/api/auth/admin/login';
      const { res, data } = await fetchJsonWithRetry(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(
          needsAdminClaim
            ? { email: trimmedEmail, name: name.trim(), password, keepSignedIn, cfTurnstileToken }
            : { email: trimmedEmail, password, keepSignedIn, cfTurnstileToken }
        ),
      });
      if (!res.ok) {
        setPasswordNotSet(Boolean(data.passwordNotSet));
        throw new Error(data.error || 'Administrator sign-in failed.');
      }

      if (data.requiresOtp) {
        setOtpStepEmail(data.email);
        setOtpChallengeToken(data.otpChallengeToken || null);
        startOtpCooldown(data.cooldownSeconds ?? 60);
      } else {
        setSession(data.token, data.user, {
          persistent: data.persistent ?? keepSignedIn,
          idleTimeoutSeconds: data.idleTimeoutSeconds,
        });
        onNavigate('/admin/dashboard');
      }
    } catch (err: any) {
      const msg = err?.message || 'Administrator sign-in failed.';
      if (!syncConnectionFailure(msg)) {
        setError(msg);
      }
      setCfTurnstileToken('');
      resetTurnstileWidgets();
    } finally {
      setLoading(false);
    }
  };

  if (otpStepEmail) {
    return (
      <GlassOTP
        email={otpStepEmail}
        length={6}
        resendCooldownSeconds={otpCooldown || 30}
        errorMessage={error}
        showDemoToolbar={false}
        onVerify={handleVerifyGlassOtp}
        onResend={handleResendOtp}
        onBack={() => {
          setOtpStepEmail(null);
          setOtpChallengeToken(null);
          setPendingOtpSession(null);
          setError(null);
        }}
        onContinue={() => {
          if (pendingOtpSession) {
            setSession(pendingOtpSession.token, pendingOtpSession.user, {
              persistent: pendingOtpSession.persistent ?? keepSignedIn,
              idleTimeoutSeconds: pendingOtpSession.idleTimeoutSeconds,
            });
            onNavigate('/admin/dashboard');
          }
        }}
      />
    );
  }

  if (user && !user.isOwner) {
    return <ForbiddenPage requiredRole="admin" onNavigate={onNavigate} />;
  }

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
              initialEmail={email}
              onGoogleSignIn={() => handleGoogleAdmin('/admin/dashboard?tab=settings#set-admin-password')}
              onBack={() => {
                setCfTurnstileToken('');
                resetTurnstileWidgets();
                setForgotMode(false);
              }}
            />
          ) : (
            <>
              {showIdleNotice && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-950 text-xs rounded-md flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      You were signed out after {idleDurationLabel} of inactivity for your session
                      security.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={clearLogoutNotice}
                    className="text-[11px] font-semibold underline shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {apiConnectionError && (
                <div className="p-3 bg-amber-50 border border-amber-200 text-amber-950 text-xs rounded-md space-y-2">
                  <p className="flex items-start gap-2 font-medium">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{apiConnectionError}</span>
                  </p>
                  {dbConfigured === false && (
                    <ol className="list-decimal list-inside space-y-1 text-[11px] text-amber-900 pl-1">
                      <li>Create a free PostgreSQL database (Render PostgreSQL, Neon, or Supabase).</li>
                      <li>
                        Open your Render backend service → <strong>Environment</strong> and add{' '}
                        <code>DATABASE_URL</code>, then save to redeploy.
                      </li>
                      <li>
                        Tables and initial fleet/admin setup initialize automatically—click{' '}
                        <strong>Reconnect Server</strong> below once Render finishes deploying.
                      </li>
                    </ol>
                  )}
                  {isProxyRoutingError &&
                    typeof window !== 'undefined' &&
                    window.location.hostname.toLowerCase().endsWith('.netlify.app') && (
                      <p className="text-[11px] text-amber-900">
                        Netlify deployment note: push the latest code containing{' '}
                        <code>public/_redirects</code> and <code>server.ts</code> updates to GitHub{' '}
                        <code>main</code> so both Netlify and the Render backend deploy the{' '}
                        <code>/api/*</code> proxy and CORS rules.
                      </p>
                    )}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleReconnectServer()}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-900 text-white text-[11px] font-semibold rounded hover:bg-amber-800 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Reconnect Server
                    </button>
                    {typeof window !== 'undefined' && (
                      <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="inline-flex items-center gap-1.5 px-3 py-1 border border-amber-400 bg-white text-amber-950 text-[11px] font-semibold rounded hover:bg-amber-100 cursor-pointer"
                      >
                        Refresh Page
                      </button>
                    )}
                  </div>
                </div>
              )}

              {googleAuthError && (
                <GoogleAuthErrorCard
                  error={googleAuthError}
                  onDismiss={() => setGoogleAuthError(null)}
                />
              )}

              {error && error !== apiConnectionError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md space-y-2">
                  <p>{error}</p>
                  {passwordNotSet && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() =>
                          void handleGoogleAdmin('/admin/dashboard?tab=settings#set-admin-password')
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#10243A] text-white text-[11px] font-semibold rounded hover:bg-[#193555] cursor-pointer disabled:opacity-60"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-[#D6A83E]" />
                        Owner Google Sign-In &amp; Set Password
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setPasswordNotSet(false);
                          setCfTurnstileToken('');
                          resetTurnstileWidgets();
                          setForgotMode(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#10243A] bg-white text-[#10243A] text-[11px] font-semibold rounded hover:bg-slate-50 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Set Admin Password via Email
                      </button>
                    </div>
                  )}
                </div>
              )}

              <p className="text-[11px] text-slate-600 bg-[#F2F5F8] border border-slate-200 rounded-md p-3 flex items-start gap-2">
                <Lock className="w-3.5 h-3.5 text-[#10243A] shrink-0 mt-0.5" />
                <span>
                  Public signup is disabled for Administrator accounts. Only seeded or authorized
                  operations administrators can sign in here.
                </span>
              </p>

              {!needsAdminClaim && (
                <>
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleGoogleAdmin('/admin/dashboard')}
                      className="w-full py-2.5 px-4 border border-slate-300 rounded-md text-xs font-semibold text-[#10243A] hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      Owner Google Sign-In
                    </button>
                  </div>
                  <div className="relative flex items-center justify-center">
                    <div className="border-t border-slate-200 w-full" />
                    <span className="px-3 text-[11px] text-slate-400 bg-white">
                      or credentials
                    </span>
                    <div className="border-t border-slate-200 w-full" />
                  </div>
                </>
              )}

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
                      placeholder="Enter owner email"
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
                      minLength={needsAdminClaim ? 8 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter administrator password"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 p-2.5 bg-[#F2F5F8] border border-slate-200 rounded-md cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={keepSignedIn}
                      onChange={(e) => setKeepSignedIn(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#10243A] focus:ring-[#10243A]"
                    />
                    <span className="text-xs text-[#10243A] leading-snug">
                      <strong className="block">Keep me signed in on this device</strong>
                      <span className="text-[11px] text-slate-500">
                        Stay signed in for 30 days on this trusted browser; otherwise signs out
                        after {idleDurationLabel} of inactivity.
                      </span>
                    </span>
                  </label>

                  <p className="text-[11px] text-slate-500">
                    {setupStatusState === 'checking'
                      ? 'Checking authentication & verification service status...'
                      : setupStatusState === 'error'
                        ? 'Authentication API unreachable — click Reconnect Server above or verify /api routing.'
                        : smtpConfigured
                          ? 'HTTPS Email 2FA & password recovery service is active.'
                          : 'Owner Google Sign-In is ready; configure email delivery in environment secrets to enable recovery emails.'}
                  </p>

                  <TurnstileWidget
                    adminFallbackHint
                    onToken={setCfTurnstileToken}
                    onStatusChange={setTurnstileStatus}
                  />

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
  const [tokenState, setTokenState] = useState<'checking' | 'valid' | 'invalid' | 'expired'>(() =>
    initialToken ? 'checking' : 'invalid'
  );
  const [tokenPortal, setTokenPortal] = useState<string>(initialPortal);

  useEffect(() => {
    if (!initialToken) {
      setTokenState('invalid');
      return;
    }
    let active = true;
    setTokenState('checking');
    void fetchJsonWithRetry(
      `/api/auth/reset-password/validate?token=${encodeURIComponent(initialToken)}`,
      { credentials: 'include', headers: { 'X-Requested-With': 'XMLHttpRequest' } },
      0
    )
      .then(({ res, data }) => {
        if (!active) return;
        if (res.ok && data?.valid) {
          setTokenState('valid');
          if (data.portal) setTokenPortal(data.portal);
        } else if (data?.status === 'expired') {
          setTokenState('expired');
        } else {
          setTokenState('invalid');
        }
      })
      .catch(() => {
        if (active) setTokenState('invalid');
      });
    return () => {
      active = false;
    };
  }, [initialToken]);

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
      if (!res.ok) {
        if (data?.status === 'expired') setTokenState('expired');
        else if (data?.status === 'invalid') setTokenState('invalid');
        throw new Error(data.error || 'Unable to reset password.');
      }
      setDonePortal(data.portal || tokenPortal || initialPortal);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const activePortal = donePortal || tokenPortal || initialPortal;
  const loginPath =
    activePortal === 'admin'
      ? '/admin/login'
      : activePortal === 'driver'
        ? '/driver/login'
        : '/customer/login';

  return (
    <div className="bg-[#09131F] min-h-[calc(100vh-140px)] py-14 px-4">
      <div className="max-w-md mx-auto bg-white border border-slate-800 rounded-lg overflow-hidden shadow-2xl">
        <div className="bg-[#10243A] text-white px-6 py-5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A83E]">
              GMG TRANSPORT LLC · Account Recovery
            </p>
            <h1 className="font-display font-bold text-xl mt-0.5">Set a New Password</h1>
          </div>
          <div className="w-10 h-10 rounded-md bg-white/10 text-[#D6A83E] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
              {error}
            </div>
          )}

          {donePortal ? (
            <div className="space-y-4 text-center py-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto" />
              <h2 className="font-display font-bold text-base text-[#10243A]">
                Password updated successfully.
              </h2>
              <p className="text-xs text-slate-600">
                You can now sign in with your new password.
              </p>
              <button
                type="button"
                onClick={() => onNavigate(loginPath)}
                className="px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
              >
                Return to Sign In
              </button>
            </div>
          ) : tokenState === 'checking' ? (
            <div className="py-6 text-center text-xs text-slate-600">
              Verifying secure password reset link...
            </div>
          ) : tokenState === 'expired' ? (
            <div className="space-y-4 text-center py-2">
              <Clock className="w-10 h-10 text-amber-600 mx-auto" />
              <h2 className="font-display font-bold text-base text-[#10243A]">
                Reset link expired.
              </h2>
              <p className="text-xs text-slate-600">
                Password reset links expire after 15 minutes for security. Request a new link from
                the sign-in portal.
              </p>
              <button
                type="button"
                onClick={() => onNavigate(loginPath)}
                className="px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
              >
                Request New Reset Link
              </button>
            </div>
          ) : tokenState === 'invalid' ? (
            <div className="space-y-4 text-center py-2">
              <AlertTriangle className="w-10 h-10 text-rose-600 mx-auto" />
              <h2 className="font-display font-bold text-base text-[#10243A]">
                Invalid reset link.
              </h2>
              <p className="text-xs text-slate-600">
                This password reset link is invalid or has already been used.
              </p>
              <button
                type="button"
                onClick={() => onNavigate(loginPath)}
                className="px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
              >
                Return to Sign In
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
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#10243A]"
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
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#10243A]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Updating Password...' : 'Update Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
