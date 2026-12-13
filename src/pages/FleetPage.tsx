import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Container,
  Globe,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { SafeImage } from '../components/SafeImage';
import { resolveSeoForPath } from '../lib/seoMeta';
import {
  FLEET_EASE_OUT,
  FLEET_FAQS,
  FLEET_HERO_STATS,
  FLEET_SAFETY_ITEMS,
  FLEET_SPECS_COMPARE,
  FLEET_SPRING,
  FLEET_TECH_ITEMS,
  FLEET_VEHICLES,
  makeFleetReveal,
  makeFleetStagger,
  type TruckHighlightTarget,
} from '../config/fleetConfig';
import {
  ContainerCouplingAttachSvg,
  FleetCountUpStat,
  FleetCtaButton,
  FleetSafetyCardItem,
  FleetSizeCompareVisualizer,
  FleetTiltCard,
  FleetTrackingMiniMap,
  HeroRoadTruckLoop,
} from '../components/fleet/FleetSvgVisuals';
import { FleetTruck2DFallback } from '../components/fleet/FleetTruck2DFallback';
import type { FleetCameraView } from '../components/fleet/FleetTruck3D';
import {
  Lazy3DSceneWrapper,
  createLazy3DComponent,
} from '../components/Lazy3DSceneWrapper';

const FleetTruck3D = createLazy3DComponent(() =>
  import('../components/fleet/FleetTruck3D').then((m) => m.FleetTruck3D)
);

export function FleetPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { getWhatsAppUrl, fleet, publicDrivers } = useSite();
  const reducedMotion = Boolean(useReducedMotion());
  const verifiedDrivers = publicDrivers.filter((d) => Boolean(d.photoUrl || d.licenseNumber));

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

  // Sync page <title> & <meta name="description"> for /fleet
  useEffect(() => {
    const seo = resolveSeoForPath('/fleet', window.location.origin);
    document.title = seo.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', seo.description);
  }, []);

  // 3D Truck + Specs Interactive State
  const [selectedSize, setSelectedSize] = useState<'20ft' | '40ft'>('40ft');
  const [exploded, setExploded] = useState(false);
  const [cameraView, setCameraView] = useState<FleetCameraView>('iso');
  const [userPinnedCamera, setUserPinnedCamera] = useState(false);
  const [highlightedPart, setHighlightedPart] = useState<TruckHighlightTarget | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const overviewRef = useRef<HTMLElement | null>(null);
  const specsRef = useRef<HTMLElement | null>(null);
  const truckStageRef = useRef<HTMLDivElement | null>(null);

  const overviewInView = useInView(overviewRef, { amount: 0.35 });
  const specsInView = useInView(specsRef, { amount: 0.35 });

  // Gentle scroll-linked camera presets unless the user explicitly picked a camera angle
  useEffect(() => {
    if (reducedMotion || userPinnedCamera) return;
    if (specsInView) {
      setCameraView('side');
    } else if (overviewInView) {
      setCameraView('iso');
    }
  }, [overviewInView, specsInView, reducedMotion, userPinnedCamera]);

  const handleManualCameraChange = (view: FleetCameraView) => {
    setUserPinnedCamera(true);
    setCameraView(view);
  };

  const handleSyncSizeFromCard = (size: '20ft' | '40ft', scrollToModel = false) => {
    setSelectedSize(size);
    if (scrollToModel && truckStageRef.current) {
      truckStageRef.current.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'center',
      });
    }
  };

  const availableUnits = fleet.filter((u) => u.status === 'Available').length;

  const staggerParent = makeFleetStagger(reducedMotion);
  const sectionReveal = makeFleetReveal(reducedMotion, isCompact);

  const heroTitleWords = (
    isRtl
      ? 'أسطول ثقيل حديث مخصص لنقل حاويات 20 و40 قدم'.split(' ')
      : 'A Modern Heavy Fleet Built for 20ft and 40ft Containers'.split(' ')
  );

  const whatsappUrl = getWhatsAppUrl(
    isRtl
      ? 'مرحباً GMG TRANSPORT LLC، أرغب في الاستفسار عن توفر شاحنة حاوية 20 أو 40 قدم داخل الإمارات أو إلى عُمان.'
      : 'Hello GMG TRANSPORT LLC, I would like to check availability for a 20ft or 40ft container truck in the UAE or Oman.'
  );

  const ArrowDirIcon = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="bg-white text-[#10243A]">
      {/* =====================================================================
          HERO SECTION (Word reveal, Count-up stats, 3D Truck, Road Loop)
         ===================================================================== */}
      <section
        ref={heroSectionRef}
        className="relative bg-[#10243A] text-white overflow-hidden"
      >
        {/* Subtle desktop gradient & port crane silhouette ambience */}
        {!reducedMotion && !isCompact && (
          <>
            <motion.div
              aria-hidden="true"
              animate={{ opacity: [0.28, 0.45, 0.28] }}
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
              <path d="M90 210V32M150 210V32M90 80L150 32M150 80L90 130" stroke="currentColor" strokeWidth="4" />
              <rect x="210" y="72" width="60" height="26" stroke="#D6A83E" strokeWidth="3" />
            </svg>
          </>
        )}

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-12 pb-10 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
                {isRtl ? 'أسطولنا' : 'Our Fleet'}
              </p>
              {fleet.length > 0 && (
                <span className="text-xs text-slate-300 border-s border-white/20 ps-3 tabular-nums">
                  {isRtl
                    ? `${availableUnits} شاحنات متاحة للتشغيل الآن`
                    : `${availableUnits} units active for dispatch`}
                </span>
              )}
            </div>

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
            {/* Single Semantic H1 with Staggered Word Reveal */}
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
                      ease: FLEET_EASE_OUT,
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
              transition={{ duration: reducedMotion ? 0 : 0.48, delay: 0.22, ease: FLEET_EASE_OUT }}
              className="text-slate-300 text-sm sm:text-base max-w-3xl leading-relaxed"
            >
              {isRtl
                ? 'أسطول من 10 شاحنات و15 مقطورة حاويات مقره دبي، جاهز لنقل الحاويات داخل الإمارات ورحلات إنزال الحاويات في ساحات موانئ عُمان فقط ثم العودة إلى الإمارات.'
                : 'Based in Dubai, UAE—our fleet of 10 trucks and 15 container trailers is GPS tracked and ready for UAE port pickups, factory deliveries, and cross-border Oman port-yard container drop-offs (grounding only, no beyond-port cargo handling).'}
            </motion.p>

            {/* Primary CTAs */}
            <motion.div
              initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.45, delay: 0.3, ease: FLEET_EASE_OUT }}
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <FleetCtaButton variant="gold" onClick={() => onNavigate('/quote')}>
                <span>{isRtl ? 'اطلب عرض سعر حاوية' : 'Get a Container Quote'}</span>
                <ArrowDirIcon className="w-4 h-4" />
              </FleetCtaButton>

              <FleetCtaButton variant="whatsapp" href={whatsappUrl} pulse>
                <MessageCircle className="w-4 h-4" />
                <span>{isRtl ? 'راسلنا عبر واتساب' : 'WhatsApp Us'}</span>
              </FleetCtaButton>
            </motion.div>
          </div>

          {/* 5-Metric Stats Bar (Count-up once on view) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 border border-white/15 rounded-xl bg-[#0B192B]/85 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
            {FLEET_HERO_STATS.map((stat) => (
              <FleetCountUpStat
                key={stat.id}
                endValue={stat.endValue}
                suffix={stat.suffix}
                staticText={stat.staticText}
                label={isRtl ? stat.labelAr : stat.labelEn}
              />
            ))}
          </div>

          {/* Interactive 3D Prime Mover & 20ft / 40ft Container Showcase */}
          <div ref={truckStageRef} className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
                  {isRtl ? 'استعراض الشاحنة ثلاثية الأبعاد' : 'Interactive 3D Container Truck'}
                </p>
                <p className="text-xs text-slate-300 mt-0.5">
                  {isRtl
                    ? 'اسحب للدوران أو مرر للتقريب، انقر على النقاط (+) لمعرفة المواصفات، أو بدّل بين 20 و40 قدم.'
                    : 'Drag to orbit, click (+) hotspots for component specs, switch 20ft / 40ft chassis, open rear doors, or explode view.'}
                </p>
              </div>
              {highlightedPart && (
                <button
                  type="button"
                  onClick={() => setHighlightedPart(null)}
                  className="text-xs text-[#F3D48B] underline cursor-pointer"
                >
                  {isRtl ? 'إلغاء التمييز' : `Highlighting: ${highlightedPart} (clear)`}
                </button>
              )}
            </div>

            <Lazy3DSceneWrapper
              fallback={
                <FleetTruck2DFallback
                  selectedSize={selectedSize}
                  onChangeSize={setSelectedSize}
                  exploded={exploded}
                  onToggleExploded={setExploded}
                  isRtl={isRtl}
                  loading3DHint
                />
              }
            >
              <FleetTruck3D
                selectedSize={selectedSize}
                onChangeSize={setSelectedSize}
                exploded={exploded}
                onToggleExploded={setExploded}
                cameraView={cameraView}
                onChangeCameraView={handleManualCameraChange}
                highlightedPart={highlightedPart}
                isRtl={isRtl}
              />
            </Lazy3DSceneWrapper>
          </div>
        </div>

        {/* Continuous Looping Prime Mover + Container along bottom road divider */}
        <HeroRoadTruckLoop isRtl={isRtl} />
      </section>

      {/* =====================================================================
          SECTION 1: FLEET OVERVIEW (3 Vehicle Cards + Coupling SVG Sequence)
         ===================================================================== */}
      <section ref={overviewRef} className="py-16 bg-[#F2F5F8] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="max-w-3xl space-y-2"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              {isRtl ? 'مكونات الأسطول' : 'Fleet Overview'}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              {isRtl
                ? 'رؤوس شاحنات ثقيلة ومقطورات 20 و40 قدم'
                : 'Prime Movers & 20ft / 40ft Container Trailers'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isRtl
                ? 'نركز حصراً على نقل الحاويات القياسية 20 قدم و40 قدم بكفاءة عالية ومعدات مخصصة للموانئ.'
                : 'Dedicated heavy tractor heads and skeletal container chassis built specifically for 20ft and 40ft ISO containers.'}
            </p>
          </motion.div>

          {/* Coupling & Port Crane Sequence Animation */}
          <ContainerCouplingAttachSvg isRtl={isRtl} />

          {/* Three Vehicle Cards with 3D Perspective Tilt + Staggered Reveal */}
          <motion.div
            variants={staggerParent}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            className="grid grid-cols-1 lg:grid-cols-3 gap-6"
          >
            {FLEET_VEHICLES.map((vehicle, idx) => {
              const isHighlightedCard =
                vehicle.containerSizeLink && vehicle.containerSizeLink === selectedSize;

              return (
                <motion.article
                  key={vehicle.id}
                  variants={sectionReveal}
                  className="h-full"
                >
                  <FleetTiltCard
                    highlighted={Boolean(isHighlightedCard)}
                    className="bg-white p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <motion.div
                          initial={reducedMotion ? { scale: 1 } : { scale: 0.4, opacity: 0 }}
                          whileInView={{ scale: 1, opacity: 1 }}
                          viewport={{ once: true, amount: 0.4 }}
                          transition={
                            reducedMotion
                              ? { duration: 0 }
                              : { ...FLEET_SPRING, delay: 0.08 + idx * 0.06 }
                          }
                          className="w-11 h-11 rounded-lg bg-[#10243A] text-[#D6A83E] flex items-center justify-center shrink-0"
                        >
                          {vehicle.id === 'prime-mover' ? (
                            <Truck className="w-5 h-5" />
                          ) : (
                            <Container className="w-5 h-5" />
                          )}
                        </motion.div>

                        <span className="text-[11px] font-mono font-semibold text-[#10243A] bg-[#F2F5F8] border border-slate-200 px-2.5 py-1 rounded">
                          {isRtl ? vehicle.badgeAr : vehicle.badgeEn}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="font-display font-bold text-xl text-[#10243A]">
                          {isRtl ? vehicle.titleAr : vehicle.titleEn}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                          {isRtl ? vehicle.subtitleAr : vehicle.subtitleEn}
                        </p>
                      </div>

                      {/* Key Technical Specs */}
                      <dl className="divide-y divide-slate-100 border-t border-b border-slate-100 text-xs">
                        {vehicle.specs.map((sp) => (
                          <div
                            key={sp.labelEn}
                            className="py-2 flex items-center justify-between gap-3"
                          >
                            <dt className="text-slate-500">
                              {isRtl ? sp.labelAr : sp.labelEn}
                            </dt>
                            <dd className="font-semibold text-[#10243A] text-end tabular-nums">
                              {isRtl ? sp.valueAr : sp.valueEn}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      {vehicle.bestForEn && (
                        <p className="text-xs font-medium text-[#10243A] bg-[#F2F5F8] border-s-2 border-[#D6A83E] px-3 py-2 rounded-e">
                          {isRtl ? vehicle.bestForAr : vehicle.bestForEn}
                        </p>
                      )}

                      {/* Features Checklist */}
                      <ul className="space-y-1.5 text-xs text-slate-600">
                        {(isRtl ? vehicle.featuresAr : vehicle.featuresEn).map((feat) => (
                          <li key={feat} className="flex items-center gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#D6A83E] shrink-0" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {vehicle.containerSizeLink ? (
                      <button
                        type="button"
                        onClick={() =>
                          handleSyncSizeFromCard(vehicle.containerSizeLink!, true)
                        }
                        className={`min-h-[42px] w-full px-4 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                          selectedSize === vehicle.containerSizeLink
                            ? 'bg-[#10243A] text-[#D6A83E] border-[#10243A]'
                            : 'bg-white text-[#10243A] border-slate-300 hover:bg-[#F2F5F8]'
                        }`}
                      >
                        {isRtl
                          ? `معاينة ${vehicle.containerSizeLink} في النموذج ثلاثي الأبعاد`
                          : `Inspect ${vehicle.containerSizeLink.toUpperCase()} Setup in 3D`}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigate('/book')}
                        className="min-h-[42px] w-full px-4 py-2 rounded-md text-xs font-semibold bg-[#10243A] text-white hover:bg-[#193555] transition-colors cursor-pointer"
                      >
                        {isRtl ? 'احجز وحدة جر ثقيلة' : 'Book a Prime Mover'}
                      </button>
                    )}
                  </FleetTiltCard>
                </motion.article>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 2: SPECIFICATIONS TABLE (20ft vs 40ft + 3D Row Highlighting)
         ===================================================================== */}
      <section ref={specsRef} className="py-16 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="flex flex-wrap items-end justify-between gap-4"
          >
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
                {isRtl ? 'المواصفات الفنية' : 'Technical Specifications'}
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                {isRtl
                  ? 'مقارنة مواصفات مقطورات 20 قدم و40 قدم'
                  : '20ft vs 40ft Container Trailer Comparison'}
              </h2>
              <p className="text-sm text-slate-600">
                {isRtl
                  ? 'مرر فوق أي صف في الجدول لتحديد الجزء المطابق في الشاحنة ثلاثية الأبعاد.'
                  : 'Hover or focus any specification row to highlight its matching assembly on the 3D truck above.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                truckStageRef.current?.scrollIntoView({
                  behavior: reducedMotion ? 'auto' : 'smooth',
                  block: 'center',
                })
              }
              className="min-h-[40px] px-3.5 py-2 rounded-md border border-slate-300 text-xs font-semibold text-[#10243A] hover:bg-[#F2F5F8] cursor-pointer"
            >
              {isRtl ? 'العودة إلى نموذج 3D' : 'Jump to 3D Truck'}
            </button>
          </motion.div>

          {/* Animated 20ft / 40ft Length Stretch & Payload Visualizer */}
          <FleetSizeCompareVisualizer
            size={selectedSize}
            onToggleSize={(sz) => handleSyncSizeFromCard(sz, false)}
            isRtl={isRtl}
          />

          {/* Comparison Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-start border-collapse text-sm">
              <thead>
                <tr className="bg-[#10243A] text-white text-xs uppercase tracking-wider">
                  <th className="py-3.5 px-4 sm:px-6 text-start font-semibold">
                    {isRtl ? 'المواصفة' : 'Specification'}
                  </th>
                  <th
                    className={`py-3.5 px-4 sm:px-6 text-start font-semibold ${
                      selectedSize === '20ft' ? 'text-[#D6A83E]' : 'text-slate-200'
                    }`}
                  >
                    {isRtl ? 'مقطورة 20 قدم' : '20ft Container Trailer'}
                  </th>
                  <th
                    className={`py-3.5 px-4 sm:px-6 text-start font-semibold ${
                      selectedSize === '40ft' ? 'text-[#D6A83E]' : 'text-slate-200'
                    }`}
                  >
                    {isRtl ? 'مقطورة 40 قدم / HC' : '40ft Container Trailer'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {FLEET_SPECS_COMPARE.map((row, idx) => {
                  const isRowActive = highlightedPart === row.highlightPart;
                  return (
                    <motion.tr
                      key={row.id}
                      tabIndex={0}
                      initial={reducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.25 }}
                      transition={{
                        duration: reducedMotion ? 0 : 0.35,
                        delay: reducedMotion ? 0 : idx * 0.05,
                        ease: FLEET_EASE_OUT,
                      }}
                      onMouseEnter={() => setHighlightedPart(row.highlightPart)}
                      onMouseLeave={() => setHighlightedPart(null)}
                      onFocus={() => setHighlightedPart(row.highlightPart)}
                      onBlur={() => setHighlightedPart(null)}
                      className={`transition-colors outline-none ${
                        isRowActive ? 'bg-[#F2F5F8]' : 'hover:bg-[#F2F5F8]/70'
                      }`}
                    >
                      <td className="py-4 px-4 sm:px-6 font-semibold text-[#10243A]">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isRowActive ? 'bg-[#D6A83E]' : 'bg-slate-300'
                            }`}
                          />
                          <span>{isRtl ? row.specAr : row.specEn}</span>
                        </div>
                      </td>
                      <td
                        className={`py-4 px-4 sm:px-6 tabular-nums ${
                          selectedSize === '20ft'
                            ? 'font-semibold text-[#10243A]'
                            : 'text-slate-600'
                        }`}
                      >
                        {isRtl ? row.val20Ar : row.val20En}
                      </td>
                      <td
                        className={`py-4 px-4 sm:px-6 tabular-nums ${
                          selectedSize === '40ft'
                            ? 'font-semibold text-[#10243A]'
                            : 'text-slate-600'
                        }`}
                      >
                        {isRtl ? row.val40Ar : row.val40En}
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: SAFETY, COMPLIANCE AND MAINTENANCE
         ===================================================================== */}
      <section className="py-16 bg-[#F2F5F8] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="max-w-3xl space-y-2"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isRtl ? 'السلامة والامتثال والصيانة' : 'Safety, Compliance & Maintenance'}
              </span>
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              {isRtl
                ? 'معايير صارمة للصيانة وتصاريح الموانئ والحدود'
                : 'Built for Port Gate Standards & Cross-Border Compliance'}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isRtl
                ? 'تخضع كل وحدة جر ومقطورة لصيانة مجدولة وفحوصات ما قبل الرحلة لضمان سلامة شحنتك.'
                : 'Every tractor head and container trailer follows preventive servicing schedules, regulatory checks, and full insurance protection.'}
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {FLEET_SAFETY_ITEMS.map((item, idx) => (
              <FleetSafetyCardItem
                key={item.id}
                index={idx}
                title={isRtl ? item.titleAr : item.titleEn}
                detail={isRtl ? item.detailAr : item.detailEn}
              />
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: TECHNOLOGY AND TRACKING
         ===================================================================== */}
      <section className="py-16 bg-[#10243A] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="max-w-3xl space-y-2"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E] inline-flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5" />
              <span>{isRtl ? 'التقنية والتتبع المباشر' : 'Technology & Tracking'}</span>
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl">
              {isRtl
                ? 'رؤية كاملة لكل رحلة حاوية من الميناء حتى المستودع'
                : 'Real-Time Fleet Visibility from Port Gate to Drop-Off'}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {isRtl
                ? 'تتبع GPS مباشر، مراقبة المسار، إشعارات حالة التوصيل، وإثبات تسليم رقمي (e-POD) فور التفريغ.'
                : 'Live GPS tracking, continuous route monitoring, milestone delivery notifications, and instant digital Proof of Delivery (e-POD).'}
            </p>
          </motion.div>

          {/* Animated Tracking Mini-Map & Telemetry Card */}
          <FleetTrackingMiniMap isRtl={isRtl} />

          {/* 4 Technology Capabilities */}
          <motion.div
            variants={staggerParent}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
          >
            {FLEET_TECH_ITEMS.map((tech) => (
              <motion.div
                key={tech.id}
                variants={sectionReveal}
                className="rounded-xl border border-white/15 bg-[#0B192B] p-5 space-y-2"
              >
                <h3 className="font-display font-semibold text-base text-[#D6A83E]">
                  {isRtl ? tech.titleAr : tech.titleEn}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {isRtl ? tech.descAr : tech.descEn}
                </p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 5: WHERE OUR FLEET OPERATES
         ===================================================================== */}
      <section className="py-14 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="rounded-xl border border-slate-200 bg-[#F2F5F8] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
          >
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E] inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>{isRtl ? 'نطاق التشغيل' : 'Where Our Fleet Operates'}</span>
              </p>
              <h2 className="font-display font-bold text-2xl text-[#10243A]">
                {isRtl
                  ? 'انطلاق يومي من دبي وجبل علي إلى الإمارات السبع وسلطنة عُمان'
                  : 'Dispatched Daily from Dubai & Jebel Ali Across All 7 Emirates & Oman'}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isRtl
                  ? 'يتمركز أسطولنا بالقرب من ميناء جبل علي والمناطق اللوجستية في دبي لتنفيذ رحلات يومية إلى أبوظبي والشارقة وعجمان وأم القيوين ورأس الخيمة والفجيرة وجميع الموانئ والمدن العُمانية.'
                  : 'Based near Dubai and Jebel Ali Port, our 20ft and 40ft trailers run daily port shuttles and highway corridors across all 7 UAE Emirates and major Omani ports and industrial cities.'}
              </p>
            </div>

            <div className="shrink-0">
              <FleetCtaButton variant="navy" onClick={() => onNavigate('/coverage')}>
                <span>{isRtl ? 'استكشف مناطق التغطية' : 'Explore Coverage Areas'}</span>
                <ArrowDirIcon className="w-4 h-4" />
              </FleetCtaButton>
            </div>
          </motion.div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 5B: VERIFIED FLEET DRIVERS
         ===================================================================== */}
      {verifiedDrivers.length > 0 && (
        <section id="drivers" className="py-16 bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
                  {isRtl ? 'السائقون المعتمدون' : 'Verified Fleet Drivers'}
                </p>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                  {isRtl ? 'سائقو أسطول GMG TRANSPORT' : 'Our Licensed Container Truck Drivers'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/about#drivers')}
                className="text-sm font-semibold text-[#10243A] hover:text-[#B68924] transition-colors cursor-pointer"
              >
                {isRtl ? 'عرض جميع السائقين ←' : 'View Driver Roster →'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {verifiedDrivers.map((drv) => {
                const rawDigits = (drv.phone || '').replace(/\D/g, '');
                const telHref = rawDigits
                  ? rawDigits.startsWith('971')
                    ? `tel:+${rawDigits}`
                    : `tel:+971${rawDigits.replace(/^0+/, '')}`
                  : undefined;

                return (
                  <article
                    key={drv.id}
                    className="group rounded-xl border border-slate-200 bg-white overflow-hidden hover:border-[#D6A83E] transition-colors"
                  >
                    <div className="aspect-square w-full bg-slate-100 overflow-hidden">
                      {drv.photoUrl && (
                        <SafeImage
                          src={drv.photoUrl}
                          alt={`${drv.nameEn} - GMG Transport LLC Driver`}
                          loading="eager"
                          className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                        />
                      )}
                    </div>
                    <div className="p-4 space-y-2.5">
                      <h3 className="font-display font-bold text-lg text-[#10243A]">
                        {isRtl ? drv.nameAr : drv.nameEn}
                      </h3>
                      {(drv.licenseNumber || drv.phone) ? (
                        <dl className="divide-y divide-slate-100 border-t border-slate-100 text-xs">
                          {drv.licenseNumber && (
                            <div className="py-1.5 flex items-center justify-between gap-2">
                              <dt className="text-slate-500 font-medium">
                                {isRtl ? 'رقم الرخصة' : 'License No.'}
                              </dt>
                              <dd className="font-mono font-bold text-[#10243A] tabular-nums">
                                {drv.licenseNumber}
                              </dd>
                            </div>
                          )}
                          {drv.phone && (
                            <div className="py-1.5 flex items-center justify-between gap-2">
                              <dt className="text-slate-500 font-medium inline-flex items-center gap-1">
                                <Phone className="w-3 h-3 text-[#D6A83E]" />
                                <span>{isRtl ? 'الهاتف' : 'Phone'}</span>
                              </dt>
                              <dd className="font-mono font-bold text-[#10243A] tabular-nums">
                                {telHref ? (
                                  <a href={telHref} className="hover:text-[#B68924] transition-colors">
                                    {drv.phone}
                                  </a>
                                ) : (
                                  drv.phone
                                )}
                              </dd>
                            </div>
                          )}
                        </dl>
                      ) : (
                        <p className="text-xs text-slate-500 border-t border-slate-100 pt-2">
                          {isRtl ? 'بانتظار تحديث بيانات الرخصة والهاتف' : 'License & phone details pending'}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* =====================================================================
          SECTION 6: FLEET FAQ ACCORDION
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
                ? 'أسئلة متكررة حول أسطول الحاويات'
                : 'Frequently Asked Questions About Our Fleet'}
            </h2>
          </motion.div>

          <div className="space-y-3">
            {FLEET_FAQS.map((faq, idx) => {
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
                        transition={{ duration: reducedMotion ? 0 : 0.26, ease: FLEET_EASE_OUT }}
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
                ? 'هل تحتاج إلى شاحنة ثقيلة لحاويتك؟'
                : 'Need a heavy truck for your container?'}
            </h2>
            <p className="text-sm sm:text-base text-slate-300">
              {isRtl
                ? 'راسلنا الآن وسنؤكد لك التوفر الفوري والأسعار.'
                : 'Message us and we will confirm availability.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <FleetCtaButton variant="whatsapp" href={whatsappUrl} pulse>
              <MessageCircle className="w-4 h-4" />
              <span>{isRtl ? 'تواصل واتساب الآن' : 'WhatsApp Us'}</span>
            </FleetCtaButton>

            <FleetCtaButton variant="gold" onClick={() => onNavigate('/book')}>
              <span>{isRtl ? 'احجز شاحنة حاوية' : 'Book a Container Truck'}</span>
              <ArrowDirIcon className="w-4 h-4" />
            </FleetCtaButton>
          </div>
        </div>
      </section>
    </div>
  );
}
