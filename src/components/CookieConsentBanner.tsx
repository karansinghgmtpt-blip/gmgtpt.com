import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Lock, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  applyConsentScripts,
  clearCookieConsent,
  CookiePreferences,
  readCookieConsent,
  saveCookieConsent,
} from '../lib/cookieConsent';

type BannerLang = 'en' | 'ar';

const COPY: Record<
  BannerLang,
  {
    dialogLabel: string;
    settingsLabel: string;
    title: string;
    summary: string;
    policyLink: string;
    acceptAll: string;
    necessaryOnly: string;
    settingsBtn: string;
    modalTitle: string;
    modalSubtitle: string;
    saveChoices: string;
    alwaysOn: string;
    dismissBanner: string;
    deleteSaved: string;
    categories: {
      necessary: { title: string; desc: string };
      analytics: { title: string; desc: string };
      functional: { title: string; desc: string };
      marketing: { title: string; desc: string };
    };
  }
> = {
  en: {
    dialogLabel: 'Cookie consent notice',
    settingsLabel: 'Cookie preference settings',
    title: 'Use of cookies',
    summary:
      'Cookies are small files stored on your device. Strictly necessary cookies keep GMG Transport LLC working reliably for truck booking, portal login, payments, and shipment tracking. Optional cookies help us analyze popular routes, remember your preferences, and share relevant promotions.',
    policyLink: 'Read our Cookie Policy',
    acceptAll: 'Accept All Cookies',
    necessaryOnly: 'Strictly Necessary Only',
    settingsBtn: 'Cookies Settings',
    modalTitle: 'Cookie Settings',
    modalSubtitle:
      'Manage your privacy preferences for GMG Transport LLC (UAE PDPL & GDPR aligned). Strictly necessary cookies stay active so reservations and portal sign-in continue working.',
    saveChoices: 'Save my choices',
    alwaysOn: 'Always Active',
    dismissBanner: 'Close cookie notice',
    deleteSaved: 'Delete saved cookies',
    categories: {
      necessary: {
        title: 'Strictly Necessary',
        desc: 'Required for truck booking, customer/driver login, payment security, CSRF protection, and shipment route tracking.',
      },
      analytics: {
        title: 'Analytics',
        desc: 'Helps us measure website traffic and understand high-demand UAE ports and delivery routes.',
      },
      functional: {
        title: 'Functional',
        desc: 'Remembers your saved pickup/drop-off locations, preferred language, and quote form preferences.',
      },
      marketing: {
        title: 'Marketing',
        desc: 'Used to deliver relevant freight offers and measure fleet campaign performance.',
      },
    },
  },
  ar: {
    dialogLabel: 'إشعار الموافقة على ملفات تعريف الارتباط',
    settingsLabel: 'إعدادات تفضيلات ملفات تعريف الارتباط',
    title: 'استخدام ملفات تعريف الارتباط',
    summary:
      'ملفات تعريف الارتباط هي ملفات صغيرة تُحفظ على جهازك. تضمن الملفات الضرورية عمل موقع شركة GMG Transport LLC بسلاسة لحجز الشاحنات وتسجيل الدخول والمدفوعات وتتبع الشحنات. وتُستخدم الملفات الاختيارية للتحليلات وتحسين التجربة والعروض الترويجية.',
    policyLink: 'اقرأ سياسة ملفات تعريف الارتباط',
    acceptAll: 'قبول جميع ملفات تعريف الارتباط',
    necessaryOnly: 'الضرورية فقط',
    settingsBtn: 'إعدادات ملفات تعريف الارتباط',
    modalTitle: 'إعدادات ملفات تعريف الارتباط',
    modalSubtitle:
      'تحكم في تفضيلات الخصوصية الخاصة بك لدى GMG Transport LLC. تبقى الملفات الضرورية مفعلة دائماً لضمان عمل الحجوزات وتسجيل الدخول.',
    saveChoices: 'حفظ اختياراتي',
    alwaysOn: 'مفعّل دائماً',
    dismissBanner: 'إغلاق إشعار ملفات تعريف الارتباط',
    deleteSaved: 'حذف ملفات تعريف الارتباط المحفوظة',
    categories: {
      necessary: {
        title: 'ضرورية للغاية',
        desc: 'مطلوبة لحجز الشاحنات، تسجيل الدخول، أمان المدفوعات، وتتبع مسارات الشحن.',
      },
      analytics: {
        title: 'التحليلات',
        desc: 'تساعدنا على قياس زيارات الموقع وفهم أكثر الموانئ والمسارات طلباً في الإمارات.',
      },
      functional: {
        title: 'الوظيفية',
        desc: 'تحفظ مواقع الاستلام والتسليم المفضلة لديك وإعدادات اللغة وتفضيلات عروض الأسعار.',
      },
      marketing: {
        title: 'التسويق',
        desc: 'تُستخدم لعرض عروض الشحن المناسبة وقياس أداء الحملات الترويجية.',
      },
    },
  },
};

export function CookieConsentBanner({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [lang, setLang] = useState<BannerLang>('en');
  const [showBanner, setShowBanner] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [functional, setFunctional] = useState(false);
  const [marketing, setMarketing] = useState(false);

  const settingsDialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const t = COPY[lang];

  // Hydrate existing choices or reveal banner on first visit (after intro curtain opens)
  useEffect(() => {
    const existing = readCookieConsent();
    if (existing) {
      setAnalytics(existing.analytics);
      setFunctional(existing.functional);
      setMarketing(existing.marketing);
      applyConsentScripts(existing);
      return;
    }

    let timerId: number | undefined;
    const revealBanner = () => {
      timerId = window.setTimeout(() => {
        if (!readCookieConsent()) {
          setShowBanner(true);
        }
      }, 450);
    };

    const introWin = window as Window & { __gmgIntroPlaying?: boolean };
    if (introWin.__gmgIntroPlaying) {
      const onIntroDone = () => revealBanner();
      window.addEventListener('gmg:intro-complete', onIntroDone, { once: true });
      return () => {
        window.removeEventListener('gmg:intro-complete', onIntroDone);
        if (timerId !== undefined) window.clearTimeout(timerId);
      };
    }

    revealBanner();
    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, []);

  // Listen for Footer / Cookie Policy "Cookie settings" trigger
  useEffect(() => {
    const onOpenSettings = () => {
      const existing = readCookieConsent();
      if (existing) {
        setAnalytics(existing.analytics);
        setFunctional(existing.functional);
        setMarketing(existing.marketing);
      }
      setShowSettings(true);
    };

    window.addEventListener('gmg:open-cookie-settings', onOpenSettings);
    return () => window.removeEventListener('gmg:open-cookie-settings', onOpenSettings);
  }, []);

  // Lock body scroll & manage Escape + focus when settings modal is open
  useEffect(() => {
    if (!showSettings) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      settingsDialogRef.current?.focus();
    }, 20);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowSettings(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [showSettings]);

  const commitChoices = useCallback(
    (choices: Pick<CookiePreferences, 'analytics' | 'functional' | 'marketing'>) => {
      saveCookieConsent(choices);
      setAnalytics(choices.analytics);
      setFunctional(choices.functional);
      setMarketing(choices.marketing);
      setShowBanner(false);
      setShowSettings(false);
    },
    []
  );

  const handleAcceptAll = () => {
    commitChoices({ analytics: true, functional: true, marketing: true });
  };

  const handleNecessaryOnly = () => {
    commitChoices({ analytics: false, functional: false, marketing: false });
  };

  const handleSaveChoices = () => {
    commitChoices({ analytics, functional, marketing });
  };

  const handleDismissBanner = () => {
    // Closing via X removes the notice and keeps optional cookies off
    commitChoices({ analytics: false, functional: false, marketing: false });
  };

  const handleDeleteSavedCookies = () => {
    clearCookieConsent();
    setAnalytics(false);
    setFunctional(false);
    setMarketing(false);
    setShowSettings(false);
    setShowBanner(false);
  };

  return (
    <>
      {/* Compact Bottom-Left Floating Cookie Consent Card */}
      {showBanner && !showSettings && (
        <aside
          role="dialog"
          aria-modal="false"
          aria-label={t.dialogLabel}
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          className="gmg-cookie-slide-up fixed bottom-4 left-4 right-4 sm:right-auto sm:w-full sm:max-w-[380px] z-[68] rounded-2xl bg-white text-[#10243A] border border-slate-200 shadow-[0_22px_55px_rgba(7,17,30,0.22)] p-5"
        >
          <div className="flex items-center justify-between gap-3 mb-2.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#10243A] text-[#D6A83E]">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </span>
              <h2 className="font-display font-bold text-base text-[#10243A]">{t.title}</h2>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div
                className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold"
                role="group"
                aria-label="Language"
              >
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                    lang === 'en' ? 'bg-[#10243A] text-white' : 'text-slate-600 hover:text-[#10243A]'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('ar')}
                  className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                    lang === 'ar' ? 'bg-[#10243A] text-white' : 'text-slate-600 hover:text-[#10243A]'
                  }`}
                >
                  العربية
                </button>
              </div>

              <button
                type="button"
                onClick={handleDismissBanner}
                aria-label={t.dismissBanner}
                title={t.dismissBanner}
                className="w-7 h-7 rounded-full inline-flex items-center justify-center text-slate-500 hover:text-[#10243A] hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-[#10243A] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
            {t.summary}{' '}
            <a
              href="/cookie-policy"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/cookie-policy');
              }}
              className="font-semibold text-[#10243A] underline decoration-[#D6A83E] underline-offset-4 hover:text-[#8E6512] focus-visible:outline-2 focus-visible:outline-[#10243A] rounded"
            >
              {t.policyLink}
            </a>
            .
          </p>

          {/* Vertically Stacked Actions */}
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleAcceptAll}
              className="w-full py-2.5 px-4 rounded-lg border-2 border-[#10243A] bg-white text-[#10243A] hover:bg-[#10243A] hover:text-white text-xs sm:text-[13px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D6A83E] cursor-pointer"
            >
              {t.acceptAll}
            </button>

            <button
              type="button"
              onClick={handleNecessaryOnly}
              className="w-full py-2.5 px-4 rounded-lg border border-slate-300 bg-white text-[#10243A] hover:border-[#10243A] hover:bg-slate-50 text-xs sm:text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D6A83E] cursor-pointer"
            >
              {t.necessaryOnly}
            </button>

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className="w-full py-1.5 px-2 text-center text-xs font-semibold text-[#10243A] hover:text-[#8E6512] underline underline-offset-4 transition-colors focus-visible:outline-2 focus-visible:outline-[#10243A] rounded cursor-pointer"
            >
              {t.settingsBtn}
            </button>
          </div>
        </aside>
      )}

      {/* Cookie Settings Preferences Modal */}
      {showSettings && (
        <div
          data-lenis-prevent
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowSettings(false);
            }
          }}
          className="gmg-promo-backdrop fixed inset-0 z-[74] bg-[#07111E]/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
          <div
            ref={settingsDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={t.settingsLabel}
            dir={lang === 'ar' ? 'rtl' : 'ltr'}
            tabIndex={-1}
            className="gmg-promo-card w-full max-w-lg rounded-2xl bg-white text-[#10243A] border border-slate-200 shadow-[0_28px_70px_rgba(7,17,30,0.45)] overflow-hidden focus:outline-none"
          >
            {/* Header */}
            <div className="bg-[#10243A] text-white px-6 py-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#F3D48B]">
                  GMG TRANSPORT LLC
                </p>
                <h2 className="font-display font-bold text-xl mt-0.5">{t.modalTitle}</h2>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{t.modalSubtitle}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
                  className="px-2.5 py-1 rounded-md border border-white/20 text-[11px] font-semibold text-slate-200 hover:text-white hover:border-[#D6A83E] transition-colors cursor-pointer"
                >
                  {lang === 'en' ? 'العربية' : 'EN'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  aria-label="Close cookie settings"
                  className="w-8 h-8 rounded-full inline-flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-[#D6A83E] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Category Toggles */}
            <div className="p-5 sm:p-6 space-y-3.5 max-h-[60vh] overflow-y-auto">
              {/* Strictly Necessary (Locked On) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display font-bold text-sm text-[#10243A]">
                      {t.categories.necessary.title}
                    </h3>
                    <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 bg-[#10243A] text-[#F3D48B] text-[10px] font-semibold">
                      <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                      {t.alwaysOn}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    {t.categories.necessary.desc}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="mt-1 inline-flex h-6 w-11 shrink-0 items-center justify-end rounded-full bg-[#10243A] p-0.5 opacity-80"
                >
                  <span className="h-5 w-5 rounded-full bg-[#D6A83E] flex items-center justify-center text-[#07111E]">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                </span>
              </div>

              {/* Optional Toggle Rows */}
              {[
                {
                  key: 'analytics',
                  title: t.categories.analytics.title,
                  desc: t.categories.analytics.desc,
                  checked: analytics,
                  onToggle: () => setAnalytics((v) => !v),
                },
                {
                  key: 'functional',
                  title: t.categories.functional.title,
                  desc: t.categories.functional.desc,
                  checked: functional,
                  onToggle: () => setFunctional((v) => !v),
                },
                {
                  key: 'marketing',
                  title: t.categories.marketing.title,
                  desc: t.categories.marketing.desc,
                  checked: marketing,
                  onToggle: () => setMarketing((v) => !v),
                },
              ].map((cat) => (
                <div
                  key={cat.key}
                  className="rounded-xl border border-slate-200 bg-white p-4 flex items-start justify-between gap-4 hover:border-slate-300 transition-colors"
                >
                  <div>
                    <h3 className="font-display font-bold text-sm text-[#10243A]">{cat.title}</h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{cat.desc}</p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={cat.checked}
                    aria-label={cat.title}
                    onClick={cat.onToggle}
                    className={`mt-1 relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#10243A] cursor-pointer ${
                      cat.checked ? 'bg-[#10243A]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full shadow transition-transform ${
                        cat.checked
                          ? lang === 'ar'
                            ? '-translate-x-5 bg-[#D6A83E]'
                            : 'translate-x-5 bg-[#D6A83E]'
                          : 'translate-x-0 bg-white'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>

            {/* Footer Action Buttons */}
            <div className="px-5 py-4 sm:px-6 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
                <a
                  href="/cookie-policy"
                  onClick={(e) => {
                    e.preventDefault();
                    setShowSettings(false);
                    onNavigate('/cookie-policy');
                  }}
                  className="text-xs font-semibold text-[#10243A] underline underline-offset-4 hover:text-[#8E6512] py-1"
                >
                  {t.policyLink}
                </a>
                <button
                  type="button"
                  onClick={handleDeleteSavedCookies}
                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:text-rose-900 underline underline-offset-4 py-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.deleteSaved}</span>
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={handleSaveChoices}
                  className="px-4 py-2.5 rounded-lg border border-[#10243A] bg-white text-[#10243A] hover:bg-slate-100 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#10243A] cursor-pointer"
                >
                  {t.saveChoices}
                </button>
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="px-4 py-2.5 rounded-lg bg-[#D6A83E] hover:bg-[#c8982f] text-[#07111E] text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-[#10243A] cursor-pointer"
                >
                  {t.acceptAll}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
