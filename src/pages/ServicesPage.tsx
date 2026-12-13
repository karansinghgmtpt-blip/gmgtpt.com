import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Factory,
  FileText,
  Flame,
  Globe,
  HardHat,
  MessageCircle,
  Package,
  ShieldCheck,
  Ship,
  ShoppingBag,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { resolveSeoForPath } from '../lib/seoMeta';
import {
  CORE_SERVICES,
  DOCUMENTS_HELP_LIST,
  INDUSTRIES_SERVED,
  SERVICES_EASE_OUT,
  SERVICES_FAQS,
  SERVICES_HERO_STATS,
  SERVICES_SPRING,
  SERVICE_PROCESS_STEPS,
  WHY_CHOOSE_ITEMS,
  makeServicesReveal,
  makeServicesStagger,
  type ServiceMapPin,
  type ServiceSceneMode,
} from '../config/servicesConfig';
import {
  AnimatedServiceIcon,
  HeroServicesRoadTruckLoop,
  LogisticsCorridorAnimations,
  PortPickupSequenceSvg,
  ServiceContainerSizeSelector,
  ServiceCountUpStat,
  ServiceCtaButton,
  ServiceTiltCard,
} from '../components/services/ServicesSvgVisuals';
import {
  Services2DFallback,
  ServicesMap2DFallback,
} from '../components/services/Services2DFallback';
import {
  Lazy3DSceneWrapper,
  createLazy3DComponent,
} from '../components/Lazy3DSceneWrapper';

const Services3DShowcase = createLazy3DComponent(() =>
  import('../components/services/Services3DShowcase').then((m) => m.Services3DShowcase)
);

const Services3DMapStrip = createLazy3DComponent(() =>
  import('../components/services/Services3DMapStrip').then((m) => m.Services3DMapStrip)
);

const INDUSTRY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  shipping: Ship,
  construction: HardHat,
  fmcg: ShoppingBag,
  manufacturing: Factory,
  oilgas: Flame,
  foodbev: Package,
};

export function ServicesPage({
  onSelectServiceQuote,
}: {
  onSelectServiceQuote: (serviceName: string) => void;
}) {
  const { getWhatsAppUrl } = useSite();
  const reducedMotion = Boolean(useReducedMotion());

  const [lang, setLang] = useState<'en' | 'ar'>('en');
  const isRtl = lang === 'ar';

  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  useEffect(() => {
    const onResize = () => setIsCompact(window.innerWidth < 768);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Sync client-side SEO meta description on navigation
  useEffect(() => {
    const seo = resolveSeoForPath('/services', window.location.origin);
    document.title = seo.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', seo.description);
  }, []);

  // Interactive 3D & Service State
  const [sceneMode, setSceneMode] = useState<ServiceSceneMode>('port');
  const [userPinnedScene, setUserPinnedScene] = useState(false);
  const [hoveredServiceId, setHoveredServiceId] = useState<string | null>(null);
  const [containerSize, setContainerSize] = useState<'20ft' | '40ft'>('40ft');
  const [selectedPin, setSelectedPin] = useState<ServiceMapPin | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Scroll refs for scroll-driven 3D camera & progress line
  const coreServicesRef = useRef<HTMLElement | null>(null);
  const corridorRef = useRef<HTMLDivElement | null>(null);
  const sizeSectionRef = useRef<HTMLElement | null>(null);
  const stepsRef = useRef<HTMLDivElement | null>(null);

  const coreInView = useInView(coreServicesRef, { amount: 0.25 });
  const corridorInView = useInView(corridorRef, { amount: 0.35 });
  const sizeInView = useInView(sizeSectionRef, { amount: 0.35 });
  const stepsInView = useInView(stepsRef, { once: true, amount: 0.35 });

  // Scroll-driven 3D stage progression unless user manually selected a stage/card
  useEffect(() => {
    if (reducedMotion || userPinnedScene || hoveredServiceId) return;
    if (sizeInView) {
      setSceneMode('warehouse');
    } else if (corridorInView) {
      setSceneMode('border');
    } else if (coreInView) {
      setSceneMode('highway');
    } else {
      setSceneMode('port');
    }
  }, [coreInView, corridorInView, sizeInView, reducedMotion, userPinnedScene, hoveredServiceId]);

  const goTo = (targetPath: string) => {
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleManualSceneChange = (mode: ServiceSceneMode) => {
    setUserPinnedScene(true);
    setSceneMode(mode);
  };

  const handlePinSelect = (pin: ServiceMapPin | null) => {
    setSelectedPin(pin);
    if (pin && coreServicesRef.current) {
      coreServicesRef.current.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  const staggerParent = makeServicesStagger(reducedMotion);
  const sectionReveal = makeServicesReveal(reducedMotion, isCompact);

  const heroTitleWords = (
    isRtl
      ? 'خدمات نقل الحاويات في الإمارات وسلطنة عُمان'.split(' ')
      : 'Container Trucking Services Across the UAE and Oman'.split(' ')
  );

  const whatsappUrl = getWhatsAppUrl(
    isRtl
      ? 'مرحباً GMG TRANSPORT LLC، أرغب في الحصول على عرض سعر لنقل حاوية 20 أو 40 قدم.'
      : 'Hello GMG TRANSPORT LLC, please send a quote for 20ft or 40ft container trucking.'
  );

  const ArrowDirIcon = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="bg-white text-[#10243A]">
      {/* =====================================================================
          HERO SECTION (Staggered word reveal, Count-up stats, 3D Scene, Road Loop)
         ===================================================================== */}
      <section className="relative bg-[#10243A] text-white overflow-hidden">
        {/* Subtle desktop ambience (disabled on mobile & reduced motion) */}
        {!reducedMotion && !isCompact && (
          <>
            <motion.div
              aria-hidden="true"
              animate={{ opacity: [0.28, 0.46, 0.28] }}
              transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -top-28 right-0 w-[560px] h-[560px] rounded-full bg-radial from-[#D6A83E]/20 via-[#193555]/25 to-transparent blur-3xl"
            />
            <svg
              aria-hidden="true"
              viewBox="0 0 400 220"
              className="pointer-events-none hidden lg:block absolute right-6 top-8 w-80 opacity-[0.07] text-white"
              fill="none"
            >
              <path d="M40 210V32H290L340 58" stroke="currentColor" strokeWidth="6" />
              <path d="M90 210V32M150 210V32M90 80L150 32" stroke="currentColor" strokeWidth="4" />
              <rect x="210" y="72" width="60" height="26" stroke="#D6A83E" strokeWidth="3" />
            </svg>
          </>
        )}

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-12 pb-10 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              {isRtl ? 'خدماتنا' : 'Our Services'}
            </p>

            {/* English / Arabic RTL Toggle */}
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-[#D6A83E]" />
              <span>{isRtl ? 'English' : 'العربية (RTL)'}</span>
            </button>
          </div>

          <div className="max-w-4xl space-y-5">
            {/* Single Semantic H1 with Staggered Word Mask/Slide Reveal */}
            <h1 className="font-display font-bold text-3xl sm:text-5xl leading-[1.12] tracking-tight text-balance">
              {heroTitleWords.map((word, idx) => (
                <span
                  key={`${word}-${idx}`}
                  className="inline-block overflow-hidden align-bottom me-[0.26em] last:me-0"
                >
                  <motion.span
                    initial={reducedMotion ? { y: 0, opacity: 1 } : { y: '100%', opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{
                      duration: reducedMotion ? 0 : 0.45,
                      delay: reducedMotion ? 0 : idx * 0.035,
                      ease: SERVICES_EASE_OUT,
                    }}
                    className="inline-block"
                  >
                    {word}
                  </motion.span>
                </span>
              ))}
            </h1>

            <motion.p
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.48, delay: 0.22, ease: SERVICES_EASE_OUT }}
              className="text-slate-300 text-sm sm:text-base max-w-3xl leading-relaxed"
            >
              {isRtl
                ? 'من دبي إلى جميع إمارات الدولة السبع بأسطول يضم 10 شاحنات و15 مقطورة. ننقل حاويات 20 و40 قدم داخل الإمارات، مع رحلات عابرة إلى ساحات موانئ عُمان لإنزال الحاويات فقط والعودة إلى الإمارات.'
                : 'Based in Dubai, UAE, operating 10 trucks and 15 trailers for 20ft and 40ft container haulage across all 7 Emirates—plus cross-border Oman runs strictly for port-yard container drop-off (grounding) and return to the UAE.'}
            </motion.p>

            {/* Primary CTAs */}
            <motion.div
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.45, delay: 0.3, ease: SERVICES_EASE_OUT }}
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <ServiceCtaButton variant="gold" onClick={() => goTo('/quote')}>
                <span>{isRtl ? 'اطلب عرض سعر حاوية' : 'Get a Container Quote'}</span>
                <ArrowDirIcon className="w-4 h-4" />
              </ServiceCtaButton>

              <ServiceCtaButton variant="whatsapp" href={whatsappUrl} pulse>
                <MessageCircle className="w-4 h-4" />
                <span>{isRtl ? 'راسلنا عبر واتساب' : 'WhatsApp Us'}</span>
              </ServiceCtaButton>
            </motion.div>
          </div>

          {/* Count-Up Stats Bar */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-white/15 rounded-xl bg-[#0B192B]/85 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
            {SERVICES_HERO_STATS.map((st) => (
              <ServiceCountUpStat
                key={st.id}
                endValue={st.endValue}
                suffix={st.suffix}
                staticText={st.staticText}
                label={isRtl ? st.labelAr : st.labelEn}
              />
            ))}
          </div>

          {/* Interactive Service-Linked 3D Diorama */}
          <div className="space-y-2.5 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
                {isRtl
                  ? 'معاينة ثلاثية الأبعاد تفاعلية للخدمات (20 و40 قدم)'
                  : 'Interactive 3D Container Operations Showcase'}
              </p>
              <p className="text-xs text-slate-300">
                {isRtl
                  ? 'انقر على أبواب الحاوية لفتحها أو بدّل بين مراحل العمل.'
                  : 'Toggle 20ft / 40ft, click rear container doors, or select a service below to change the 3D scene.'}
              </p>
            </div>

            <Lazy3DSceneWrapper
              fallback={
                <Services2DFallback
                  sceneMode={sceneMode}
                  onChangeSceneMode={handleManualSceneChange}
                  containerSize={containerSize}
                  onChangeContainerSize={setContainerSize}
                  isRtl={isRtl}
                  loading3DHint
                />
              }
            >
              <Services3DShowcase
                sceneMode={sceneMode}
                onChangeSceneMode={handleManualSceneChange}
                containerSize={containerSize}
                onChangeContainerSize={setContainerSize}
                isRtl={isRtl}
              />
            </Lazy3DSceneWrapper>
          </div>
        </div>

        <HeroServicesRoadTruckLoop isRtl={isRtl} />
      </section>

      {/* =====================================================================
          3D MAP STRIP: STYLIZED UAE & NORTHERN OMAN PORT CORRIDORS
         ===================================================================== */}
      <section className="py-12 bg-[#07111E] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
                {isRtl ? 'خريطة الموانئ والمسارات' : 'UAE & Northern Oman Port Network'}
              </p>
              <h2 className="font-display font-bold text-xl sm:text-2xl">
                {isRtl
                  ? 'انقر على أي ميناء لتحديد الخدمات المرتبطة به'
                  : 'Click Any Port Pin to Highlight Related Container Services'}
              </h2>
            </div>

            {selectedPin && (
              <div className="text-xs text-[#F3D48B]">
                {isRtl
                  ? `عرض الخدمات المرتبطة بـ: ${selectedPin.labelAr}`
                  : `Highlighting services for: ${selectedPin.labelEn}`}
              </div>
            )}
          </div>

          <Lazy3DSceneWrapper
            fallback={
              <ServicesMap2DFallback
                selectedPinId={selectedPin?.id || null}
                onSelectPin={handlePinSelect}
                isRtl={isRtl}
                loading3DHint
              />
            }
          >
            <Services3DMapStrip
              selectedPinId={selectedPin?.id || null}
              onSelectPin={handlePinSelect}
              isRtl={isRtl}
            />
          </Lazy3DSceneWrapper>
        </div>
      </section>

      {/* =====================================================================
          SECTION 1: CORE SERVICES (8 Cards + Crane Drop + Oman/Empty Animations)
         ===================================================================== */}
      <section ref={coreServicesRef} className="py-16 bg-[#F2F5F8] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="flex flex-wrap items-end justify-between gap-4"
          >
            <div className="max-w-3xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
                {isRtl ? 'الخدمات الأساسية' : 'Core Services'}
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                {isRtl
                  ? '8 خدمات متخصصة لنقل حاويات 20 و40 قدم'
                  : 'Eight Specialized 20ft & 40ft Container Trucking Services'}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isRtl
                  ? 'مرر المؤشر أو انقر على أي خدمة لمعاينة بيئة التشغيل المرتبطة بها في العرض ثلاثي الأبعاد.'
                  : 'Hover or click any service card to sync the 3D scene above, or click "Request this service" to get pricing.'}
              </p>
            </div>

            {selectedPin && (
              <button
                type="button"
                onClick={() => setSelectedPin(null)}
                className="min-h-[40px] px-3.5 py-2 rounded-md border border-slate-300 bg-white text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
              >
                {isRtl ? 'إلغاء فلتر الميناء' : `Clear "${selectedPin.labelEn}" Highlight`}
              </button>
            )}
          </motion.div>

          {/* Port Pickup Crane Drop Animation (plays once on scroll) */}
          <PortPickupSequenceSvg isRtl={isRtl} />

          {/* 8 Core Service Cards */}
          <motion.div
            variants={staggerParent}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.1 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5"
          >
            {CORE_SERVICES.map((svc) => {
              const isHover = hoveredServiceId === svc.id;
              const isPinMatch = selectedPin
                ? selectedPin.linkedServiceIds.includes(svc.id)
                : false;
              const bullets = isRtl ? svc.bulletsAr : svc.bulletsEn;

              return (
                <motion.article
                  key={svc.id}
                  variants={sectionReveal}
                  className="h-full"
                >
                  <ServiceTiltCard
                    selected={isPinMatch || isHover}
                    onHoverChange={(hovering) => {
                      setHoveredServiceId(hovering ? svc.id : null);
                      if (hovering) setSceneMode(svc.sceneMode);
                    }}
                    onClick={() => handleManualSceneChange(svc.sceneMode)}
                    className={`bg-white p-5 flex flex-col justify-between gap-4 ${
                      selectedPin && !isPinMatch ? 'opacity-70' : 'opacity-100'
                    }`}
                  >
                    <div className="space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <AnimatedServiceIcon
                          type={svc.iconType}
                          active={isHover || isPinMatch}
                          isRtl={isRtl}
                        />
                        <span className="font-mono text-xs font-semibold text-slate-400">
                          {svc.num}
                        </span>
                      </div>

                      <h2 className="font-display font-bold text-lg text-[#10243A] leading-snug">
                        {isRtl ? svc.titleAr : svc.titleEn}
                      </h2>

                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                        {isRtl ? svc.descAr : svc.descEn}
                      </p>

                      {/* 3 Bullet Points Fading In One by One */}
                      <ul className="space-y-1.5 pt-1 border-t border-slate-100">
                        {bullets.map((b, bIdx) => (
                          <motion.li
                            key={b}
                            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true, amount: 0.2 }}
                            transition={{
                              duration: reducedMotion ? 0 : 0.3,
                              delay: reducedMotion ? 0 : 0.1 + bIdx * 0.08,
                              ease: SERVICES_EASE_OUT,
                            }}
                            className="flex items-start gap-2 text-xs text-slate-700"
                          >
                            <Check className="w-3.5 h-3.5 text-[#D6A83E] shrink-0 mt-0.5" />
                            <span>{b}</span>
                          </motion.li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectServiceQuote(svc.titleEn);
                      }}
                      className="min-h-[42px] w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-[#10243A] text-white text-xs font-semibold hover:bg-[#193555] transition-colors cursor-pointer"
                    >
                      <span>{isRtl ? 'اطلب هذه الخدمة' : 'Request this service'}</span>
                      <ArrowDirIcon className="w-3.5 h-3.5" />
                    </button>
                  </ServiceTiltCard>
                </motion.article>
              );
            })}
          </motion.div>

          {/* Cross-Border UAE -> Oman & Empty Return Animations */}
          <div ref={corridorRef}>
            <LogisticsCorridorAnimations isRtl={isRtl} />
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: SERVICE BY CONTAINER SIZE (20ft vs 40ft + Fleet Link)
         ===================================================================== */}
      <section ref={sizeSectionRef} className="py-16 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="max-w-2xl space-y-2"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              {isRtl ? 'الخدمة حسب حجم الحاوية' : 'Service by Container Size'}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              {isRtl
                ? 'نقل مخصص لحاويات 20 قدم و40 قدم (وHigh Cube)'
                : 'Built Exclusively for 20ft and 40ft ISO Containers'}
            </h2>
          </motion.div>

          <ServiceContainerSizeSelector
            size={containerSize}
            onChangeSize={setContainerSize}
            onGoToFleet={() => goTo('/fleet')}
            isRtl={isRtl}
          />
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: INDUSTRIES WE SERVE (Spring Icon Grid + Soft Glow)
         ===================================================================== */}
      <section className="py-16 bg-[#F2F5F8] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="max-w-2xl space-y-2"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              {isRtl ? 'القطاعات التي نخدمها' : 'Industries We Serve'}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              {isRtl
                ? 'شريك لوجستي موثوق للقطاعات التجارية والصناعية'
                : 'Container Logistics Across Commercial & Industrial Sectors'}
            </h2>
          </motion.div>

          <motion.div
            variants={staggerParent}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {INDUSTRIES_SERVED.map((ind, idx) => {
              const Icon = INDUSTRY_ICONS[ind.id] || Building2;
              return (
                <motion.div
                  key={ind.id}
                  variants={sectionReveal}
                  className="group rounded-xl border border-slate-200 bg-white p-5 flex items-start gap-4 transition-shadow hover:shadow-[0_10px_28px_-10px_rgba(214,168,62,0.45)] hover:border-[#D6A83E]/60"
                >
                  <motion.div
                    initial={reducedMotion ? { scale: 1 } : { scale: 0.4, opacity: 0 }}
                    whileInView={{ scale: 1, opacity: 1 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { ...SERVICES_SPRING, delay: 0.08 + idx * 0.06 }
                    }
                    className="w-11 h-11 rounded-lg bg-[#10243A] text-[#D6A83E] flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
                  >
                    <Icon className="w-5 h-5" />
                  </motion.div>
                  <div className="space-y-1">
                    <h3 className="font-display font-bold text-base text-[#10243A]">
                      {isRtl ? ind.nameAr : ind.nameEn}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {isRtl ? ind.noteAr : ind.noteEn}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: HOW IT WORKS (4 Steps + Progress Line on Scroll)
         ===================================================================== */}
      <section className="py-16 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="max-w-2xl space-y-2"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              {isRtl ? 'آلية العمل' : 'How It Works'}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              {isRtl
                ? 'أربع خطوات واضحة من الطلب حتى التسليم'
                : 'Four Clear Steps From Port Quote to Final Delivery'}
            </h2>
          </motion.div>

          <div ref={stepsRef} className="relative pt-2">
            {/* Desktop connecting progress line filling on scroll */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute top-11 left-[12.5%] right-[12.5%] h-1 bg-slate-200 rounded-full overflow-hidden"
            >
              <motion.div
                initial={reducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                animate={stepsInView || reducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                transition={{ duration: reducedMotion ? 0 : 1.05, ease: SERVICES_EASE_OUT }}
                style={{ transformOrigin: `${isRtl ? 'right' : 'left'} center` }}
                className="w-full h-full bg-[#D6A83E]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {SERVICE_PROCESS_STEPS.map((st, idx) => (
                <motion.div
                  key={st.num}
                  initial={reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
                  animate={stepsInView || reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
                  transition={{
                    duration: reducedMotion ? 0 : 0.42,
                    delay: reducedMotion ? 0 : idx * 0.1,
                    ease: SERVICES_EASE_OUT,
                  }}
                  className="relative rounded-xl border border-slate-200 bg-[#F2F5F8] p-5 space-y-3"
                >
                  <motion.div
                    initial={reducedMotion ? { scale: 1 } : { scale: 0.4, opacity: 0 }}
                    animate={
                      stepsInView || reducedMotion
                        ? { scale: 1, opacity: 1 }
                        : { scale: 0.4, opacity: 0 }
                    }
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { ...SERVICES_SPRING, delay: 0.12 + idx * 0.1 }
                    }
                    className="w-10 h-10 rounded-full bg-[#10243A] text-[#D6A83E] font-mono font-bold text-sm flex items-center justify-center border-2 border-[#D6A83E]"
                  >
                    {st.num}
                  </motion.div>

                  <h3 className="font-display font-bold text-base text-[#10243A]">
                    {isRtl ? st.titleAr : st.titleEn}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isRtl ? st.descAr : st.descEn}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 5 & 6: WHY CHOOSE US + DOCUMENTS WE HELP WITH
         ===================================================================== */}
      <section className="py-16 bg-[#10243A] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Why Choose Us */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>{isRtl ? 'لماذا GMG TRANSPORT؟' : 'Why Choose Us'}</span>
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl">
                {isRtl
                  ? 'انضباط تشغيلي وتسعير شفاف لنقل حاوياتك'
                  : 'Operational Discipline Built Around Container Shippers'}
              </h2>
            </div>

            <motion.div
              variants={staggerParent}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              {WHY_CHOOSE_ITEMS.map((item) => (
                <motion.div
                  key={item.titleEn}
                  variants={sectionReveal}
                  className="rounded-xl border border-white/15 bg-[#0B192B] p-4 space-y-1.5"
                >
                  <h3 className="font-display font-semibold text-sm text-[#D6A83E]">
                    {isRtl ? item.titleAr : item.titleEn}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isRtl ? item.descAr : item.descEn}
                  </p>
                </motion.div>
              ))}
            </motion.div>
          </div>

          {/* Section 6: Documents We Help With */}
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="lg:col-span-5 rounded-xl border border-white/15 bg-[#07111E] p-6 space-y-5"
          >
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E] inline-flex items-center gap-1.5">
                <FileText className="w-4 h-4" />
                <span>{isRtl ? 'المستندات المدعومة' : 'Documents We Help With'}</span>
              </p>
              <h2 className="font-display font-bold text-xl">
                {isRtl
                  ? 'مستندات الموانئ والعبور الحدودي لعُمان'
                  : 'Port Gate & Oman Border Documentation Checklist'}
              </h2>
            </div>

            <ul className="divide-y divide-white/10 text-sm">
              {DOCUMENTS_HELP_LIST.map((doc) => (
                <li key={doc.en} className="py-3 flex items-center gap-3 text-slate-200">
                  <Check className="w-4 h-4 text-[#D6A83E] shrink-0" />
                  <span>{isRtl ? doc.ar : doc.en}</span>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 7: FAQ ACCORDION
         ===================================================================== */}
      <section className="py-16 bg-[#F2F5F8]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="space-y-2"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              {isRtl ? 'الأسئلة الشائعة' : 'FAQ'}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              {isRtl
                ? 'أسئلة متكررة حول خدمات نقل الحاويات'
                : 'Frequently Asked Questions'}
            </h2>
          </motion.div>

          <div className="space-y-3">
            {SERVICES_FAQS.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={faq.qEn}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full min-h-[52px] px-5 py-4 flex items-center justify-between gap-4 text-start font-display font-semibold text-sm sm:text-base text-[#10243A] hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span>{isRtl ? faq.qAr : faq.qEn}</span>
                    <motion.span
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: reducedMotion ? 0 : 0.22 }}
                      className="shrink-0 text-slate-500"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </motion.span>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={reducedMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                        transition={{ duration: reducedMotion ? 0 : 0.26, ease: SERVICES_EASE_OUT }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-4 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                          {isRtl ? faq.aAr : faq.aEn}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          FINAL CTA BAND
         ===================================================================== */}
      <section className="py-14 bg-[#07111E] text-white border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-display font-bold text-2xl sm:text-3xl">
              {isRtl
                ? 'أخبرنا بحجم الحاوية والمسار، وسنرد عليك بعرض السعر بسرعة.'
                : 'Tell us your container size and route. We will reply with a quote fast.'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <ServiceCtaButton variant="whatsapp" href={whatsappUrl} pulse>
              <MessageCircle className="w-4 h-4" />
              <span>{isRtl ? 'واتساب الآن' : 'WhatsApp Us'}</span>
            </ServiceCtaButton>

            <ServiceCtaButton variant="gold" onClick={() => goTo('/quote')}>
              <span>{isRtl ? 'طلب عرض سعر' : 'Get a Container Quote'}</span>
              <ArrowDirIcon className="w-4 h-4" />
            </ServiceCtaButton>
          </div>
        </div>
      </section>
    </div>
  );
}
