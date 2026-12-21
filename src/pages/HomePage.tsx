import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  CheckCircle2,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { SafeImage } from '../components/SafeImage';
import { TrackMyBooking } from '../components/TrackMyBooking';
import { HeroStory } from '../components/HeroStory';
import { TurnstileWidget, resetTurnstileWidgets } from '../components/TurnstileWidget';
import { fetchJsonWithRetry } from '../lib/http';
import { cleanRepeatedSurname } from '../lib/autoReplyGuard';
import { EFFECTS_CONFIG } from '../config/effectsConfig';
import {
  emitHoverPreview,
  isFinePointerDesktop,
  prefersReducedMotion,
  safeStartViewTransition,
} from '../components/MotionShell';
import {
  ConstellationCanvas,
  GlitchMedia,
  HeroWebGL,
  HoverVideoCard,
  LottieDispatchIcon,
  MorphingLiquidBlob,
  PointerFollowText,
  PourScrollWaveTransition,
  RippleMedia,
  ScrollFollowTextBand,
  ScrollScrubCanvas,
  ScrollSvgCorridorLine,
  ShatterGlassMedia,
  VideoMaskedDisplay,
  WebGLAuroraBg,
  handleCardTiltLeave,
  handleCardTiltMove,
  handleMagneticLeave,
  handleMagneticMove,
  triggerButtonRipple,
  triggerGlobalGlassShatter,
} from '../components/ImmersiveVisuals';

gsap.registerPlugin(ScrollTrigger);

function AnimatedCounter({ target, suffix = '' }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setVal(target);
      return;
    }
    let frame = 0;
    const totalFrames = 26;
    const timer = window.setInterval(() => {
      frame += 1;
      const progress = Math.min(1, frame / totalFrames);
      setVal(Math.round(target * progress));
      if (frame >= totalFrames) window.clearInterval(timer);
    }, 22);
    return () => window.clearInterval(timer);
  }, [target]);

  return (
    <span className="tabular-nums">
      {val}
      {suffix}
    </span>
  );
}

function ScrambleText({ text }: { text: string }) {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    if (!EFFECTS_CONFIG.textScramble || prefersReducedMotion()) {
      setDisplay(text);
      return;
    }
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let iteration = 0;
    const id = window.setInterval(() => {
      setDisplay(
        text
          .split('')
          .map((ch, idx) => {
            if (ch === ' ' || ch === '·' || idx < iteration) return text[idx];
            return chars[Math.floor(Math.random() * chars.length)];
          })
          .join(''),
      );
      iteration += 1.5;
      if (iteration >= text.length) {
        setDisplay(text);
        window.clearInterval(id);
      }
    }, 26);
    return () => window.clearInterval(id);
  }, [text]);

  return <span>{display}</span>;
}

const HOME_SERVICES = [
  {
    num: '01',
    mode: 'container',
    mediaKind: 'hover-video' as const,
    title: '40ft & 20ft Container Transportation',
    desc: 'Dedicated skeletal and flatbed container haulage from port terminals to warehouses and industrial zones across the UAE.',
    span: 'md:col-span-2',
    image: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
    video: '/assets/videos/port-terminal.mp4',
    spec: '20ft / 40ft High-Cube · Skeletal Chassis',
  },
  {
    num: '02',
    mode: 'container',
    mediaKind: 'glitch' as const,
    title: 'Port-to-Warehouse Haulage',
    desc: 'Coordinated pickup from Jebel Ali Port, Port Rashid, Khalifa Port (KIZAD), and Fujairah to inland storage facilities.',
    span: 'md:col-span-1',
    image: '/src/assets/images/hero_dubai_container_truck_1795545269245.jpg',
    spec: 'Scheduled Terminal Gate Appointments',
  },
  {
    num: '03',
    mode: 'container',
    mediaKind: 'shatter' as const,
    title: 'Empty Container Shifting',
    desc: 'Rapid empty container repositioning between yards, depots, and shipping line terminals with disciplined turnaround.',
    span: 'md:col-span-1',
    image: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
    spec: 'Depot & Yard Turnaround',
  },
  {
    num: '04',
    mode: 'flatbed',
    mediaKind: 'hover-video' as const,
    title: 'Flatbed & Industrial Material Transport',
    desc: 'Heavy-duty flatbed trailers configured for steel coils, construction equipment, palletized commercial cargo, and industrial loads.',
    span: 'md:col-span-2',
    image: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg',
    video: '/assets/videos/corridor-transit.mp4',
    spec: 'Open-Deck Flatbed · Industrial Lashing',
  },
];

const WORKFLOW_STAGES = [
  {
    step: '01',
    title: 'Port Gate & Documentation Clearance',
    summary:
      'Bookings are matched with terminal slot windows at Jebel Ali, Khalifa Port (KIZAD), Port Rashid, or Fujairah to prevent gate delays.',
    detail: 'Customs gate pass verification · Container seal inspection · Scheduled berth pickup',
    image: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
  },
  {
    step: '02',
    title: 'Dedicated Prime Mover & Chassis Dispatch',
    summary:
      'Our UAE dispatchers assign a verified driver with the exact 20ft skeletal, 40ft container, or heavy flatbed configuration required.',
    detail: 'GPS-coordinated prime movers · Direct driver confirmation · Route optimization',
    image: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
  },
  {
    step: '03',
    title: 'Live Trip Milestones & Photographic POD',
    summary:
      'Every milestone—Assigned, Reached Pickup, Loaded, In Transit, and Delivered—is logged with timestamped Proof of Delivery photos.',
    detail: 'Public booking tracker · Automatic email status updates · VAT-aligned invoicing',
    image: '/src/assets/images/about_warehouse_logistics_1795545270625.jpg',
  },
];

const SHOWCASE_GALLERY = [
  {
    id: 'jebel-ali',
    category: 'Container',
    title: 'Jebel Ali Terminal Operations',
    corridor: 'Jebel Ali · Al Quoz · DIP',
    summary: 'Daily import & export container turnarounds linking berth gates directly to Dubai commercial warehouses.',
    image: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
  },
  {
    id: 'kizad-corridor',
    category: 'Container',
    title: 'Abu Dhabi & KIZAD Linehaul',
    corridor: 'Khalifa Port · Mussafah · ICAD',
    summary: '40ft high-cube and 20ft heavy-weight container corridors supporting capital industrial manufacturing.',
    image: '/src/assets/images/hero_dubai_container_truck_1795545269245.jpg',
  },
  {
    id: 'chassis-fleet',
    category: 'Container',
    title: 'Skeletal & Empty Shifting Fleet',
    corridor: 'Dubai · Sharjah · Ajman',
    summary: 'Container chassis maintained on preventative UAE service schedules for predictable turnaround.',
    image: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
  },
  {
    id: 'flatbed-heavy',
    category: 'Flatbed',
    title: 'Flatbed Steel & Project Cargo',
    corridor: 'Mussafah · DIC · Ras Al Khaimah',
    summary: 'Heavy flatbed haulage engineered for steel, palletized machinery, and construction infrastructure.',
    image: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg',
  },
  {
    id: 'warehouse-dock',
    category: 'Flatbed',
    title: 'Cross-Emirate Warehouse Distribution',
    corridor: 'All 7 Emirates · Fujairah · UAQ',
    summary: 'Coordinated dock scheduling and photographic Proof of Delivery across regional distribution centers.',
    image: '/src/assets/images/about_warehouse_logistics_1795545270625.jpg',
  },
];

const MAGNETIC_HUBS = [
  { name: 'Jebel Ali Port', region: 'Dubai Maritime Berth Gates', image: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg' },
  { name: 'Khalifa Port KIZAD', region: 'Abu Dhabi Industrial Hub', image: '/src/assets/images/hero_dubai_container_truck_1795545269245.jpg' },
  { name: 'Mussafah ICAD', region: 'Heavy Flatbed & Steel Zone', image: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg' },
  { name: 'Dubai Industrial City', region: 'Warehouse & Distribution', image: '/src/assets/images/about_warehouse_logistics_1795545270625.jpg' },
];

const MARQUEE_CORRIDORS = [
  'JEBEL ALI PORT',
  'KHALIFA PORT KIZAD',
  'MUSSAFAH INDUSTRIAL',
  'PORT RASHID',
  'DUBAI INDUSTRIAL CITY',
  'FUJAIRAH TERMINALS',
  'SHARJAH INDUSTRIAL',
  'RAS AL KHAIMAH',
];

const UAE_LOCATIONS = [
  'Dubai',
  'Jebel Ali',
  'Abu Dhabi',
  'KIZAD',
  'Mussafah',
  'Sharjah',
  'Ajman',
  'Ras Al Khaimah',
  'Fujairah',
  'Umm Al Quwain',
];

const TESTIMONIALS = [
  {
    quote:
      'Consistent Jebel Ali port clearance coordination and punctual offloading at our Al Quoz distribution facility. Having booking references and delivery proof in one portal simplified our import workflow.',
    author: 'Tariq Al Mansoori',
    role: 'Import & Distribution Operations · Dubai Free Zone Trading Partner',
  },
  {
    quote:
      'Reliable flatbed and 40ft container runs between Mussafah and Dubai Industrial City with clear rate quotations and responsive dispatch communication.',
    author: 'Sandeep Nair',
    role: 'Industrial Supply Logistics · Abu Dhabi & Dubai Corridor Client',
  },
  {
    quote:
      'Automatic status emails when our trucks enter KIZAD and depart with cargo mean our warehouse team never has to chase driver updates.',
    author: 'Nadia Al Hashimi',
    role: 'Supply Chain Coordinator · UAE Manufacturing Group',
  },
];

export function HomePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { fleet, content, getWhatsAppUrl } = useSite();
  const availableCount = fleet.filter((u) => u.status === 'Available').length;
  const totalFleetCount = fleet.length || 10;

  const pageRef = useRef<HTMLDivElement | null>(null);
  const storyPinRef = useRef<HTMLDivElement | null>(null);
  const expandVideoRef = useRef<HTMLDivElement | null>(null);
  const horizWrapRef = useRef<HTMLDivElement | null>(null);
  const horizTrackRef = useRef<HTMLDivElement | null>(null);

  const [bentoMode, setBentoMode] = useState<'container' | 'flatbed'>('container');
  const [activeStage, setActiveStage] = useState<number>(0);
  const [storyProgress, setStoryProgress] = useState<number>(0.15);
  const [galleryFilter, setGalleryFilter] = useState<'All' | 'Container' | 'Flatbed'>('All');
  const [testimonialsReady, setTestimonialsReady] = useState<boolean>(false);

  const [qName, setQName] = useState('');
  const [qEmail, setQEmail] = useState('');
  const [qPhone, setQPhone] = useState('');
  const [qCompany, setQCompany] = useState('');
  const [qMessage, setQMessage] = useState('');
  const [qTurnstileToken, setQTurnstileToken] = useState('');
  const [qSubmitting, setQSubmitting] = useState(false);
  const [qError, setQError] = useState('');
  const [qSuccess, setQSuccess] = useState('');

  const filteredGallery = useMemo(() => {
    if (galleryFilter === 'All') return SHOWCASE_GALLERY;
    return SHOWCASE_GALLERY.filter((item) => item.category === galleryFilter);
  }, [galleryFilter]);

  const orderedServices = useMemo(() => {
    if (bentoMode === 'container') return HOME_SERVICES;
    return [...HOME_SERVICES].sort((a, b) => (a.mode === 'flatbed' ? -1 : b.mode === 'flatbed' ? 1 : 0));
  }, [bentoMode]);

  useEffect(() => {
    if (!EFFECTS_CONFIG.skeletonLoaders || prefersReducedMotion()) {
      setTestimonialsReady(true);
      return;
    }
    const t = window.setTimeout(() => setTestimonialsReady(true), 360);
    return () => window.clearTimeout(t);
  }, []);

  // GSAP ScrollTrigger Choreography
  useEffect(() => {
    if (prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      if (EFFECTS_CONFIG.splitTextHero) {
        gsap.from('.gmg-hero-word', {
          y: 34,
          opacity: 0,
          duration: 0.55,
          stagger: 0.045,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        });
      }

      if (EFFECTS_CONFIG.scrollReveals) {
        gsap.utils.toArray<HTMLElement>('.gmg-reveal').forEach((el) => {
          gsap.from(el, {
            y: 28,
            opacity: 0,
            scale: 0.98,
            duration: 0.52,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: el,
              start: 'top 86%',
              once: true,
            },
          });
        });
      }

      // Section clip-path wipe reveal
      if (EFFECTS_CONFIG.sectionClipReveals) {
        gsap.utils.toArray<HTMLElement>('.gmg-clip-wipe').forEach((el) => {
          gsap.from(el, {
            clipPath: 'inset(6% 4% 6% 4% round 18px)',
            duration: 0.65,
            ease: 'power3.out',
            clearProps: 'clip-path',
            scrollTrigger: {
              trigger: el,
              start: 'top 84%',
              once: true,
            },
          });
        });
      }

      // Pour-scroll liquid top-down wipe reveal
      if (EFFECTS_CONFIG.pourScroll) {
        gsap.utils.toArray<HTMLElement>('.gmg-pour-reveal').forEach((el) => {
          gsap.fromTo(
            el,
            { clipPath: 'inset(0% 0% 100% 0%)', opacity: 0.35, y: -16 },
            {
              clipPath: 'inset(0% 0% 0% 0%)',
              opacity: 1,
              y: 0,
              duration: 0.85,
              ease: 'power2.out',
              clearProps: 'clip-path,transform,opacity',
              scrollTrigger: {
                trigger: el,
                start: 'top 86%',
                once: true,
              },
            },
          );
        });
      }

      // Image zoom-out on scroll
      if (EFFECTS_CONFIG.scrollImageZoomOut) {
        gsap.utils.toArray<HTMLElement>('.gmg-zoom-out-frame img').forEach((img) => {
          gsap.fromTo(
            img,
            { scale: 1.13 },
            {
              scale: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: img,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 0.6,
              },
            },
          );
        });
      }

      // Desktop pinned scroll-scrubbed storytelling + canvas + SVG route progress
      if (EFFECTS_CONFIG.pinnedStorytelling && storyPinRef.current && isFinePointerDesktop()) {
        ScrollTrigger.create({
          trigger: storyPinRef.current,
          start: 'top top+=72',
          end: '+=1350',
          pin: true,
          scrub: true,
          onUpdate: (self) => {
            setStoryProgress(self.progress);
            const idx = Math.min(2, Math.floor(self.progress * 3));
            setActiveStage(idx);
          },
        });
      }

      // Expanding Video Section on Scroll
      if (EFFECTS_CONFIG.expandingVideoSection && expandVideoRef.current && isFinePointerDesktop()) {
        gsap.fromTo(
          expandVideoRef.current,
          { scale: 0.78, clipPath: 'inset(6% 12% 6% 12% round 20px)' },
          {
            scale: 1,
            clipPath: 'inset(0% 0% 0% 0% round 16px)',
            ease: 'none',
            scrollTrigger: {
              trigger: expandVideoRef.current,
              start: 'top 85%',
              end: 'top 20%',
              scrub: 0.7,
            },
          },
        );
      }
    }, pageRef);

    return () => ctx.revert();
  }, []);

  // Desktop vertical-scroll-driven horizontal showcase + scroll-velocity skew
  useEffect(() => {
    if (!EFFECTS_CONFIG.horizontalShowcase || prefersReducedMotion() || !isFinePointerDesktop()) {
      return;
    }
    const wrap = horizWrapRef.current;
    const track = horizTrackRef.current;
    if (!wrap || !track) return;

    const ctx = gsap.context(() => {
      const scrollDistance = Math.max(0, track.scrollWidth - wrap.clientWidth + 48);
      if (scrollDistance <= 40) return;

      const skewSetter = EFFECTS_CONFIG.velocitySkewGallery
        ? gsap.quickTo('.gmg-skew-card', 'skewX', { duration: 0.35, ease: 'power3.out' })
        : null;

      gsap.to(track, {
        x: -scrollDistance,
        ease: 'none',
        scrollTrigger: {
          trigger: wrap,
          start: 'top top+=72',
          end: () => `+=${scrollDistance}`,
          pin: true,
          scrub: 0.8,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            if (!skewSetter) return;
            const raw = self.getVelocity() / -360;
            const clamped = Math.max(-4.5, Math.min(4.5, raw));
            skewSetter(clamped);
          },
          onLeave: () => skewSetter?.(0),
          onLeaveBack: () => skewSetter?.(0),
        },
      });
    }, wrap);

    return () => ctx.revert();
  }, [filteredGallery.length]);

  const handleFilterChange = (nextFilter: 'All' | 'Container' | 'Flatbed') => {
    safeStartViewTransition(() => setGalleryFilter(nextFilter));
  };

  const handleQuickEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQError('');
    setQSuccess('');
    setQSubmitting(true);
    try {
      const cleanedName = cleanRepeatedSurname(qName) || qName.trim();
      const submissionId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `sub-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const { res, data } = await fetchJsonWithRetry<{ error?: string }>('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enquiryType: 'Contact Enquiry',
          name: cleanedName,
          email: qEmail.trim(),
          phone: qPhone.trim(),
          companyName: qCompany.trim(),
          message: qMessage.trim(),
          submissionId,
          cfTurnstileToken: qTurnstileToken,
        }),
      });
      if (!res.ok) {
        setQError(data?.error || 'Could not submit enquiry. Please verify your details.');
        resetTurnstileWidgets();
        setQTurnstileToken('');
        return;
      }
      setQSuccess('Dispatch request received. Our UAE operations team will contact you shortly.');
      setQName('');
      setQEmail('');
      setQPhone('');
      setQCompany('');
      setQMessage('');
      setQTurnstileToken('');
      resetTurnstileWidgets();
    } catch (err: any) {
      const rawMsg = typeof err?.message === 'string' ? err.message.trim() : '';
      const isRawFetchFailure = /failed to fetch|networkerror|load failed/i.test(rawMsg);
      setQError(
        rawMsg && !isRawFetchFailure
          ? rawMsg
          : 'Unable to reach the server. Please check your connection, refresh the page, and try again.'
      );
      resetTurnstileWidgets();
      setQTurnstileToken('');
    } finally {
      setQSubmitting(false);
    }
  };

  const heroWords = (
    content.hero_headline || 'Reliable Container & Freight Transport Across the UAE'
  ).split(' ');
  const useHeroVideo = EFFECTS_CONFIG.heroBackgroundVideo && !prefersReducedMotion();

  return (
    <div ref={pageRef} className="overflow-x-clip">
      {/* 1. CINEMATIC PINNED HERO STORY (8-FRAME SCROLL-SCRUBBED CONTAINER JOURNEY + THREE.JS) */}
      <HeroStory>
        <HeroWebGL />

        <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20 w-full flex-1 flex items-center">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center w-full">
            <div className="lg:col-span-7 space-y-6">
              <p className="font-mono text-xs tracking-wider uppercase text-[#F3D48B]">
                <ScrambleText text="ESTABLISHED 2022 · UNITED ARAB EMIRATES · FREIGHT LOGISTICS" />
              </p>

              <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[56px] leading-[1.06] tracking-tight text-balance">
                {heroWords.map((word, idx) => (
                  <span
                    key={`${word}-${idx}`}
                    className={`gmg-hero-word inline-block mr-[0.26em] ${
                      idx >= heroWords.length - 3 ? 'gmg-gradient-text' : 'text-white'
                    }`}
                  >
                    {word}
                  </span>
                ))}
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                {content.hero_subtitle} Based in Dubai, UAE, operating {totalFleetCount} trucks and 15
                trailers across Dubai, Jebel Ali, Abu Dhabi, KIZAD, Sharjah, all Emirates, and
                Oman port-yard container drop-offs, subject to dispatch availability.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  data-follow-text="Open Booking"
                  onMouseMove={handleMagneticMove}
                  onMouseLeave={handleMagneticLeave}
                  onClick={(e) => {
                    triggerButtonRipple(e);
                    triggerGlobalGlassShatter(e.clientX, e.clientY, { intensity: 'medium' });
                    onNavigate('/book');
                  }}
                  className="gmg-ripple-btn inline-flex items-center gap-2 px-6 py-3.5 bg-[#D6A83E] text-[#07111E] font-semibold text-sm rounded-md hover:bg-[#e5ba54] transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Book a Truck
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  data-follow-text="Get Quote"
                  onMouseMove={handleMagneticMove}
                  onMouseLeave={handleMagneticLeave}
                  onClick={(e) => {
                    triggerButtonRipple(e);
                    triggerGlobalGlassShatter(e.clientX, e.clientY, { intensity: 'subtle' });
                    onNavigate('/quote');
                  }}
                  className="gmg-ripple-btn inline-flex items-center gap-2 px-6 py-3.5 bg-white/10 backdrop-blur-sm text-white border border-white/20 font-semibold text-sm rounded-md hover:bg-white/20 transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Request a Quote
                </button>
                <a
                  href={getWhatsAppUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3.5 bg-emerald-700/90 text-white font-semibold text-sm rounded-md hover:bg-emerald-600 transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp Dispatch
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div
                onMouseMove={handleCardTiltMove}
                onMouseLeave={handleCardTiltLeave}
                className="gmg-glass-card gmg-glow-border bg-white/[0.04] border border-white/10 rounded-xl p-6 sm:p-7 space-y-5 transition-transform duration-300"
              >
                <div className="gmg-tilt-glare" aria-hidden="true" />
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-[#F3D48B]">
                      UAE Fleet Operations
                    </p>
                    <h2 className="font-display font-bold text-xl text-white mt-0.5">
                      Port & Industrial Dispatch
                    </h2>
                  </div>
                  <LottieDispatchIcon className="w-12 h-12 shrink-0" />
                </div>

                <div className="grid grid-cols-2 gap-4 border-y border-white/10 py-4">
                  <div>
                    <p className="font-display font-bold text-2xl text-white tabular-nums">
                      {totalFleetCount} Trucks
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {availableCount} currently available
                    </p>
                  </div>
                  <div>
                    <p className="font-display font-bold text-2xl text-[#F3D48B] tabular-nums">
                      20ft & 40ft
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">Skeletal & flatbed chassis</p>
                  </div>
                </div>

                <div className="space-y-2 text-xs text-slate-300">
                  <p className="font-medium text-white">Primary Port Terminals</p>
                  <p>Jebel Ali Port · Khalifa Port (KIZAD) · Port Rashid · Fujairah</p>
                </div>

                <button
                  type="button"
                  data-follow-text="Live Tracker"
                  onClick={(e) => {
                    triggerGlobalGlassShatter(e.clientX, e.clientY, { intensity: 'medium' });
                    onNavigate('/track');
                  }}
                  className="w-full py-2.5 px-4 rounded-md bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white flex items-center justify-between transition-colors cursor-pointer"
                >
                  <span>Track Existing Booking Reference</span>
                  <ArrowRight className="w-4 h-4 text-[#D6A83E]" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </HeroStory>

      {/* 2. INFINITE MARQUEE + VIDEO MASKED HEADLINE */}
      {EFFECTS_CONFIG.marqueeTicker && (
        <section className="gmg-marquee-wrap bg-[#0B192C] border-y border-white/10 py-4 overflow-hidden select-none">
          <div className="gmg-marquee-track items-center">
            {[...MARQUEE_CORRIDORS, ...MARQUEE_CORRIDORS].map((corridor, idx) => (
              <div key={`${corridor}-${idx}`} className="flex items-center gap-10 shrink-0">
                <span className="font-display font-bold text-sm sm:text-base tracking-widest text-slate-200">
                  {corridor}
                </span>
                <span className="text-[#D6A83E] text-sm" aria-hidden="true">
                  ·
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <VideoMaskedDisplay title="GMG UAE" />

      <PourScrollWaveTransition topBg="#07111E" bottomBg="#F2F5F8" accentColor="#D6A83E" />

      {/* 3. VERIFIED KPI COUNTERS & PUBLIC TRACK MY BOOKING */}
      <section className="bg-[#F2F5F8] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="gmg-reveal">
              <div className="font-display font-bold text-3xl text-[#10243A]">
                <AnimatedCounter target={totalFleetCount} />
              </div>
              <p className="text-xs font-medium text-slate-600 mt-1">
                Container Trucks in Active UAE Fleet ({availableCount} currently available)
              </p>
            </div>
            <div className="gmg-reveal">
              <div className="font-display font-bold text-3xl text-[#10243A] tabular-nums">
                2022
              </div>
              <p className="text-xs font-medium text-slate-600 mt-1">
                Year Established in United Arab Emirates
              </p>
            </div>
            <div className="gmg-reveal">
              <div className="font-display font-bold text-3xl text-[#10243A]">
                <AnimatedCounter target={7} />
              </div>
              <p className="text-xs font-medium text-slate-600 mt-1">
                Emirates Covered · Jebel Ali, KIZAD & Mussafah
              </p>
            </div>
            <div className="gmg-reveal">
              <div className="font-display font-bold text-3xl text-[#10243A] tabular-nums">
                20ft & 40ft
              </div>
              <p className="text-xs font-medium text-slate-600 mt-1">
                Container Haulage & Flatbed Trailer Capability
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="py-12 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 gmg-pour-reveal">
          <TrackMyBooking onNavigate={onNavigate} />
        </div>
      </section>

      {/* 4. FEATURES BENTO GRID (WebGL Aurora Shader + Glassmorphism + Hover Video + RGB Glitch + Tilt) */}
      <section className="gmg-clip-wipe relative py-20 bg-[#07111E] text-white overflow-hidden">
        <WebGLAuroraBg />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12 gmg-reveal">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#F3D48B]">
                Core Capabilities
              </p>
              <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-balance">
                <PointerFollowText text="Container, Flatbed &" />{' '}
                <span className="gmg-gradient-text">Commercial Cargo</span>{' '}
                <PointerFollowText text="Solutions" />
              </h2>
            </div>

            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-3 bg-white/[0.04] border border-white/10 rounded-lg px-4 py-2">
                <span
                  className={`text-xs font-semibold transition-colors ${
                    bentoMode === 'container' ? 'text-[#F3D48B]' : 'text-slate-400'
                  }`}
                >
                  Container Focus
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={bentoMode === 'flatbed'}
                  aria-label="Toggle between container haulage and flatbed cargo focus"
                  onClick={() => setBentoMode((m) => (m === 'container' ? 'flatbed' : 'container'))}
                  className="relative w-12 h-6 rounded-full bg-white/15 border border-white/20 p-0.5 cursor-pointer"
                >
                  <span
                    className="gmg-switch-knob block w-5 h-5 rounded-full bg-[#D6A83E]"
                    style={{
                      transform: bentoMode === 'flatbed' ? 'translateX(22px)' : 'translateX(0)',
                    }}
                  />
                </button>
                <span
                  className={`text-xs font-semibold transition-colors ${
                    bentoMode === 'flatbed' ? 'text-[#38BDF8]' : 'text-slate-400'
                  }`}
                >
                  Flatbed & Project
                </span>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('/services')}
                className="gmg-var-weight inline-flex items-center gap-2 text-sm text-[#F3D48B] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                View all 8 services
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {orderedServices.map((svc) => {
              const isHighlighted = svc.mode === bentoMode;
              return (
                <div
                  key={svc.num}
                  onMouseMove={handleCardTiltMove}
                  onMouseLeave={handleCardTiltLeave}
                  className={`${svc.span} gmg-glass-card ${
                    isHighlighted ? 'gmg-glow-border border-white/20' : 'border-white/10'
                  } bg-white/[0.04] border rounded-xl overflow-hidden flex flex-col transition-transform duration-300`}
                >
                  <div className="gmg-tilt-glare" aria-hidden="true" />
                  <div className="h-52 overflow-hidden relative">
                    {svc.mediaKind === 'hover-video' && svc.video ? (
                      <HoverVideoCard
                        videoSrc={svc.video}
                        posterSrc={svc.image}
                        alt={svc.title}
                        className="w-full h-full"
                      />
                    ) : svc.mediaKind === 'glitch' ? (
                      <GlitchMedia src={svc.image} alt={svc.title} className="w-full h-full" />
                    ) : svc.mediaKind === 'shatter' ? (
                      <ShatterGlassMedia src={svc.image} alt={svc.title} className="w-full h-full" />
                    ) : (
                      <SafeImage
                        src={svc.image}
                        alt={svc.title}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#07111E] via-[#07111E]/25 to-transparent pointer-events-none" />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between relative z-10">
                    <div className="space-y-2">
                      <p className="text-xs font-mono text-slate-400">
                        {svc.num}. {svc.spec}
                      </p>
                      <button
                        type="button"
                        data-cursor="grow"
                        onMouseEnter={() => emitHoverPreview({ src: svc.image, label: svc.title })}
                        onMouseLeave={() => emitHoverPreview({ src: null })}
                        onClick={() => onNavigate('/services')}
                        className="text-left font-display font-bold text-xl text-white hover:text-[#F3D48B] transition-colors cursor-pointer"
                      >
                        {svc.title}
                      </button>
                      <p className="text-sm text-slate-300 leading-relaxed">{svc.desc}</p>
                    </div>
                    <div className="pt-5 flex items-center justify-between border-t border-white/10 mt-5">
                      <button
                        type="button"
                        onClick={(e) => {
                          triggerButtonRipple(e);
                          onNavigate('/quote');
                        }}
                        className="gmg-ripple-btn text-xs font-semibold text-[#F3D48B] hover:text-white inline-flex items-center gap-1.5 cursor-pointer py-1 px-1"
                      >
                        Request Quotation
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-[11px] font-mono text-slate-400">UAE CORRIDOR</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. PINNED SCROLL-SCRUBBED STORYTELLING (CANVAS SEQUENCE + SVG LINE DRAW) */}
      <section
        ref={storyPinRef}
        className="bg-[#0B192C] text-white border-y border-white/10 py-16 lg:py-24"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <div>
                <p className="text-xs font-semibold tracking-wider uppercase text-[#F3D48B]">
                  {content.secondary_tagline}
                </p>
                <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-balance mt-1">
                  From Terminal Gate to Final Warehouse POD
                </h2>
              </div>

              <ScrollSvgCorridorLine progress={storyProgress} />

              <div className="space-y-3.5">
                {WORKFLOW_STAGES.map((stage, idx) => {
                  const isActive = idx === activeStage;
                  return (
                    <button
                      key={stage.step}
                      type="button"
                      onClick={() => {
                        setActiveStage(idx);
                        setStoryProgress((idx + 0.5) / 3);
                      }}
                      className={`w-full text-left p-5 rounded-xl border transition-all duration-300 cursor-pointer ${
                        isActive
                          ? 'bg-white/[0.08] border-[#D6A83E]/50'
                          : 'bg-white/[0.02] border-white/10 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-baseline gap-3">
                        <span
                          className={`font-display font-bold text-2xl ${
                            isActive ? 'gmg-outline-fill-dark is-filled' : 'gmg-outline-fill-dark'
                          }`}
                        >
                          {stage.step}
                        </span>
                        <h3 className="font-display font-bold text-lg text-white">
                          {stage.title}
                        </h3>
                      </div>
                      <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                        {stage.summary}
                      </p>
                      <p className="text-xs font-mono text-[#F3D48B] mt-2">{stage.detail}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-6 space-y-4">
              <div className="gmg-glass-card gmg-glow-border bg-white/[0.04] border border-white/15 rounded-xl overflow-hidden">
                <div className="h-[300px] sm:h-[340px] relative">
                  <SafeImage
                    src={WORKFLOW_STAGES[activeStage].image}
                    alt={WORKFLOW_STAGES[activeStage].title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#07111E] via-[#07111E]/40 to-transparent" />
                  <div className="absolute bottom-5 left-6 right-6 space-y-1">
                    <p className="font-mono text-xs text-[#F3D48B]">
                      STAGE {WORKFLOW_STAGES[activeStage].step} · UAE DISPATCH PROTOCOL
                    </p>
                    <p className="font-display font-bold text-xl text-white">
                      {WORKFLOW_STAGES[activeStage].title}
                    </p>
                  </div>
                </div>
              </div>

              <ScrollScrubCanvas progress={storyProgress} />
            </div>
          </div>
        </div>
      </section>

      {/* 6. EXPANDING VIDEO SECTION ON SCROLL */}
      <section className="py-16 lg:py-20 bg-[#07111E] text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-wider uppercase text-[#F3D48B]">
                Corridor Cinema
              </p>
              <h2 className="font-display font-bold text-3xl tracking-tight mt-1">
                Scheduled Berth Pickup Across Dubai & Abu Dhabi
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/fleet')}
              className="text-sm font-semibold text-[#F3D48B] hover:text-white inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              Inspect Active Fleet
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div
            ref={expandVideoRef}
            className="relative rounded-2xl overflow-hidden border border-white/15 h-[300px] sm:h-[420px] lg:h-[500px] bg-[#0B192C]"
          >
            {useHeroVideo ? (
              <video
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
                poster="/src/assets/images/service_flatbed_industrial_1795545269312.jpg"
                className="w-full h-full object-cover"
              >
                <source src="/assets/videos/corridor-transit.mp4" type="video/mp4" />
              </video>
            ) : (
              <SafeImage
                src="/src/assets/images/service_flatbed_industrial_1795545269312.jpg"
                alt="GMG TRANSPORT LLC flatbed and container corridor transit"
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#07111E]/90 via-transparent to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="font-mono text-xs text-[#F3D48B]">
                  20FT SKELETAL · 40FT HIGH-CUBE · HEAVY FLATBED
                </p>
                <p className="font-display font-bold text-xl sm:text-2xl text-white mt-1">
                  Reliable Linehaul Linking Port Gates to Industrial Warehouses
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  triggerButtonRipple(e);
                  triggerGlobalGlassShatter(e.clientX, e.clientY, { intensity: 'dramatic' });
                  onNavigate('/book');
                }}
                className="gmg-ripple-btn px-5 py-2.5 bg-[#D6A83E] text-[#07111E] text-xs font-semibold rounded-md hover:bg-[#e5ba54] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Schedule Dispatch
              </button>
            </div>
          </div>
        </div>
      </section>

      <PourScrollWaveTransition topBg="#07111E" bottomBg="#FFFFFF" accentColor="#38BDF8" />

      {/* 7. HORIZONTAL-SCROLL FLEET SHOWCASE (SCROLL VELOCITY SKEW + IMAGE ZOOM-OUT + RIPPLE) */}
      <section ref={horizWrapRef} className="bg-white py-16 lg:py-20 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-xl">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#D6A83E]">
                Fleet & Corridors
              </p>
              <h2 className="font-display font-bold text-3xl text-[#10243A] mt-1 tracking-tight">
                <PointerFollowText
                  text="Active Fleet Deployment Showcase"
                  accentColor="#D6A83E"
                />
              </h2>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-[#F2F5F8] border border-slate-200 rounded-lg self-start">
              {(['All', 'Container', 'Flatbed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => handleFilterChange(tab)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    galleryFilter === tab
                      ? 'bg-[#10243A] text-white'
                      : 'text-slate-600 hover:text-[#10243A]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div
            ref={horizTrackRef}
            className="grid grid-cols-1 md:grid-cols-2 lg:flex lg:flex-nowrap gap-6"
          >
            {filteredGallery.map((card) => (
              <article
                key={card.id}
                data-follow-text="View Fleet Specs"
                className="gmg-skew-card lg:w-[400px] lg:shrink-0 bg-[#F2F5F8] border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="gmg-zoom-out-frame h-56 overflow-hidden">
                  <RippleMedia src={card.image} alt={card.title} className="w-full h-full" />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {card.category} · {card.corridor}
                    </p>
                    <h3 className="font-display font-bold text-xl text-[#10243A] mt-1">
                      {card.title}
                    </h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{card.summary}</p>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => onNavigate('/fleet')}
                      className="text-xs font-semibold text-[#10243A] hover:text-[#D6A83E] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      Inspect Fleet Specs
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/book')}
                      className="text-xs font-semibold text-slate-600 hover:text-[#10243A] cursor-pointer"
                    >
                      Book Unit
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 8. WHY CHOOSE GMG + MORPHING LIQUID BLOB + MAGNETIC HUB GRID */}
      <section className="relative py-16 bg-[#F2F5F8] border-y border-slate-200 overflow-hidden">
        <MorphingLiquidBlob className="absolute -right-20 -top-12 w-72 h-72 opacity-80" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div>
            <div className="max-w-2xl mb-10 gmg-reveal">
              <h2 className="font-display font-bold text-3xl text-[#10243A] tracking-tight">
                Why Businesses Choose GMG TRANSPORT LLC
              </h2>
              <p className="text-slate-600 mt-2">
                Structured dispatch accountability from port gate release to final warehouse
                offloading.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 border-t border-slate-200 pt-8 gmg-reveal">
              <div className="space-y-2.5">
                <Truck className="w-5 h-5 text-[#D6A83E]" />
                <h3 className="font-display font-semibold text-lg text-[#10243A]">
                  10 Trucks &amp; 15 Trailers
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Based in Dubai, UAE—dedicated prime movers, 20ft/40ft skeletal chassis, and
                  flatbed trailers maintained for daily commercial dispatch.
                </p>
              </div>
              <div className="space-y-2.5">
                <MapPin className="w-5 h-5 text-[#D6A83E]" />
                <h3 className="font-display font-semibold text-lg text-[#10243A]">
                  Every Major UAE Hub
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Regular operations across Jebel Ali, KIZAD, Mussafah, Dubai Industrial City, Sharjah,
                  Ajman, RAK, Fujairah, and UAQ.
                </p>
              </div>
              <div className="space-y-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#D6A83E]" />
                <h3 className="font-display font-semibold text-lg text-[#10243A]">
                  Verified Trip Milestones
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Drivers log each stage—Assigned, Reached Pickup, Loaded, In Transit, and
                  Delivered—with photographic Proof of Delivery.
                </p>
              </div>
              <div className="space-y-2.5">
                <ShieldCheck className="w-5 h-5 text-[#D6A83E]" />
                <h3 className="font-display font-semibold text-lg text-[#10243A]">
                  Transparent UAE Invoicing
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Clear quotations and PDF invoices aligned with UAE VAT standards and customer portal
                  tracking.
                </p>
              </div>
            </div>
          </div>

          {/* Magnetic Image Grid of Primary UAE Port & Industrial Zones */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 gmg-reveal">
            {MAGNETIC_HUBS.map((hub) => (
              <button
                key={hub.name}
                type="button"
                data-follow-text="View Corridor"
                onMouseMove={handleMagneticMove}
                onMouseLeave={handleMagneticLeave}
                onClick={() => onNavigate('/coverage')}
                className="group relative h-44 rounded-xl overflow-hidden border border-slate-200 text-left transition-transform duration-200 cursor-pointer"
              >
                <SafeImage src={hub.image} alt={hub.name} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-[#07111E]/90 via-[#07111E]/35 to-transparent" />
                <div className="absolute bottom-3.5 left-4 right-4">
                  <p className="font-display font-bold text-sm text-white group-hover:text-[#F3D48B] transition-colors">
                    {hub.name}
                  </p>
                  <p className="text-[11px] text-slate-300">{hub.region}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      <ScrollFollowTextBand />

      {/* 9. CONSTELLATION PARTICLES + TESTIMONIALS (WITH SKELETON HYDRATION) */}
      <section className="relative py-20 bg-[#07111E] text-white overflow-hidden">
        <ConstellationCanvas />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-5 gmg-reveal">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#F3D48B]">
                UAE Service Coverage
              </p>
              <h2 className="font-display font-bold text-3xl tracking-tight text-balance">
                Connecting Maritime Ports, Free Zones & Industrial Parks
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Our fleet supports import/export container movements and domestic cargo transfers
                across every commercial corridor in the United Arab Emirates.
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-200 pt-2">
                {UAE_LOCATIONS.map((loc, idx) => (
                  <span key={loc} className="inline-flex items-center gap-4">
                    <span className="gmg-outline-fill-dark hover:is-filled font-display font-bold text-base cursor-default">
                      {loc}
                    </span>
                    {idx < UAE_LOCATIONS.length - 1 && (
                      <span className="text-[#D6A83E]" aria-hidden="true">
                        ·
                      </span>
                    )}
                  </span>
                ))}
              </div>
              <div className="pt-4">
                <button
                  type="button"
                  onClick={(e) => {
                    triggerButtonRipple(e);
                    onNavigate('/coverage');
                  }}
                  className="gmg-ripple-btn inline-flex items-center gap-2 px-5 py-2.5 bg-[#D6A83E] text-[#07111E] font-semibold text-xs rounded-md hover:bg-[#e5ba54] transition-colors cursor-pointer"
                >
                  Explore UAE Coverage Map
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#F3D48B]">
                Client Feedback & Service Standards
              </p>

              {!testimonialsReady
                ? [1, 2, 3].map((k) => (
                    <div
                      key={k}
                      className="bg-white/[0.04] border border-white/10 rounded-xl p-6 space-y-3"
                    >
                      <div className="gmg-skeleton-line h-3.5 w-11/12 rounded" />
                      <div className="gmg-skeleton-line h-3.5 w-9/12 rounded" />
                      <div className="gmg-skeleton-line h-3 w-5/12 rounded mt-2" />
                    </div>
                  ))
                : TESTIMONIALS.map((t) => (
                    <div
                      key={t.author}
                      onMouseMove={handleCardTiltMove}
                      onMouseLeave={handleCardTiltLeave}
                      className="gmg-glass-card bg-white/[0.04] border border-white/10 rounded-xl p-6 space-y-3"
                    >
                      <p className="text-sm text-slate-200 leading-relaxed">"{t.quote}"</p>
                      <p className="text-xs text-slate-400">
                        <span className="font-semibold text-[#F3D48B]">{t.author}</span> · {t.role}
                      </p>
                    </div>
                  ))}
            </div>
          </div>
        </div>
      </section>

      {/* 10. ANIMATED CONTACT DISPATCH FORM */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 bg-[#0B192C] text-white rounded-2xl p-8 sm:p-10 lg:p-12 border border-slate-800">
            <div className="lg:col-span-5 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <p className="text-xs font-semibold tracking-wider uppercase text-[#F3D48B]">
                  Direct Dispatch Desk
                </p>
                <h2 className="font-display font-bold text-3xl tracking-tight text-balance">
                  <PointerFollowText text="Ready to Schedule a Container or Flatbed Movement?" />
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Send your pickup terminal, delivery zone, and cargo details below for a quick
                  dispatch response—or book a truck immediately.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={(e) => {
                    triggerButtonRipple(e);
                    onNavigate('/book');
                  }}
                  className="gmg-ripple-btn px-5 py-3 bg-[#D6A83E] text-[#07111E] text-sm font-semibold rounded-md hover:bg-[#e5ba54] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Book a Truck
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/contact')}
                  className="px-5 py-3 bg-white/10 border border-white/20 text-white text-sm font-semibold rounded-md hover:bg-white/15 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Full Contact Page
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <form onSubmit={handleQuickEnquirySubmit} className="space-y-4">
                {qError && (
                  <div className="p-3 rounded-md bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
                    {qError}
                  </div>
                )}
                {qSuccess && (
                  <div className="p-3 rounded-md bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200">
                    {qSuccess}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="gmg-float-field">
                    <input
                      id="home-enq-name"
                      type="text"
                      required
                      placeholder=" "
                      value={qName}
                      onChange={(e) => setQName(e.target.value)}
                      className="bg-white/[0.06] border border-white/15 text-sm text-white focus:border-[#D6A83E] focus:outline-none"
                    />
                    <label htmlFor="home-enq-name" className="text-slate-400">
                      Full Name *
                    </label>
                  </div>
                  <div className="gmg-float-field">
                    <input
                      id="home-enq-phone"
                      type="tel"
                      required
                      placeholder=" "
                      value={qPhone}
                      onChange={(e) => setQPhone(e.target.value)}
                      className="bg-white/[0.06] border border-white/15 text-sm text-white focus:border-[#D6A83E] focus:outline-none"
                    />
                    <label htmlFor="home-enq-phone" className="text-slate-400">
                      UAE Phone / WhatsApp *
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="gmg-float-field">
                    <input
                      id="home-enq-email"
                      type="email"
                      required
                      placeholder=" "
                      value={qEmail}
                      onChange={(e) => setQEmail(e.target.value)}
                      className="bg-white/[0.06] border border-white/15 text-sm text-white focus:border-[#D6A83E] focus:outline-none"
                    />
                    <label htmlFor="home-enq-email" className="text-slate-400">
                      Work Email *
                    </label>
                  </div>
                  <div className="gmg-float-field">
                    <input
                      id="home-enq-company"
                      type="text"
                      placeholder=" "
                      value={qCompany}
                      onChange={(e) => setQCompany(e.target.value)}
                      className="bg-white/[0.06] border border-white/15 text-sm text-white focus:border-[#D6A83E] focus:outline-none"
                    />
                    <label htmlFor="home-enq-company" className="text-slate-400">
                      Company Name (Optional)
                    </label>
                  </div>
                </div>

                <div className="gmg-float-field">
                  <textarea
                    id="home-enq-msg"
                    rows={3}
                    required
                    placeholder=" "
                    value={qMessage}
                    onChange={(e) => setQMessage(e.target.value)}
                    className="bg-white/[0.06] border border-white/15 text-sm text-white focus:border-[#D6A83E] focus:outline-none"
                  />
                  <label htmlFor="home-enq-msg" className="text-slate-400">
                    Route, Container Size (20ft/40ft/Flatbed) & Schedule *
                  </label>
                </div>

                <TurnstileWidget theme="dark" onToken={setQTurnstileToken} />

                <button
                  type="submit"
                  disabled={qSubmitting}
                  onClick={triggerButtonRipple}
                  className="gmg-ripple-btn w-full sm:w-auto px-6 py-3 bg-[#D6A83E] text-[#07111E] text-sm font-semibold rounded-md hover:bg-[#e5ba54] transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {qSubmitting ? 'Sending Request...' : 'Send Dispatch Enquiry'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
