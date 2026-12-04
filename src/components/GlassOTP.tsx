import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Mail,
  MailCheck,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import cozyInteriorBg from '../assets/images/cozy_interior_backdrop_1795683902202.jpg';
import { triggerGlobalGlassShatter } from './ImmersiveVisuals';

export interface GlassOTPProps {
  /** Destination email address (masked automatically for display). */
  email?: string;
  /** Number of OTP digits. Defaults to 4. */
  length?: number;
  /** Async verification callback; return true on valid code, false on invalid. */
  onVerify?: (code: string) => Promise<boolean>;
  /** Callback fired when the user clicks "Resend". */
  onResend?: () => void | Promise<void>;
  /** Callback fired when the user clicks "Continue ->" on the verified screen. */
  onContinue?: () => void;
  /** Optional custom error text from backend verification. */
  errorMessage?: string | null;
  /** Optional initial resend cooldown in seconds. Defaults to 30. */
  resendCooldownSeconds?: number;
  /** Optional back handler (e.g. return to sign-in form). */
  onBack?: () => void;
  /** Optional custom backdrop image URL. Defaults to cozy interior photo. */
  backgroundImageUrl?: string;
  /** Toggle the floating demo toolbar below the card (set false in production). */
  showDemoToolbar?: boolean;
}

type OtpPhase =
  | 'input'
  | 'verifying'
  | 'success_grid'
  | 'success_merge'
  | 'verified';

const DEMO_VALID_CODE = '2468';
const SPRING_SMOOTH = { type: 'spring' as const, stiffness: 300, damping: 25 };

/**
 * Masks an email address into an obfuscated preview (e.g. al••••a@example.com).
 */
function maskEmail(rawEmail: string): string {
  const trimmed = rawEmail.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) return 'al••••a@example.com';

  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);

  if (local.length <= 2) {
    return `${local[0] ?? ''}••••@${domain}`;
  }
  if (local.length === 3) {
    return `${local[0]}••${local[2]}@${domain}`;
  }
  return `${local.slice(0, 2)}••••${local.slice(-1)}@${domain}`;
}

/**
 * Formats seconds as M:SS (e.g. 0:25).
 */
function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Formats a Date into short local time (e.g. 1:16 PM).
 */
function formatVerifiedTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

/**
 * Default mock verification handler accepting "2468".
 */
async function defaultMockVerify(code: string): Promise<boolean> {
  await new Promise((resolve) => setTimeout(resolve, 900));
  return code === DEMO_VALID_CODE;
}

export const GlassOTP: React.FC<GlassOTPProps> = ({
  email = 'alexandra@example.com',
  length = 4,
  onVerify = defaultMockVerify,
  onResend,
  onContinue,
  errorMessage = null,
  resendCooldownSeconds = 30,
  onBack,
  backgroundImageUrl = cozyInteriorBg,
  showDemoToolbar = true,
}) => {
  const shouldReduceMotion = useReducedMotion();

  const [digits, setDigits] = useState<string[]>(() => Array(length).fill(''));
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isInputFocused, setIsInputFocused] = useState<boolean>(false);
  const [phase, setPhase] = useState<OtpPhase>('input');
  const [hasError, setHasError] = useState<boolean>(false);
  const [errorCount, setErrorCount] = useState<number>(0);
  const [countdown, setCountdown] = useState<number>(resendCooldownSeconds);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [verifiedAt, setVerifiedAt] = useState<Date>(() => new Date());
  const [bgFailed, setBgFailed] = useState<boolean>(false);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const timersRef = useRef<number[]>([]);
  const verifyingLockRef = useRef<boolean>(false);

  const maskedEmail = useMemo(() => maskEmail(email), [email]);
  const codeValue = digits.join('');
  const isComplete =
    digits.length === length && digits.every((d) => /^\d$/.test(d));

  const clearScheduledTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  // Re-sync array length if `length` prop changes dynamically.
  useEffect(() => {
    setDigits(Array(length).fill(''));
    setActiveIndex(0);
  }, [length]);

  // Keep cooldown aligned when parent passes updated cooldown seconds.
  useEffect(() => {
    setCountdown(resendCooldownSeconds);
  }, [resendCooldownSeconds]);

  // Cleanup any pending animation/auto-submit timers on unmount.
  useEffect(() => {
    return () => clearScheduledTimers();
  }, [clearScheduledTimers]);

  // Resend countdown timer.
  useEffect(() => {
    if (countdown <= 0 || phase === 'verified') return;
    const intervalId = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [countdown, phase]);

  // Focus a specific digit box safely.
  const focusBox = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(length - 1, index));
      setActiveIndex(clamped);
      window.requestAnimationFrame(() => {
        inputRefs.current[clamped]?.focus();
      });
    },
    [length]
  );

  // Trigger verification flow and orchestrate State 2 -> State 3 transitions.
  const triggerVerification = useCallback(
    async (submittedCode: string) => {
      if (verifyingLockRef.current || submittedCode.length !== length) return;
      clearScheduledTimers();
      verifyingLockRef.current = true;
      setHasError(false);
      setPhase('verifying');
      setStatusMessage('Verifying your code.');

      let isValid = false;
      try {
        isValid = await onVerify(submittedCode);
      } catch {
        isValid = false;
      }

      if (!verifyingLockRef.current) return;

      if (isValid) {
        setVerifiedAt(new Date());
        setPhase('success_grid');
        setStatusMessage('Code accepted. Completing verification.');

        const gridDuration = shouldReduceMotion ? 220 : 680;
        const mergeDuration = shouldReduceMotion ? 220 : 620;

        scheduleTimer(() => {
          setPhase('success_merge');
          const rect = cardRef.current?.getBoundingClientRect();
          if (rect) {
            triggerGlobalGlassShatter(rect.left + rect.width * 0.5, rect.top + rect.height * 0.48, {
              intensity: 'dramatic',
              palette: 'emerald',
            });
          }
        }, gridDuration);

        scheduleTimer(() => {
          verifyingLockRef.current = false;
          setPhase('verified');
          setStatusMessage("You're verified. Email confirmed and device trusted.");
        }, gridDuration + mergeDuration);
      } else {
        verifyingLockRef.current = false;
        setPhase('input');
        setHasError(true);
        setErrorCount((prev) => prev + 1);
        setStatusMessage(
          errorMessage || 'Incorrect verification code. Please try again.'
        );

        scheduleTimer(() => {
          setDigits(Array(length).fill(''));
          focusBox(0);
        }, shouldReduceMotion ? 220 : 540);
      }
    },
    [
      clearScheduledTimers,
      errorMessage,
      focusBox,
      length,
      onVerify,
      scheduleTimer,
      shouldReduceMotion,
    ]
  );

  // Reset entire component back to State 1.
  const resetDemo = useCallback(
    (autoFocus = true) => {
      clearScheduledTimers();
      verifyingLockRef.current = false;
      setDigits(Array(length).fill(''));
      setHasError(false);
      setPhase('input');
      setCountdown(resendCooldownSeconds);
      setStatusMessage('Verification form reset.');
      if (autoFocus) {
        focusBox(0);
      }
    },
    [clearScheduledTimers, focusBox, length, resendCooldownSeconds]
  );

  // Fill a full string (e.g. from paste, mobile SMS autofill, or demo toolbar).
  const applyCodeString = useCallback(
    (raw: string, autoVerify = true) => {
      const cleaned = raw.replace(/\D/g, '').slice(0, length);
      if (!cleaned) return;

      clearScheduledTimers();
      setHasError(false);

      const nextDigits = Array(length).fill('');
      for (let i = 0; i < cleaned.length; i += 1) {
        nextDigits[i] = cleaned[i];
      }
      setDigits(nextDigits);

      if (cleaned.length === length) {
        setActiveIndex(length - 1);
        if (autoVerify) {
          scheduleTimer(
            () => {
              void triggerVerification(cleaned);
            },
            shouldReduceMotion ? 80 : 220
          );
        } else {
          focusBox(length - 1);
        }
      } else {
        focusBox(cleaned.length);
      }
    },
    [
      clearScheduledTimers,
      focusBox,
      length,
      scheduleTimer,
      shouldReduceMotion,
      triggerVerification,
    ]
  );

  const handleDigitChange = (index: number, rawValue: string) => {
    if (phase !== 'input') return;
    const onlyDigits = rawValue.replace(/\D/g, '');

    if (!onlyDigits) {
      setHasError(false);
      const updated = [...digits];
      updated[index] = '';
      setDigits(updated);
      return;
    }

    // Support browser / mobile OS one-time-code autofill inserting multiple digits at once.
    if (onlyDigits.length > 1) {
      applyCodeString(onlyDigits, true);
      return;
    }

    setHasError(false);
    const updated = [...digits];
    updated[index] = onlyDigits;
    setDigits(updated);

    if (index < length - 1) {
      focusBox(index + 1);
    } else {
      const candidate = updated.join('');
      if (candidate.length === length) {
        scheduleTimer(
          () => {
            void triggerVerification(candidate);
          },
          shouldReduceMotion ? 80 : 200
        );
      }
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (phase !== 'input') return;

    if (e.key === 'Backspace') {
      e.preventDefault();
      setHasError(false);
      const updated = [...digits];
      if (updated[index]) {
        updated[index] = '';
        setDigits(updated);
      } else if (index > 0) {
        updated[index - 1] = '';
        setDigits(updated);
        focusBox(index - 1);
      }
      return;
    }

    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusBox(index - 1);
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      focusBox(index + 1);
    } else if (e.key === 'Enter' && isComplete) {
      e.preventDefault();
      void triggerVerification(codeValue);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (phase !== 'input') return;
    e.preventDefault();
    const pastedText = e.clipboardData.getData('text');
    applyCodeString(pastedText, true);
  };

  const handleResendClick = async () => {
    if (countdown > 0 || phase !== 'input') return;
    setCountdown(resendCooldownSeconds);
    setHasError(false);
    setDigits(Array(length).fill(''));
    setStatusMessage(`A new ${length}-digit code has been sent to ${maskedEmail}.`);
    focusBox(0);
    await onResend?.();
  };

  // Demo toolbar triggers (safe to remove or hide via showDemoToolbar={false}).
  const handleDemoFillReady = () => {
    clearScheduledTimers();
    verifyingLockRef.current = false;
    setPhase('input');
    setHasError(false);
    const targetCode = DEMO_VALID_CODE.slice(0, length).padEnd(length, '8');
    scheduleTimer(() => {
      applyCodeString(targetCode, false);
      setStatusMessage(`Filled demo code ${targetCode}. Press Verify code to continue.`);
    }, 30);
  };

  const handleDemoAutofill = () => {
    clearScheduledTimers();
    verifyingLockRef.current = false;
    setPhase('input');
    setHasError(false);
    const targetCode = DEMO_VALID_CODE.slice(0, length).padEnd(length, '8');
    scheduleTimer(() => {
      applyCodeString(targetCode, true);
    }, 40);
  };

  const handleDemoWrong = () => {
    clearScheduledTimers();
    verifyingLockRef.current = false;
    setPhase('input');
    setHasError(false);
    const wrongCode = '9013'.slice(0, length).padEnd(length, '9');
    scheduleTimer(() => {
      applyCodeString(wrongCode, true);
    }, 40);
  };

  const isInStageTwo =
    phase === 'verifying' || phase === 'success_grid' || phase === 'success_merge';
  const isSuccessStage = phase === 'success_grid' || phase === 'success_merge';
  const isSixDigit = length === 6;

  return (
    <MotionConfig reducedMotion="user">
      <section
        aria-label="Email verification"
        className="relative min-h-screen w-full overflow-hidden flex flex-col items-center justify-center p-4 sm:p-6 font-sans antialiased selection:bg-white/25 selection:text-white"
        style={{
          background:
            'radial-gradient(circle at 25% 20%, #5c3a21 0%, #24170f 45%, #0d0907 100%)',
        }}
      >
        {/* Warm Cozy Interior Blurred Backdrop */}
        {!bgFailed && (
          <img
            src={backgroundImageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover scale-110 blur-md brightness-[0.84] saturate-[1.08]"
          />
        )}

        {/* Warm Dark Vignette Scrim so Frosted Glass Reads Clearly */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(28, 18, 12, 0.22) 0%, rgba(12, 8, 6, 0.72) 68%, rgba(6, 4, 3, 0.88) 100%)',
          }}
        />

        {/* Screen Reader Live Region for Verification Status */}
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {statusMessage}
        </div>

        {/* Centered Frosted-Glass VisionOS / iOS Card (360px wide, <= 92vw on mobile) */}
        <motion.div
          ref={cardRef}
          layout={!shouldReduceMotion}
          transition={SPRING_SMOOTH}
          className="relative z-10 w-[360px] max-w-[92vw] rounded-[30px] backdrop-blur-2xl bg-gradient-to-b from-white/5 via-[#1c130e]/35 to-black/30 border border-white/15 p-7 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.24),0_32px_80px_-16px_rgba(0,0,0,0.78)] overflow-hidden"
        >
          {/* Brief Hairline Glass Crack Web Overlay on Wrong Code */}
          {hasError && phase === 'input' && !shouldReduceMotion && (
            <svg
              key={`crack-${errorCount}`}
              viewBox="0 0 360 440"
              aria-hidden="true"
              className="gmg-shatter-flash pointer-events-none absolute inset-0 w-full h-full z-20"
            >
              <g stroke="rgba(255,255,255,0.48)" strokeWidth="1" fill="none" strokeLinecap="round">
                <path d="M180 220 L132 182 L94 148" />
                <path d="M180 220 L226 176 L278 156" />
                <path d="M180 220 L248 242 L310 278" />
                <path d="M180 220 L122 252 L68 296" />
                <path d="M180 220 L194 142 L208 92" />
                <path d="M132 182 L148 214 L122 252" />
                <path d="M226 176 L216 218 L248 242" />
              </g>
            </svg>
          )}
          {/* Subtle Inner Top Specular Highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />

          <AnimatePresence mode="wait" initial={false}>
            {phase !== 'verified' ? (
              <motion.div
                key="verification-step"
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col items-center text-center"
              >
                {/* Top Round Glass Mail Icon Badge + Red Notification Dot */}
                <div className="relative mb-5">
                  <div className="w-14 h-14 rounded-full bg-white/10 border border-white/20 backdrop-blur-xl flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_10px_25px_rgba(0,0,0,0.35)]">
                    <Mail className="w-6 h-6 text-white" strokeWidth={1.8} />
                  </div>
                  <span
                    aria-hidden="true"
                    className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full bg-red-500 ring-2 ring-[#241913] shadow-[0_0_10px_rgba(239,68,68,0.9)]"
                  />
                </div>

                {/* Heading & Masked Email Pill Chip */}
                <h1 className="text-[22px] font-semibold tracking-tight text-white leading-tight">
                  Check your inbox
                </h1>
                <p className="mt-2 text-[13.5px] leading-relaxed text-white/60">
                  Enter the {length}-digit code we sent to
                </p>
                <div className="mt-2.5 inline-flex items-center rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-medium text-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
                  {maskedEmail}
                </div>

                {/* OTP Input Row <-> 2x2 (or 3x2) Grid <-> Merged Emerald Tile */}
                <div className="w-full my-7 min-h-[124px] flex items-center justify-center">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {phase === 'input' && (
                      <motion.div
                        key={`otp-row-${errorCount}`}
                        animate={
                          hasError && !shouldReduceMotion
                            ? { x: [0, -10, 10, -8, 8, -4, 4, 0] }
                            : { x: 0 }
                        }
                        transition={{ duration: 0.42, ease: 'easeInOut' }}
                        className={[
                          'flex items-center justify-center',
                          isSixDigit ? 'gap-2' : 'gap-3',
                        ].join(' ')}
                      >
                        {digits.map((digit, idx) => {
                          const isFocusedBox = isInputFocused && activeIndex === idx;
                          return (
                            <motion.div
                              key={idx}
                              layoutId={`otp-tile-${idx}`}
                              transition={SPRING_SMOOTH}
                              onClick={() => focusBox(idx)}
                              className={[
                                'relative rounded-2xl flex items-center justify-center transition-colors duration-150 cursor-text backdrop-blur-xl',
                                isSixDigit
                                  ? 'w-11 h-12 max-[360px]:w-9 max-[360px]:h-11'
                                  : 'w-[52px] h-[52px] max-[360px]:w-11 max-[360px]:h-11',
                                hasError
                                  ? 'bg-red-500/20 border border-red-400/75 shadow-[0_0_22px_rgba(239,68,68,0.28)]'
                                  : isFocusedBox
                                    ? 'bg-white/[0.15] border border-white/60 shadow-[0_0_24px_rgba(255,255,255,0.22),inset_0_1px_0_rgba(255,255,255,0.35)] ring-2 ring-white/25'
                                    : digit
                                      ? 'bg-white/[0.11] border border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
                                      : 'bg-white/[0.06] border border-white/15 hover:border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]',
                              ].join(' ')}
                            >
                              <input
                                ref={(el) => {
                                  inputRefs.current[idx] = el;
                                }}
                                type="text"
                                inputMode="numeric"
                                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                                pattern="[0-9]*"
                                aria-label={`Digit ${idx + 1} of ${length}`}
                                aria-invalid={hasError}
                                value={digit}
                                onFocus={() => {
                                  setIsInputFocused(true);
                                  setActiveIndex(idx);
                                }}
                                onBlur={() => setIsInputFocused(false)}
                                onChange={(e) => handleDigitChange(idx, e.target.value)}
                                onKeyDown={(e) => handleKeyDown(idx, e)}
                                onPaste={handlePaste}
                                className="w-full h-full bg-transparent text-center text-xl font-semibold tabular-nums text-white caret-transparent focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 rounded-2xl"
                              />

                              {/* Custom Blinking Caret Inside Empty Active Box */}
                              {isFocusedBox && !digit && !hasError && (
                                <motion.span
                                  aria-hidden="true"
                                  animate={
                                    shouldReduceMotion
                                      ? { opacity: 1 }
                                      : { opacity: [1, 1, 0, 0] }
                                  }
                                  transition={{
                                    duration: 1,
                                    repeat: Infinity,
                                    times: [0, 0.45, 0.5, 0.95],
                                  }}
                                  className="pointer-events-none absolute w-[2px] h-6 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]"
                                />
                              )}
                            </motion.div>
                          );
                        })}
                      </motion.div>
                    )}

                    {(phase === 'verifying' || phase === 'success_grid') && (
                      <motion.div
                        key="otp-tile-grid"
                        initial={{ opacity: 0.9 }}
                        animate={{ opacity: 1 }}
                        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
                        transition={SPRING_SMOOTH}
                        className={[
                          'relative grid gap-3 items-center justify-items-center',
                          isSixDigit ? 'grid-cols-3 w-[180px] h-[116px]' : 'grid-cols-2 w-[116px] h-[116px]',
                        ].join(' ')}
                      >
                        {/* Thin Emerald X Connector Lines Drawn Between Tiles on Success */}
                        {phase === 'success_grid' && (
                          <svg
                            aria-hidden="true"
                            viewBox={isSixDigit ? '0 0 180 116' : '0 0 116 116'}
                            className="pointer-events-none absolute inset-0 w-full h-full z-0"
                          >
                            <motion.line
                              x1="26"
                              y1="26"
                              x2={isSixDigit ? '154' : '90'}
                              y2="90"
                              stroke="#34d399"
                              strokeWidth="2"
                              strokeLinecap="round"
                              initial={{ pathLength: shouldReduceMotion ? 1 : 0, opacity: 0.4 }}
                              animate={{ pathLength: 1, opacity: 0.95 }}
                              transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
                            />
                            <motion.line
                              x1={isSixDigit ? '154' : '90'}
                              y1="26"
                              x2="26"
                              y2="90"
                              stroke="#34d399"
                              strokeWidth="2"
                              strokeLinecap="round"
                              initial={{ pathLength: shouldReduceMotion ? 1 : 0, opacity: 0.4 }}
                              animate={{ pathLength: 1, opacity: 0.95 }}
                              transition={{
                                duration: 0.36,
                                delay: shouldReduceMotion ? 0 : 0.08,
                                ease: [0.16, 1, 0.3, 1],
                              }}
                            />
                          </svg>
                        )}

                        {digits.map((digit, idx) => (
                          <motion.div
                            key={idx}
                            layoutId={`otp-tile-${idx}`}
                            transition={SPRING_SMOOTH}
                            className={[
                              'relative z-10 w-[52px] h-[52px] rounded-2xl flex items-center justify-center text-lg font-semibold tabular-nums backdrop-blur-xl transition-colors duration-300',
                              phase === 'success_grid'
                                ? 'bg-emerald-500/25 border border-emerald-400/80 text-emerald-100 shadow-[0_0_24px_rgba(16,185,129,0.42),inset_0_1px_0_rgba(255,255,255,0.28)]'
                                : 'bg-white/[0.12] border border-white/25 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]',
                            ].join(' ')}
                          >
                            {digit}
                          </motion.div>
                        ))}
                      </motion.div>
                    )}

                    {phase === 'success_merge' && (
                      <motion.div
                        key="otp-merged-tile"
                        initial={
                          shouldReduceMotion
                            ? { opacity: 0 }
                            : { scale: 0.55, opacity: 0.4 }
                        }
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ opacity: 0, scale: 0.92 }}
                        transition={SPRING_SMOOTH}
                        className="w-20 h-20 rounded-[24px] bg-emerald-500 border border-emerald-300/70 flex items-center justify-center text-white shadow-[0_0_45px_rgba(16,185,129,0.7),inset_0_1px_0_rgba(255,255,255,0.45)]"
                      >
                        <motion.div
                          initial={shouldReduceMotion ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ ...SPRING_SMOOTH, delay: shouldReduceMotion ? 0 : 0.08 }}
                        >
                          <Check className="w-9 h-9" strokeWidth={2.8} />
                        </motion.div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Inline Error Feedback Text (Accessible Non-Color Cue) */}
                <div className="min-h-[20px] -mt-4 mb-3 flex items-center justify-center">
                  <AnimatePresence>
                    {hasError && phase === 'input' && (
                      <motion.p
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        className="text-xs font-medium text-red-300"
                      >
                        {errorMessage || 'Incorrect code. Please try again.'}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>

                {/* Primary Submit / Status Button */}
                <motion.button
                  type="button"
                  disabled={(!isComplete && phase === 'input') || isInStageTwo}
                  onClick={() => void triggerVerification(codeValue)}
                  whileTap={
                    isComplete && phase === 'input' && !shouldReduceMotion
                      ? { scale: 0.985 }
                      : undefined
                  }
                  className={[
                    'w-full h-12 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-black/40',
                    isSuccessStage
                      ? 'bg-emerald-500 text-white shadow-[0_10px_30px_rgba(16,185,129,0.45)]'
                      : phase === 'verifying'
                        ? 'bg-white text-neutral-950 shadow-[0_10px_28px_rgba(255,255,255,0.25)]'
                        : isComplete
                          ? 'bg-white text-neutral-950 hover:bg-white/90 shadow-[0_10px_28px_rgba(255,255,255,0.2)] cursor-pointer'
                          : 'bg-white/15 text-white/45 border border-white/10 cursor-not-allowed',
                  ].join(' ')}
                >
                  {phase === 'verifying' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying…</span>
                    </>
                  ) : isSuccessStage ? (
                    <span>✓ Verified</span>
                  ) : (
                    <span>Verify code</span>
                  )}
                </motion.button>

                {/* Resend Countdown Footer */}
                <p className="mt-5 text-xs text-white/60 tabular-nums">
                  Didn&apos;t get a code?{' '}
                  {countdown > 0 ? (
                    <span className="text-white/80 font-medium">
                      Resend in {formatCountdown(countdown)}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResendClick}
                      disabled={phase !== 'input'}
                      className="text-white font-semibold underline underline-offset-4 hover:text-white/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/75 rounded px-1 cursor-pointer disabled:opacity-50"
                    >
                      Resend
                    </button>
                  )}
                </p>

                {onBack && phase === 'input' && (
                  <button
                    type="button"
                    onClick={onBack}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-white/55 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/75 rounded px-2 py-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to sign-in</span>
                  </button>
                )}
              </motion.div>
            ) : (
              /* State 3: Verified Screen */
              <motion.div
                key="verified-screen"
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                transition={SPRING_SMOOTH}
                className="flex flex-col items-center text-center"
              >
                {/* Large Glowing Green Check Badge */}
                <motion.div
                  initial={shouldReduceMotion ? { opacity: 0 } : { scale: 0.65, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={SPRING_SMOOTH}
                  className="mb-5 w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-400/45 flex items-center justify-center shadow-[0_0_40px_rgba(16,185,129,0.45)]"
                >
                  <div className="w-11 h-11 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]">
                    <Check className="w-6 h-6" strokeWidth={2.75} />
                  </div>
                </motion.div>

                <h1 className="text-[23px] font-semibold tracking-tight text-white">
                  You&apos;re verified
                </h1>
                <p className="mt-2 text-[13.5px] leading-relaxed text-white/60">
                  Your email is confirmed and this browser is now trusted. Welcome back.
                </p>

                {/* Two Glass Confirmation Rows */}
                <div className="w-full mt-6 mb-6 space-y-2.5 text-left">
                  <div className="rounded-2xl bg-white/[0.06] border border-white/12 px-3.5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-white/85">
                        <MailCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-white leading-snug">
                          Email confirmed
                        </p>
                        <p className="text-xs text-white/55 truncate">{maskedEmail}</p>
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className="w-5 h-5 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-300 flex items-center justify-center shrink-0"
                    >
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                  </div>

                  <div className="rounded-2xl bg-white/[0.06] border border-white/12 px-3.5 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0 text-white/85">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-white leading-snug">
                          Device trusted
                        </p>
                        <p className="text-xs text-white/55 tabular-nums truncate">
                          Verified at {formatVerifiedTime(verifiedAt)} · for 30 days
                        </p>
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className="w-5 h-5 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-300 flex items-center justify-center shrink-0"
                    >
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                  </div>
                </div>

                {/* Primary Continue Button */}
                <button
                  type="button"
                  onClick={() => onContinue?.()}
                  className="w-full h-12 rounded-2xl bg-white text-neutral-950 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-white/90 active:scale-[0.985] transition-all shadow-[0_10px_28px_rgba(255,255,255,0.2)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 focus-visible:ring-offset-2 focus-visible:ring-offset-black/40"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                {/* Replay Demo Link */}
                {showDemoToolbar && (
                  <button
                    type="button"
                    onClick={() => resetDemo(true)}
                    className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-white/60 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/75 rounded px-2 py-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Replay demo</span>
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Floating Demo Pill Toolbar (Remove or hide via showDemoToolbar={false} in production) */}
        {showDemoToolbar && (
          <div
            role="toolbar"
            aria-label="OTP demo controls"
            className="relative z-10 mt-5 max-w-[92vw] inline-flex flex-wrap items-center justify-center gap-1 rounded-full bg-black/50 backdrop-blur-xl border border-white/15 p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
          >
            <button
              type="button"
              onClick={handleDemoFillReady}
              className="px-3 py-1.5 rounded-full text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/75"
            >
              Demo code 2468
            </button>
            <span aria-hidden="true" className="h-3.5 w-px bg-white/15 hidden sm:block" />
            <button
              type="button"
              onClick={handleDemoWrong}
              className="px-3 py-1.5 rounded-full text-xs font-medium text-red-200/85 hover:text-red-100 hover:bg-red-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/75"
            >
              Try wrong
            </button>
            <span aria-hidden="true" className="h-3.5 w-px bg-white/15 hidden sm:block" />
            <button
              type="button"
              onClick={handleDemoAutofill}
              className="px-3 py-1.5 rounded-full text-xs font-medium text-emerald-200 bg-white/10 hover:bg-white/20 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/75"
            >
              Autofill
            </button>
          </div>
        )}
      </section>
    </MotionConfig>
  );
};

export default GlassOTP;
