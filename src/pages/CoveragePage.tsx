import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  Globe,
  MapPin,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { resolveSeoForPath } from '../lib/seoMeta';
import {
  CONTAINER_OPTIONS,
  COVERAGE_EASE_OUT,
  COVERAGE_FAQS,
  COVERAGE_SPRING,
  COVERAGE_TIMING,
  EMIRATES_COVERAGE,
  HOW_IT_WORKS_STEPS,
  OMAN_BORDER_CROSSINGS,
  OMAN_DESTINATIONS,
  OMAN_REQUIRED_DOCS,
  makeCoverageReveal,
  makeCoverageStagger,
  rtlSign,
} from '../config/coverageAnimations';
import {
  ContainerSizePreviewSvg,
  CountUpStat,
  CoverageCtaButton,
  HeroContainerTruckTrack,
  OmanRouteAnimator,
  PortCraneLoaderSvg,
  Tilt3DCard,
} from '../components/coverage/CoverageSvgVisuals';
import {
  ContainerTruck2DFallback,
  Coverage2DFallbackMap,
} from '../components/coverage/Coverage2DFallback';
import {
  Lazy3DSceneWrapper,
  createLazy3DComponent,
} from '../components/Lazy3DSceneWrapper';

// Lazy-load heavy Three.js canvases so initial bundle and mobile parsing stay fast
const Coverage3DMap = createLazy3DComponent(() =>
  import('../components/coverage/Coverage3DMap').then((m) => m.Coverage3DMap)
);
const ContainerTruck3D = createLazy3DComponent(() =>
  import('../components/coverage/ContainerTruck3D').then((m) => m.ContainerTruck3D)
);

export function CoveragePage({ onNavigate }: { onNavigate: (path: string) => void }) {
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

  // Sync client-side SEO meta description on SPA navigation
  useEffect(() => {
    const seo = resolveSeoForPath('/coverage', window.location.origin);
    document.title = seo.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', seo.description);
  }, []);

  // Map & Cards interactive state
  const [activeRegionId, setActiveRegionId] = useState<string | null>('dubai');
  const [hoveredRegionId, setHoveredRegionId] = useState<string | null>(null);
  const [cameraFocus, setCameraFocus] = useState<'all' | 'uae' | 'oman'>('all');

  // Container 3D truck & cards state (20ft vs 40ft)
  const [selectedContainer, setSelectedContainer] = useState<'20ft' | '40ft'>('40ft');

  // FAQ accordion state
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  // Scroll refs for How It Works progress line & Oman fly-to trigger
  const stepsRef = useRef<HTMLDivElement | null>(null);
  const stepsInView = useInView(stepsRef, { once: true, amount: 0.35 });

  const handleSelectRegionFromMap = (regionId: string) => {
    setActiveRegionId(regionId);
    const el = document.getElementById(`emirate-${regionId}`);
    if (el) {
      el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
    }
  };

  const staggerParent = makeCoverageStagger(reducedMotion);
  const sectionReveal = makeCoverageReveal(reducedMotion, isCompact);

  const heroTitleWords = (
    isRtl
      ? 'نقل الحاويات 20 و40 قدم عبر جميع إمارات الدولة وسلطنة عُمان'.split(' ')
      : '20ft and 40ft Container Trucking Across the UAE and Oman'.split(' ')
  );

  const whatsappUrl = getWhatsAppUrl(
    isRtl
      ? 'مرحباً GMG TRANSPORT LLC، أرغب في الاستفسار عن نقل حاوية 20 أو 40 قدم داخل الإمارات أو إلى عُمان.'
      : 'Hello GMG TRANSPORT LLC, I would like a quote for 20ft / 40ft container trucking in the UAE or Oman.'
  );

  const ArrowDirIcon = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="bg-white text-[#10243A]">
      {/* =====================================================================
          HERO SECTION (Staggered word reveal, Count-up stats, Looping truck)
         ===================================================================== */}
      <section className="relative bg-[#10243A] text-white overflow-hidden">
        {/* Subtle desktop gradient ambience (disabled on mobile & reduced motion) */}
        {!reducedMotion && !isCompact && (
          <motion.div
            aria-hidden="true"
            animate={{ opacity: [0.32, 0.5, 0.32] }}
            transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute -top-24 right-0 w-[520px] h-[520px] rounded-full bg-radial from-[#D6A83E]/20 via-[#193555]/25 to-transparent blur-3xl"
          />
        )}

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-10 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              {isRtl ? 'نطاق التغطية' : 'Coverage'}
            </p>

            {/* English / Arabic RTL Switch */}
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
            {/* Single Semantic H1 with Staggered Word Reveal */}
            <h1 className="font-display font-bold text-3xl sm:text-5xl leading-[1.12] tracking-tight text-balance">
              {heroTitleWords.map((word, idx) => (
                <span key={`${word}-${idx}`} className="inline-block overflow-hidden align-bottom mr-[0.26em] last:mr-0">
                  <motion.span
                    initial={reducedMotion ? { y: 0, opacity: 1 } : { y: '100%', opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{
                      duration: reducedMotion ? 0 : 0.45,
                      delay: reducedMotion ? 0 : idx * 0.035,
                      ease: COVERAGE_EASE_OUT,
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
              transition={{ duration: reducedMotion ? 0 : 0.48, delay: 0.22, ease: COVERAGE_EASE_OUT }}
              className="text-slate-300 text-sm sm:text-base max-w-3xl leading-relaxed"
            >
              {isRtl
                ? 'خدمة تريلات ثقيلة لاستلام الحاويات من الموانئ والتوصيل للمصانع والمستودعات والرحلات العابرة للحدود. نغطي الإمارات السبع والمدن والموانئ العُمانية الرئيسية مع دعم المستندات الجمركية.'
                : 'Heavy-duty trailer service for port pickups, factory and warehouse deliveries, and cross-border runs. We cover all 7 emirates and major Omani cities and ports, with customs documentation support.'}
            </motion.p>

            {/* Primary CTAs */}
            <motion.div
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.45, delay: 0.3, ease: COVERAGE_EASE_OUT }}
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <CoverageCtaButton variant="gold" onClick={() => onNavigate('/quote')}>
                <span>{isRtl ? 'اطلب عرض سعر حاوية' : 'Get a Container Quote'}</span>
                <ArrowDirIcon className="w-4 h-4" />
              </CoverageCtaButton>

              <CoverageCtaButton variant="whatsapp" href={whatsappUrl} pulse>
                <MessageCircle className="w-4 h-4" />
                <span>{isRtl ? 'راسلنا عبر واتساب' : 'WhatsApp Us'}</span>
              </CoverageCtaButton>
            </motion.div>
          </div>

          {/* Stats Strip (Count-up numbers once in view) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-white/15 rounded-xl bg-[#0B192B]/80 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
            <CountUpStat endValue={7} label={isRtl ? 'إمارات مغطاة' : 'Emirates'} />
            <CountUpStat endValue={14} label={isRtl ? 'موانئ مخدومة' : 'Ports Served'} />
            <CountUpStat endValue={24} suffix="+" label={isRtl ? 'تريلات حاويات' : 'Container Trailers'} />
            <CountUpStat staticText="24/7" label={isRtl ? 'تشغيل ومتابعة' : 'Dispatch'} />
          </div>
        </div>

        {/* Looping Container Truck Along Highway Line */}
        <HeroContainerTruckTrack isRtl={isRtl} />
      </section>

      {/* =====================================================================
          INTERACTIVE 3D COVERAGE MAP (Lazy-loaded Three.js + 2D Fallback)
         ===================================================================== */}
      <section className="py-12 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
                {isRtl ? 'الخريطة التفاعلية ثلاثية الأبعاد' : 'Interactive 3D Network'}
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                {isRtl
                  ? 'استكشف موانئ وممرات الحاويات في الإمارات وعُمان'
                  : 'Explore UAE Emirates & Cross-Border Oman Ports'}
              </h2>
            </div>
            <p className="text-xs text-slate-600 max-w-md">
              {isRtl
                ? 'مرّر فوق بطاقات الإمارات أدناه لتحديد المنطقة على الخريطة، أو انقر على أي إمارة في الخريطة للانتقال إليها.'
                : 'Hover any emirate card below to elevate its region on the map, or click a 3D region to jump directly to its ports.'}
            </p>
          </div>

          <Lazy3DSceneWrapper
            fallback={
              <Coverage2DFallbackMap
                activeRegionId={activeRegionId}
                hoveredRegionId={hoveredRegionId}
                isRtl={isRtl}
                loading3DHint
                onSelectRegion={handleSelectRegionFromMap}
                onHoverRegion={setHoveredRegionId}
              />
            }
          >
            <Coverage3DMap
              activeRegionId={activeRegionId}
              hoveredRegionId={hoveredRegionId}
              cameraFocus={cameraFocus}
              isRtl={isRtl}
              onSelectRegion={handleSelectRegionFromMap}
              onHoverRegion={setHoveredRegionId}
              onChangeCameraFocus={setCameraFocus}
            />
          </Lazy3DSceneWrapper>
        </div>
      </section>

      {/* =====================================================================
          SECTION 1: UAE COVERAGE (All 7 Emirates, Port Crane Animation, 3D Tilt Cards)
         ===================================================================== */}
      <section className="py-12 bg-[#F2F5F8] border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="space-y-4"
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
                  {isRtl ? 'التغطية داخل الإمارات' : 'Section 1 · UAE Coverage'}
                </p>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                  {isRtl
                    ? 'تغطية شاملة لجميع إمارات الدولة السبع'
                    : 'Dedicated 20ft & 40ft Coverage Across All 7 Emirates'}
                </h2>
              </div>
              <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
                {isRtl ? '7 إمارات · موانئ ومناطق حرة' : '7 Emirates · Ports & Industrial Hubs'}
              </span>
            </div>

            {/* Port Gantry Crane Loading Animation */}
            <PortCraneLoaderSvg isRtl={isRtl} />
          </motion.div>

          {/* 7 Emirate Cards Grid */}
          <motion.div
            variants={staggerParent}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.1 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {EMIRATES_COVERAGE.map((emirate, idx) => {
              const isHighlighted = (hoveredRegionId || activeRegionId) === emirate.id;
              const areas = isRtl ? emirate.portsAndAreasAr : emirate.portsAndAreas;

              return (
                <motion.div
                  key={emirate.id}
                  id={`emirate-${emirate.id}`}
                  variants={sectionReveal}
                  className={idx === 6 ? 'md:col-span-2 lg:col-span-1' : ''}
                >
                  <Tilt3DCard
                    highlighted={isHighlighted}
                    onMouseEnter={() => setHoveredRegionId(emirate.id)}
                    onMouseLeave={() => setHoveredRegionId(null)}
                    onClick={() => setActiveRegionId(emirate.id)}
                    className="bg-white p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-3 relative z-20">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-[#D6A83E] shrink-0" />
                          <h3 className="font-display font-bold text-xl text-[#10243A]">
                            {isRtl ? emirate.nameAr : emirate.nameEn}
                          </h3>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </div>

                      <p className="text-sm text-slate-600 leading-relaxed">
                        {isRtl ? emirate.descriptionAr : emirate.descriptionEn}
                      </p>

                      {/* Ports & Key Areas as Animated Chips */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {areas.map((area, cIdx) => (
                          <motion.span
                            key={area}
                            initial={reducedMotion ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.85 }}
                            whileInView={{ opacity: 1, scale: 1 }}
                            viewport={{ once: true, amount: 0.2 }}
                            transition={
                              reducedMotion
                                ? { duration: 0 }
                                : { ...COVERAGE_SPRING, delay: Math.min(0.35, cIdx * 0.04) }
                            }
                            className="inline-block px-2.5 py-1 rounded-md bg-[#F2F5F8] border border-slate-200 text-xs font-medium text-[#10243A]"
                          >
                            {area}
                          </motion.span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 relative z-20">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigate('/book');
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-[#10243A] hover:text-[#D6A83E] transition-colors cursor-pointer"
                      >
                        <span>
                          {isRtl
                            ? `احجز شاحنة حاويات إلى ${emirate.nameAr}`
                            : `Book a container truck to ${emirate.nameEn}`}
                        </span>
                        <ArrowDirIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </Tilt3DCard>
                </motion.div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: OMAN COVERAGE (Route SVG draw, Crossings, Customs Checklist)
         ===================================================================== */}
      <section className="py-14 bg-[#10243A] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            onViewportEnter={() => setCameraFocus('oman')}
            className="space-y-3 max-w-3xl"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              {isRtl ? 'التغطية العابرة للحدود · سلطنة عُمان' : 'Section 2 · Oman Coverage'}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-white">
              {isRtl
                ? 'خدمة نقل الحاويات المنتظمة بين الإمارات وسلطنة عُمان'
                : 'Cross-Border UAE–Oman Container Trucking'}
            </h2>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              {isRtl
                ? 'خدمة نقل حاويات منتظمة عبر الحدود من الإمارات إلى سلطنة عُمان، مع دعم كامل لمعاملات التخليص الجمركي.'
                : 'Regular cross-border container service from the UAE to Oman, with customs paperwork support.'}
            </p>
          </motion.div>

          {/* Animated SVG UAE -> Oman Corridor */}
          <OmanRouteAnimator isRtl={isRtl} />

          {/* Destinations + Border Crossings + Cross-Border Documents */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Destinations with Estimated Transit Times */}
            <div className="lg:col-span-7 rounded-xl border border-white/15 bg-[#0B192B] p-6 space-y-4">
              <h3 className="font-display font-bold text-lg text-white">
                {isRtl ? 'الوجهات والموانئ العُمانية' : 'Destinations & Estimated Transit Times'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {OMAN_DESTINATIONS.map((dest) => (
                  <div
                    key={dest.id}
                    className="rounded-lg border border-white/10 bg-[#10243A] p-3.5 flex flex-col justify-between gap-1"
                  >
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="text-sm font-semibold text-white">
                        {isRtl ? dest.nameAr : dest.nameEn}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-[#F3D48B] tabular-nums">
                      {isRtl ? dest.transitTimeAr : dest.transitTimeEn}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Border Crossings + Cross-Border Documentation Notes */}
            <div className="lg:col-span-5 space-y-6">
              <div className="rounded-xl border border-white/15 bg-[#0B192B] p-6 space-y-3">
                <h3 className="font-display font-bold text-lg text-white">
                  {isRtl ? 'المنافذ الحدودية المعتمدة' : 'Border Crossings We Use'}
                </h3>
                <ul className="space-y-2 text-sm text-slate-200">
                  {OMAN_BORDER_CROSSINGS.map((b) => (
                    <li key={b.nameEn} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#D6A83E] shrink-0" />
                      <span>{isRtl ? b.nameAr : b.nameEn}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-white/15 bg-[#0B192B] p-6 space-y-3">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-[#D6A83E]" />
                  <h3 className="font-display font-bold text-lg text-white">
                    {isRtl ? 'المستندات ودعم التخليص الجمركي' : 'Cross-Border Customs Checklist'}
                  </h3>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {isRtl
                    ? 'نوفر تنسيق التخليص الحدودي ومتابعة المستندات المطلوبة:'
                    : 'Customs clearance coordination included. Required documents checklist:'}
                </p>
                <ul className="space-y-1.5 text-xs text-slate-200">
                  {OMAN_REQUIRED_DOCS.map((doc) => (
                    <li key={doc.nameEn} className="flex items-center gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{isRtl ? doc.nameAr : doc.nameEn}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: CONTAINER OPTIONS (2 Cards Only + Interactive 3D Truck)
         ===================================================================== */}
      <section className="py-14 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="flex flex-wrap items-end justify-between gap-4"
          >
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
                {isRtl ? 'خيارات الحاويات' : 'Section 3 · Container Options'}
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                {isRtl ? 'شاسيه حاويات 20 قدم و40 قدم فقط' : '20ft & 40ft Container Chassis Options'}
              </h2>
            </div>
            <p className="text-xs text-slate-600">
              {isRtl
                ? 'اختر حجم الحاوية لمعاينة طول المقطورة وفتح الأبواب الخلفية ثلاثياً'
                : 'Select 20ft or 40ft to resize the 3D container chassis and inspect specs.'}
            </p>
          </motion.div>

          {/* Interactive 3D Container Truck Model (Lazy-loaded) */}
          <Lazy3DSceneWrapper
            fallback={
              <ContainerTruck2DFallback
                selectedSize={selectedContainer}
                onToggleSize={setSelectedContainer}
                isRtl={isRtl}
                loading3DHint
              />
            }
          >
            <ContainerTruck3D
              selectedSize={selectedContainer}
              onToggleSize={setSelectedContainer}
              isRtl={isRtl}
            />
          </Lazy3DSceneWrapper>

          {/* Two Cards Only: 20ft Container & 40ft Container */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {CONTAINER_OPTIONS.map((opt) => {
              const isSelected = selectedContainer === opt.id;
              return (
                <Tilt3DCard
                  key={opt.id}
                  highlighted={isSelected}
                  onClick={() => setSelectedContainer(opt.id)}
                  className={`p-6 cursor-pointer ${
                    isSelected ? 'bg-[#F2F5F8]' : 'bg-white'
                  }`}
                >
                  <div className="space-y-5 relative z-20">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display font-bold text-2xl text-[#10243A]">
                          {isRtl ? opt.titleAr : opt.titleEn}
                        </h3>
                        <p className="text-sm text-slate-600 mt-1">
                          {isRtl ? opt.summaryAr : opt.summaryEn}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded text-xs font-mono font-bold ${
                          isSelected
                            ? 'bg-[#10243A] text-[#D6A83E]'
                            : 'bg-[#F2F5F8] text-slate-600'
                        }`}
                      >
                        {opt.id.toUpperCase()}
                      </span>
                    </div>

                    {/* Animated Container-on-Trailer Length & Capacity Bar */}
                    <ContainerSizePreviewSvg
                      size={opt.id}
                      isSelected={isSelected}
                      fillRatio={opt.fillRatio}
                      isRtl={isRtl}
                    />

                    {/* Specs List */}
                    <dl className="divide-y divide-slate-200 border-y border-slate-200 text-xs">
                      {opt.specs.map((sp) => (
                        <div key={sp.labelEn} className="py-2 flex items-center justify-between gap-3">
                          <dt className="text-slate-500 font-medium">
                            {isRtl ? sp.labelAr : sp.labelEn}
                          </dt>
                          <dd className="font-mono font-semibold text-[#10243A] tabular-nums">
                            {isRtl ? sp.valueAr : sp.valueEn}
                          </dd>
                        </div>
                      ))}
                    </dl>

                    {opt.highCubeNoteEn && (
                      <p className="text-xs font-medium text-[#10243A] bg-white border border-slate-200 rounded-md px-3 py-2">
                        {isRtl ? opt.highCubeNoteAr : opt.highCubeNoteEn}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <CoverageCtaButton
                        variant={isSelected ? 'navy' : 'gold'}
                        onClick={() => onNavigate('/book')}
                      >
                        <span>{isRtl ? 'احجز هذا الحجم' : 'Book this size'}</span>
                        <ArrowDirIcon className="w-4 h-4" />
                      </CoverageCtaButton>
                    </div>
                  </div>
                </Tilt3DCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: HOW IT WORKS (4 Steps with Scroll-Fill Progress Line)
         ===================================================================== */}
      <section className="py-14 bg-[#F2F5F8] border-y border-slate-200">
        <div ref={stepsRef} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              {isRtl ? 'آلية العمل' : 'Section 4 · How It Works'}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              {isRtl ? 'أربع خطوات واضحة لنقل حاويتك' : 'From Port Gate-Out to Final Delivery'}
            </h2>
          </div>

          <div className="relative">
            {/* Desktop connecting progress line filling on scroll */}
            <div
              aria-hidden="true"
              className="hidden lg:block absolute top-6 inset-x-10 h-0.5 bg-slate-300 overflow-hidden"
            >
              <motion.div
                initial={reducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                animate={stepsInView || reducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                transition={{ duration: reducedMotion ? 0 : 1.0, ease: COVERAGE_EASE_OUT }}
                style={{ transformOrigin: `${isRtl ? 'right' : 'left'} center` }}
                className="w-full h-full bg-[#D6A83E]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 relative z-10">
              {HOW_IT_WORKS_STEPS.map((st, idx) => (
                <motion.div
                  key={st.step}
                  initial={reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
                  animate={stepsInView || reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
                  transition={{
                    duration: reducedMotion ? 0 : COVERAGE_TIMING.reveal,
                    delay: reducedMotion ? 0 : idx * COVERAGE_TIMING.stagger,
                    ease: COVERAGE_EASE_OUT,
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <motion.div
                    initial={reducedMotion ? { scale: 1 } : { scale: 0.6 }}
                    animate={stepsInView || reducedMotion ? { scale: 1 } : { scale: 0.6 }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { ...COVERAGE_SPRING, delay: 0.12 + idx * 0.08 }
                    }
                    className="w-11 h-11 rounded-lg bg-[#10243A] text-[#D6A83E] font-mono font-bold text-sm flex items-center justify-center tabular-nums"
                  >
                    {st.step}
                  </motion.div>
                  <p className="text-sm font-semibold text-[#10243A] leading-snug">
                    {isRtl ? st.titleAr : st.titleEn}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 5: FAQ ACCORDION (Smooth Height Expand & Rotating Chevron)
         ===================================================================== */}
      <section className="py-14 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              {isRtl ? 'الأسئلة الشائعة' : 'Section 5 · FAQ'}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              {isRtl ? 'إجابات سريعة حول نقل الحاويات' : 'Container Trucking Questions Answered'}
            </h2>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
            {COVERAGE_FAQS.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={faq.qEn}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full min-h-[52px] px-5 py-4 flex items-center justify-between gap-4 text-start hover:bg-[#F2F5F8] transition-colors cursor-pointer"
                  >
                    <span className="font-display font-semibold text-sm sm:text-base text-[#10243A]">
                      {isRtl ? faq.qAr : faq.qEn}
                    </span>
                    <motion.span
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: reducedMotion ? 0 : 0.24, ease: COVERAGE_EASE_OUT }}
                      className="shrink-0 text-[#10243A]"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </motion.span>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        key="faq-body"
                        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        transition={{ duration: reducedMotion ? 0 : 0.26, ease: COVERAGE_EASE_OUT }}
                        className="overflow-hidden"
                      >
                        <p className="px-5 pb-4 text-sm text-slate-600 leading-relaxed">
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
          FINAL CTA BAND (WhatsApp button with soft periodic pulse)
         ===================================================================== */}
      <section className="py-12 bg-[#10243A] text-white border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-white text-balance">
              {isRtl
                ? 'تحتاج نقل حاوية؟ راسلنا الآن. غالباً نغطي مسارك بالكامل.'
                : 'Need a container moved? Message us. We probably cover your route.'}
            </h2>
            <p className="text-sm text-slate-300">
              {isRtl
                ? 'خدمة 20 و40 قدم بين جميع موانئ الإمارات وعُمان مع تسعير سريع.'
                : '20ft & 40ft container trucking across all UAE Emirates and Oman.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <CoverageCtaButton variant="whatsapp" href={whatsappUrl} pulse>
              <MessageCircle className="w-4 h-4" />
              <span>{isRtl ? 'تواصل عبر واتساب' : 'WhatsApp Us'}</span>
            </CoverageCtaButton>
            <CoverageCtaButton variant="gold" onClick={() => onNavigate('/book')}>
              <span>{isRtl ? 'احجز شاحنة الآن' : 'Book a Container Truck'}</span>
              <ArrowDirIcon className="w-4 h-4" />
            </CoverageCtaButton>
          </div>
        </div>
      </section>
    </div>
  );
}
