import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Calendar,
  Car,
  Clock,
  Compass,
  FileCheck2,
  Headphones,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Users,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { SafeImage } from '../components/SafeImage';
import { UAEHubsMap } from '../components/UAEHubsMap';
import { OfficialDocumentsSection } from '../components/OfficialDocumentsSection';

type AboutLang = 'en' | 'ar';

interface DriverProfile {
  id: number;
  nameEn: string;
  nameAr: string;
  photoUrl?: string | null;
  licenseNumber?: string | null;
  phone?: string | null;
  expYears: number;
  languagesEn: string;
  languagesAr: string;
  bioEn: string;
  bioAr: string;
  accentHue: string;
}

const DRIVERS: DriverProfile[] = [
  {
    id: 1,
    nameEn: 'Sahilpreet Singh',
    nameAr: 'Sahilpreet Singh',
    photoUrl: '/assets/aistudio/WhatsApp_Image_2026-12-13_at_10.46.21_AM_fc154b8a.jpeg',
    licenseNumber: '4523799',
    phone: '547195290',
    expYears: 12,
    languagesEn: 'English, Arabic, Hindi',
    languagesAr: 'الإنجليزية، العربية، الهندية',
    bioEn: 'Senior UAE & cross-border container transport driver.',
    bioAr: 'سائق نقل حاويات معتمد في الإمارات.',
    accentHue: '#16355B',
  },
  {
    id: 2,
    nameEn: 'Driver 2',
    nameAr: 'السائق 2',
    photoUrl: '/assets/aistudio/WhatsApp_Image_2026-12-13_at_10.40.28_AM_43442c35.jpeg',
    expYears: 11,
    languagesEn: 'English, Urdu, Arabic',
    languagesAr: 'الإنجليزية، الأردية، العربية',
    bioEn: 'Dedicated corporate staff shuttle specialist across Sharjah & Dubai.',
    bioAr: 'متخصص في نقل الموظفين للشركات بين الشارقة ودبي.',
    accentHue: '#1B3F6B',
  },
  {
    id: 3,
    nameEn: 'Driver 3',
    nameAr: 'السائق 3',
    photoUrl: '/assets/aistudio/driver_IMG_0787.jpg',
    expYears: 10,
    languagesEn: 'English, Arabic',
    languagesAr: 'الإنجليزية، العربية',
    bioEn: 'Punctual inter-Emirate minibus operator with spotless safety record.',
    bioAr: 'سائق حافلات متوسطة بين الإمارات بسجل أمان متميز.',
    accentHue: '#132D4E',
  },
  {
    id: 4,
    nameEn: 'Driver 4',
    nameAr: 'السائق 4',
    photoUrl: '/assets/aistudio/driver_DSC_4230.jpg',
    expYears: 10,
    languagesEn: 'English, Hindi, Malayalam',
    languagesAr: 'الإنجليزية، الهندية، المالايالامية',
    bioEn: 'Experienced hotel & city tour driver known for warm guest hospitality.',
    bioAr: 'سائق جولات سياحية وفندقية يتميز بالضيافة والالتزام.',
    accentHue: '#1F487A',
  },
  {
    id: 5,
    nameEn: 'Driver 5',
    nameAr: 'السائق 5',
    photoUrl: '/assets/aistudio/WhatsApp_Image_2026-12-13_at_10.39.54_AM_48d658f7.jpeg',
    expYears: 9,
    languagesEn: 'English, Arabic, Tagalog',
    languagesAr: 'الإنجليزية، العربية، التاغالوغية',
    bioEn: 'Executive van specialist covering Abu Dhabi, Dubai, and Sharjah routes.',
    bioAr: 'متخصص في سيارات الفان التنفيذية لخطوط أبوظبي ودبي والشارقة.',
    accentHue: '#16355B',
  },
  {
    id: 6,
    nameEn: 'Driver 6',
    nameAr: 'السائق 6',
    photoUrl: '/assets/aistudio/WhatsApp_Image_2026-12-13_at_10.39.55_AM__1__097d3a51.jpeg',
    expYears: 11,
    languagesEn: 'English, Hindi, Punjabi',
    languagesAr: 'الإنجليزية، الهندية، البنجابية',
    bioEn: 'Long-distance coach captain experienced in group events and delegations.',
    bioAr: 'قائد حافلات سياحية للرحلات الجماعية والوفود والمؤتمرات.',
    accentHue: '#1B3F6B',
  },
  {
    id: 7,
    nameEn: 'Driver 7',
    nameAr: 'السائق 7',
    photoUrl: '/assets/aistudio/driver_portrait_6.jpg',
    expYears: 8,
    languagesEn: 'English, Arabic',
    languagesAr: 'الإنجليزية، العربية',
    bioEn: 'Early-morning airport arrival and family transfer coordinator.',
    bioAr: 'منسق رحلات استقبال المطار والانتقالات العائلية المبكرة.',
    accentHue: '#132D4E',
  },
  {
    id: 8,
    nameEn: 'Driver 8',
    nameAr: 'السائق 8',
    expYears: 10,
    languagesEn: 'English, Urdu, Hindi',
    languagesAr: 'الإنجليزية، الأردية، الهندية',
    bioEn: 'Calm, defensive-driving certified specialist for daily commuter routes.',
    bioAr: 'معتمد في القيادة الدفاعية للرحلات اليومية المنظمة.',
    accentHue: '#1F487A',
  },
  {
    id: 9,
    nameEn: 'Driver 9',
    nameAr: 'السائق 9',
    expYears: 9,
    languagesEn: 'English, Arabic, Hindi',
    languagesAr: 'الإنجليزية، العربية، الهندية',
    bioEn: 'Smooth city-to-city SUV chauffeur trusted by business executives.',
    bioAr: 'سائق سيارات الدفع الرباعي التنفيذية لرجال الأعمال.',
    accentHue: '#16355B',
  },
  {
    id: 10,
    nameEn: 'Driver 10',
    nameAr: 'السائق 10',
    expYears: 12,
    languagesEn: 'English, Arabic',
    languagesAr: 'الإنجليزية، العربية',
    bioEn: 'Veteran 50-seater coach driver covering all seven UAE Emirates.',
    bioAr: 'سائق حافلات 50 راكباً بخبرة واسعة في جميع إمارات الدولة.',
    accentHue: '#1B3F6B',
  },
  {
    id: 11,
    nameEn: 'Driver 11',
    nameAr: 'السائق 11',
    expYears: 8,
    languagesEn: 'English, Tamil, Hindi',
    languagesAr: 'الإنجليزية، التاميلية، الهندية',
    bioEn: 'Detail-focused school, hotel, and corporate campus shuttle operator.',
    bioAr: 'سائق نقل منتظم للفنادق والمجمعات والمؤسسات.',
    accentHue: '#132D4E',
  },
  {
    id: 12,
    nameEn: 'Driver 12',
    nameAr: 'السائق 12',
    expYears: 10,
    languagesEn: 'English, Arabic, Urdu',
    languagesAr: 'الإنجليزية، العربية، الأردية',
    bioEn: 'On-call 24/7 dispatch driver trained in UAE safety & hospitality.',
    bioAr: 'سائق مناوبات متاح على مدار الساعة بمعايير السلامة والضيافة.',
    accentHue: '#1F487A',
  },
];

const FLEET_SHOWCASE = [
  {
    id: 'suv',
    image: '/src/assets/images/fleet_executive_suv_1796136050614.jpg',
    nameEn: 'Executive Luxury SUV',
    nameAr: 'سيارة دفع رباعي تنفيذية',
    capacityEn: 'Up to 6 Passengers · 5 Bags',
    capacityAr: 'حتى 6 ركاب · 5 حقائب',
    descEn: 'Ideal for airport arrivals, executive meetings, and private UAE family transfers.',
    descAr: 'مثالية لاستقبال المطار واجتماعات الأعمال والنقل العائلي الخاص.',
    alt: 'GMG Transport LLC dark navy executive passenger SUV at a UAE hotel entrance',
  },
  {
    id: 'van',
    image: '/src/assets/images/fleet_passenger_van_1796136051249.jpg',
    nameEn: '14-Seater Sprinter Van',
    nameAr: 'فان سبرنتر 14 راكباً',
    capacityEn: 'Up to 14 Passengers · High Roof',
    capacityAr: 'حتى 14 راكباً · سقف مرتفع',
    descEn: 'Spacious reclining seats and dual A/C for corporate teams and airport groups.',
    descAr: 'مقاعد مريحة وتكييف مزدوج لفرق العمل والمجموعات من المطارات.',
    alt: 'GMG Transport LLC 14-seater metallic navy passenger van at Sharjah airport terminal',
  },
  {
    id: 'minibus',
    image: '/src/assets/images/fleet_coaster_minibus_1796136051737.jpg',
    nameEn: '30-Seater Coaster Minibus',
    nameAr: 'حافلة كوستر 30 راكباً',
    capacityEn: 'Up to 30 Passengers · Staff & Events',
    capacityAr: 'حتى 30 راكباً · موظفين وفعاليات',
    descEn: 'Reliable daily staff transport, exhibition shuttles, and inter-Emirate group rides.',
    descAr: 'مناسبة لنقل الموظفين اليومي والمعارض والرحلات بين الإمارات.',
    alt: 'GMG Transport LLC 30-seater navy and white Coaster minibus at a UAE corporate campus',
  },
  {
    id: 'coach',
    image: '/src/assets/images/fleet_luxury_coach_1796136052592.jpg',
    nameEn: '50-Seater Luxury Coach',
    nameAr: 'حافلة سياحية فاخرة 50 راكباً',
    capacityEn: 'Up to 50 Passengers · Touring Class',
    capacityAr: 'حتى 50 راكباً · فئة سياحية',
    descEn: 'Full-size air-conditioned touring coach for delegations, conferences, and UAE tours.',
    descAr: 'حافلة مكيفة كاملة الحجم للوفود والمؤتمرات والجولات السياحية في الإمارات.',
    alt: 'GMG Transport LLC 50-seater luxury navy and gold touring coach on a UAE boulevard',
  },
];

const REVIEWS = [
  {
    id: 1,
    name: 'Tariq Al-Mansoori',
    roleEn: 'Operations Coordinator · Hospitality Group, Sharjah',
    roleAr: 'منسق عمليات · مجموعة ضيافة، الشارقة',
    quoteEn:
      'GMG Transport LLC has handled our airport and hotel guest transfers since 2023. Every van arrives 15 minutes early, spotless, and with courteous drivers.',
    quoteAr:
      'تتولى شركة GMG للنقليات توصيل ضيوفنا من المطار والفنادق منذ عام 2023. تصل كل مركبة قبل الموعد بربع ساعة وبسائقين محترفين.',
  },
  {
    id: 2,
    name: 'Nadia Haddad',
    roleEn: 'HR & Admin Manager · Corporate Services, Dubai',
    roleAr: 'مديرة الموارد البشرية والشؤون الإدارية · دبي',
    quoteEn:
      'Transparent monthly pricing and zero missed staff pickups. Having a dedicated dispatch contact on WhatsApp makes scheduling effortless for our team.',
    quoteAr:
      'أسعار شهرية واضحة والتزام تام بمواعيد نقل الموظفين. وجود تواصل مباشر عبر واتساب يسهل تنسيق الرحلات اليومية.',
  },
  {
    id: 3,
    name: 'Rajesh Nair',
    roleEn: 'Event Logistics Lead · Trade Exhibitions, UAE',
    roleAr: 'مسؤول لوجستيات الفعاليات · معارض تجارية، الإمارات',
    quoteEn:
      'We booked three 30-seater minibuses and an executive SUV for a five-day delegation. Smooth coordination from pickup to final drop-off.',
    quoteAr:
      'حجزنا ثلاث حافلات 30 راكباً وسيارة دفع رباعي تنفيذية لوفد لمدة خمسة أيام، وكان التنسيق سلساً من الاستقبال حتى المغادرة.',
  },
];

function AnimatedCounter({
  target,
  suffix = '',
  formatComma = false,
  animateFromZero = true,
}: {
  target: number;
  suffix?: string;
  formatComma?: boolean;
  animateFromZero?: boolean;
}) {
  const [display, setDisplay] = useState(animateFromZero ? 0 : target);
  const [started, setStarted] = useState(false);
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || !animateFromZero) {
      setDisplay(target);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !started) {
          setStarted(true);
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [animateFromZero, started, target]);

  useEffect(() => {
    if (!started) return;
    let rafId = 0;
    const duration = 1100;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [started, target]);

  const formatted = formatComma ? display.toLocaleString('en-US') : String(display);
  return (
    <span ref={ref} className="tabular-nums">
      {formatted}
      {suffix}
    </span>
  );
}

function DriverAvatarSvg({ id, accentHue }: { id: number; accentHue: string }) {
  return (
    <svg
      viewBox="0 0 240 240"
      className="w-full h-full transition-transform duration-300 group-hover:scale-105"
      role="img"
      aria-label={`Driver ${id} uniformed chauffeur portrait`}
    >
      <defs>
        <linearGradient id={`drvBg-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0B192C" />
          <stop offset="100%" stopColor={accentHue} />
        </linearGradient>
      </defs>
      <rect width="240" height="240" fill={`url(#drvBg-${id})`} />
      <circle cx="195" cy="42" r="56" fill="#D6A83E" fillOpacity="0.1" />
      <circle cx="36" cy="204" r="44" fill="#38BDF8" fillOpacity="0.08" />
      {/* Shoulders / Suit Jacket */}
      <path
        d="M42 240 C46 178, 76 162, 120 162 C164 162, 194 178, 198 240 Z"
        fill="#10243A"
        stroke="#D6A83E"
        strokeOpacity="0.4"
        strokeWidth="2"
      />
      {/* Shirt & Tie */}
      <polygon points="103,162 137,162 120,214" fill="#F8FAFC" />
      <polygon points="116,172 124,172 126,216 120,224 114,216" fill="#D6A83E" />
      {/* Head */}
      <circle cx="120" cy="108" r="34" fill="#E2B893" />
      {/* Chauffeur Cap */}
      <path d="M84 94 C84 68, 156 68, 156 94 Z" fill="#07111E" />
      <rect x="82" y="92" width="76" height="9" rx="3" fill="#D6A83E" />
      <path d="M78 100 Q120 112 162 100 Q120 105 78 100 Z" fill="#07111E" />
      {/* Cap Emblem */}
      <circle cx="120" cy="81" r="6" fill="#D6A83E" />
      {/* Driver Number Tag */}
      <rect x="14" y="14" width="44" height="24" rx="6" fill="#07111E" fillOpacity="0.82" />
      <text
        x="36"
        y="30"
        textAnchor="middle"
        fill="#F3D48B"
        fontSize="12"
        fontWeight="700"
        fontFamily="JetBrains Mono, monospace"
      >
        D{id}
      </text>
    </svg>
  );
}

export function AboutPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const {
    content,
    publicDrivers: dbDrivers,
    passengerFleet: dbPassengerFleet,
    reviews: dbReviews,
    licenses: dbLicenses,
    getWhatsAppUrl,
  } = useSite();
  const [lang, setLang] = useState<AboutLang>('en');
  const isAr = lang === 'ar';

  const driversList: DriverProfile[] =
    dbDrivers.length > 0
      ? dbDrivers.map((d) => ({
          id: d.sortOrder || d.id,
          nameEn: d.nameEn,
          nameAr: d.nameAr,
          photoUrl: d.photoUrl || null,
          licenseNumber: d.licenseNumber || null,
          phone: d.phone || null,
          expYears: d.expYears,
          languagesEn: d.languagesEn,
          languagesAr: d.languagesAr,
          bioEn: d.bioEn,
          bioAr: d.bioAr,
          accentHue: d.accentHue,
        }))
      : DRIVERS;

  const fleetList =
    dbPassengerFleet.length > 0
      ? dbPassengerFleet.map((f) => ({
          id: f.slug,
          image: f.imageUrl,
          nameEn: f.nameEn,
          nameAr: f.nameAr,
          capacityEn: f.capacityEn,
          capacityAr: f.capacityAr,
          descEn: f.descEn,
          descAr: f.descAr,
          alt: f.altText,
        }))
      : FLEET_SHOWCASE;

  const reviewsList =
    dbReviews.length > 0
      ? dbReviews.map((r) => ({
          id: r.id,
          name: r.reviewerName,
          roleEn: r.roleEn,
          roleAr: r.roleAr,
          quoteEn: r.quoteEn,
          quoteAr: r.quoteAr,
        }))
      : REVIEWS;

  const phoneDisplay = content.contact_phone || '+971 50 272 8715';
  const phoneTel = `tel:${phoneDisplay.replace(/\s+/g, '')}`;
  const emailAddress = content.contact_email || 'karansinghgmtpt@gmail.com';
  const locationText = isAr
    ? content.sharjah_hub_address_ar || 'المنطقة الصناعية 12، الشارقة، الإمارات العربية المتحدة'
    : content.sharjah_hub_address || 'Sharjah Industrial Area 12, UAE (Serving Dubai & All 7 Emirates)';

  const whatsappRideUrl = getWhatsAppUrl(
    isAr
      ? 'مرحباً GMG TRANSPORT LLC، أود حجز خدمة نقل ركاب في الإمارات.'
      : 'Hello GMG TRANSPORT LLC, I would like to book a passenger transport ride in the UAE.'
  );

  const whyChooseCards = [
    {
      icon: ShieldCheck,
      titleEn: 'Licensed & Insured',
      titleAr: 'مرخصة ومؤمنة بالكامل',
      descEn: 'Full UAE commercial passenger transport trade license and comprehensive fleet coverage.',
      descAr: 'رخصة تجارية إماراتية لنقل الركاب وتأمين شامل على جميع المركبات والركاب.',
    },
    {
      icon: Users,
      titleEn: 'Professional Drivers',
      titleAr: 'سائقون محترفون',
      descEn: '12 vetted, multilingual uniformed drivers trained in UAE defensive driving and guest care.',
      descAr: '12 سائقاً معتمداً يتحدثون عدة لغات ومدربين على القيادة الآمنة وخدمة الضيوف.',
    },
    {
      icon: Sparkles,
      titleEn: 'Clean Modern Vehicles',
      titleAr: 'مركبات حديثة ونظيفة',
      descEn: 'Sanitized daily before dispatch with strong dual-zone air conditioning and plush seating.',
      descAr: 'تعقيم يومي قبل كل رحلة مع تكييف قوي ومقاعد مريحة ومجهزة بالكامل.',
    },
    {
      icon: BadgeCheck,
      titleEn: 'Fair Transparent Prices',
      titleAr: 'أسعار عادلة وشفافة',
      descEn: 'Upfront written quotations with clear trip or monthly rates and zero hidden surcharges.',
      descAr: 'تسعير واضح ومباشر للرحلات الفردية أو العقود الشهرية دون أي رسوم خفية.',
    },
    {
      icon: Clock,
      titleEn: 'On-Time Service',
      titleAr: 'التزام تام بالمواعيد',
      descEn: 'Drivers arrive 15 minutes ahead of pickup for airport arrivals, staff shifts, and events.',
      descAr: 'وصول السائق قبل الموعد بربع ساعة لرحلات المطارات والموظفين والفعاليات.',
    },
    {
      icon: Headphones,
      titleEn: 'Customer Support',
      titleAr: 'دعم عملاء متواصل',
      descEn: '24/7 direct dispatch desk on WhatsApp, phone, and email for instant route adjustments.',
      descAr: 'فريق تنسيق متاح على مدار الساعة عبر واتساب والهاتف والبريد الإلكتروني.',
    },
  ];

  const licensesList = [
    {
      code: 'DED #1090842',
      titleEn: 'Dubai Commercial Trade License',
      titleAr: 'الرخصة التجارية لدبي (1090842)',
      detailEn:
        'G M G TRANSPORT L.L.C · Dubai DED · Cargo Transport by Heavy & Light Trucks, Refrigerator Trucks & Raw Materials Transport (Valid until 06/09/2027).',
      detailAr:
        'جي ام جي للنقليات ش.ذ.م.م · دائرة الاقتصاد بدبي · نقل البضائع بالشاحنات الثقيلة والخفيفة والمبردة والمواد الأولية (صالحة حتى 06/09/2027).',
    },
    {
      code: 'TRN 104022334700003',
      titleEn: 'UAE VAT Registration Certificate',
      titleAr: 'شهادة التسجيل في ضريبة القيمة المضافة',
      detailEn:
        'Federal Tax Authority (UAE) · TRN 104022334700003 · Effective 01/02/2023 · Linked to DED License No. 1090842.',
      detailAr:
        'الهيئة الاتحادية للضرائب · الرقم الضريبي 104022334700003 · التسجيل الفعلي 01/02/2023 · مرتبط بالرخصة رقم 1090842.',
    },
    {
      code: 'P/01/2037/2026/140',
      titleEn: 'Haulier Liability Certificate of Insurance',
      titleAr: 'تأمين مسؤولية الناقل البري',
      detailEn:
        'Orient Insurance PJSC · Valid 21.09.2026 – 20.09.2027 · UAE Coverage up to AED 300,000 per occurrence / AED 1,000,000 aggregate.',
      detailAr:
        'أورينت للتأمين ش.م.ع · ساري 21.09.2026 – 20.09.2027 · تغطية داخل الإمارات بحد 300,000 درهم للحادث و1,000,000 درهم سنوياً.',
    },
  ];

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="bg-white text-slate-900">
      {/* 1. HERO BANNER */}
      <section className="relative min-h-[460px] sm:min-h-[520px] flex items-center bg-[#07111E] text-white overflow-hidden">
        <SafeImage
          src="/src/assets/images/about_passenger_fleet_hero_1796136050221.jpg"
          alt="GMG Transport LLC executive passenger transport fleet in the UAE"
          loading="eager"
          fetchPriority="high"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#07111E]/95 via-[#07111E]/80 to-[#07111E]/55"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 w-full">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F3D48B]">
              {isAr
                ? 'منذ 2022 · خدمات نقل الركاب في الإمارات'
                : 'Established 2022 · UAE Passenger Transport Services'}
            </p>

            {/* Language Switcher (English / Arabic RTL) */}
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white/10 border border-white/15 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'en' ? 'bg-[#D6A83E] text-[#07111E]' : 'text-slate-200 hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLang('ar')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'ar' ? 'bg-[#D6A83E] text-[#07111E]' : 'text-slate-200 hover:text-white'
                }`}
              >
                العربية
              </button>
            </div>
          </div>

          <div className="max-w-3xl space-y-4">
            <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[54px] leading-[1.08] tracking-tight text-white text-balance">
              {isAr ? 'عن شركة GMG للنقليات ذ.م.م' : 'About GMG Transport LLC'}
            </h1>
            <p className="font-display font-semibold text-xl sm:text-2xl text-[#F3D48B]">
              {isAr ? 'ننقلك بأمان، في كل مرة.' : 'Moving You Safely, Every Time.'}
            </p>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
              {isAr
                ? 'خدمات نقل ركاب احترافية في جميع أنحاء الإمارات العربية المتحدة بقيادة فريق يضم 12 سائقاً خبيراً وأسطول حديث متاح على مدار الساعة.'
                : 'Trusted passenger transport across Sharjah, Dubai, Abu Dhabi, and all seven Emirates—combining modern air-conditioned vehicles with 12 veteran drivers.'}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <a
                href={whatsappRideUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#D6A83E] hover:bg-[#e5ba54] text-[#07111E] text-sm font-bold transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{isAr ? 'احجز رحلتك عبر واتساب' : 'Book on WhatsApp'}</span>
              </a>
              <button
                type="button"
                onClick={() => onNavigate('/quote')}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{isAr ? 'اطلب عرض سعر' : 'Request a Quote'}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. OUR STORY */}
      <section id="our-story" className="scroll-mt-20 py-14 sm:py-16 border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
            {isAr ? 'قصتنا' : 'Our Story'}
          </p>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A] text-balance">
            {isAr
              ? 'أكثر من 4 سنوات من الثقة في نقل الركاب عبر الإمارات'
              : 'Founded in 2022 to Set a Higher Standard in UAE Passenger Transport'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm sm:text-base text-slate-700 leading-relaxed pt-1">
            <p>
              {isAr
                ? 'تأسست شركة GMG TRANSPORT LLC عام 2022 في دولة الإمارات لتقديم خدمات نقل ركاب آمنة وموثوقة واحترافية للأفراد والشركات والوفود. ومنذ انطلاقتنا، واصلنا النمو بخطى ثابتة من خلال الالتزام الصارم بسلامة المركبات والنظافة والدقة في المواعيد.'
                : 'GMG Transport LLC was founded in 2022 in the UAE to provide safe, reliable, and professional passenger transport for corporate teams, airport travelers, families, and event groups. Over four-plus years of steady growth, we built our reputation one punctual journey at a time.'}
            </p>
            <p>
              {isAr
                ? 'اليوم يقود عملياتنا فريق متكامل يضم 12 سائقاً محترفاً مدربين على طرق الإمارات وخدمة العملاء، مدعومين بغرفة عمليات تتابع كل رحلة من لحظة الانطلاق وحتى الوصول لضمان راحة وأمان كل راكب في كل رحلة.'
                : 'Today, our operations are powered by a dedicated team of 12 professional drivers who know every Emirates highway, hotel terminal, and business district. Every booking is backed by responsive customer care and a promise we honor daily: moving you safely, every time.'}
            </p>
          </div>
        </div>
      </section>

      {/* 3. MEET THE OWNER */}
      <section id="owner" className="scroll-mt-20 py-14 sm:py-16 bg-[#F2F5F8] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-white aspect-[4/3] lg:aspect-[4/4]">
                <SafeImage
                  src="/src/assets/images/about_founder_portrait_1796136050755.jpg"
                  alt="Founder and Owner of GMG Transport LLC standing beside company fleet vehicles"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>

            <div className="lg:col-span-7 space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
                  {isAr ? 'كلمة المؤسس' : 'Meet the Owner'}
                </p>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                  {isAr ? 'المؤسس والمدير العام — GMG Transport LLC' : 'Founder & Owner'}
                </h2>
                <p className="text-sm font-medium text-slate-600">
                  {isAr
                    ? 'خبرة أكثر من 5 سنوات في قطاع النقل والخدمات اللوجستية في الإمارات'
                    : '5+ Years of Hands-On Experience in the UAE Transport Industry'}
                </p>
              </div>

              <blockquote className="rounded-xl bg-white border border-slate-200 p-6 sm:p-7 space-y-4">
                <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                  {isAr
                    ? '«عندما أسست شركة GMG للنقليات في عام 2022 بعد خبرة تمتد لأكثر من خمس سنوات في قطاع النقل الإماراتي، كان هدفي بسيطاً: أن يشعر كل راكب وعائلة وشركة بالأمان التام والاحترام والالتزام في كل رحلة. إن سائقينا الاثني عشر هم واجهة الشركة، ونحرص شخصياً على أن تعكس كل مركبة نظافة وجودة تستحق ثقتكم.»'
                    : '“When I launched GMG Transport LLC in 2022 after more than five years in the UAE transport industry, my vision was straightforward: give every passenger, corporate team, and visiting family a ride they never have to worry about. Our 12 drivers treat every schedule as a personal promise—clean vehicles, calm roads, and punctual arrivals without shortcuts.”'}
                </p>
                <footer className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display italic font-semibold text-lg text-[#10243A]">
                    {isAr ? '— مؤسس ومالك شركة GMG للنقليات ذ.م.م' : '— Founder & Owner, GMG Transport LLC'}
                  </span>
                  <span className="text-xs text-slate-500">
                    {isAr ? 'تأسست عام 2022 · الإمارات' : 'Est. 2022 · United Arab Emirates'}
                  </span>
                </footer>
              </blockquote>
            </div>
          </div>
        </div>
      </section>

      {/* 4. OUR MISSION & VISION */}
      <section id="mission" className="scroll-mt-20 py-14 sm:py-16 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
              {isAr ? 'الرسالة والرؤية' : 'Purpose & Direction'}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              {isAr ? 'رسالتنا ورؤيتنا' : 'Our Mission & Vision'}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#10243A] text-[#F3D48B] flex items-center justify-center">
                <Target className="w-5 h-5" />
              </div>
              <h3 className="font-display font-bold text-xl text-[#10243A]">
                {isAr ? 'رسالتنا' : 'Our Mission'}
              </h3>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {isAr
                  ? 'تقديم خدمات نقل ركاب آمنة ومريحة ودقيقة المواعيد عبر أسطول حديث وسائقين محترفين وبأسعار واضحة تمنح عملاءنا راحة البال في كل تنقل.'
                  : 'To deliver safe, spotless, and punctual passenger journeys across the UAE with well-maintained vehicles, trained drivers, and clear upfront pricing.'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#10243A] text-white p-6 sm:p-8 space-y-3">
              <div className="w-10 h-10 rounded-lg bg-[#D6A83E] text-[#07111E] flex items-center justify-center">
                <Compass className="w-5 h-5" />
              </div>
              <h3 className="font-display font-bold text-xl text-white">
                {isAr ? 'رؤيتنا' : 'Our Vision'}
              </h3>
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                {isAr
                  ? 'أن نكون الخيار الأول والأكثر موثوقية لنقل الركاب والشركات والسياحة في دولة الإمارات عبر الابتكار المستمر والالتزام بأعلى معايير السلامة.'
                  : 'To be the UAE’s most trusted passenger transport partner for businesses, hospitality groups, and families—known for consistent safety and service warmth.'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. WHY CHOOSE US (6 Icon Cards) */}
      <section id="why-choose-us" className="scroll-mt-20 py-14 sm:py-16 bg-[#F2F5F8] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
              {isAr ? 'مزايا العمل معنا' : 'Why Choose Us'}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              {isAr ? 'لماذا يثق المسافرون والشركات بنا؟' : 'Six Pillars Behind Every Trip'}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {whyChooseCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.titleEn}
                  className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 hover:border-[#D6A83E]/60 transition-colors"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#10243A]/5 border border-[#10243A]/10 text-[#10243A] flex items-center justify-center">
                    <Icon className="w-5 h-5 text-[#B68924]" />
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#10243A]">
                    {isAr ? card.titleAr : card.titleEn}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {isAr ? card.descAr : card.descEn}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. MEET OUR DRIVERS (12 Cards Grid) */}
      <section id="drivers" className="scroll-mt-20 py-14 sm:py-16 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
                {isAr ? 'فريق القيادة' : 'Meet Our Drivers'}
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                {isAr
                  ? '12 سائقاً محترفاً بخدمتكم في كل إمارة'
                  : '12 Professional Drivers Dedicated to Your Safety'}
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              {isAr ? 'مرخصون ومعتمدون في الإمارات' : 'RTA & UAE Licensed Chauffeurs'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {driversList.map((drv) => {
              const hasVerifiedCredentials = Boolean(drv.licenseNumber || drv.phone);
              const rawPhoneDigits = (drv.phone || '').replace(/\D/g, '');
              const telHref = rawPhoneDigits
                ? rawPhoneDigits.startsWith('971')
                  ? `tel:+${rawPhoneDigits}`
                  : `tel:+971${rawPhoneDigits.replace(/^0+/, '')}`
                : undefined;

              return (
                <article
                  key={drv.id}
                  className="group rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-3.5 hover:border-[#D6A83E] transition-colors"
                >
                  <div className="aspect-square w-full rounded-xl overflow-hidden border border-slate-200 bg-[#0B192C]">
                    {drv.photoUrl ? (
                      <SafeImage
                        src={drv.photoUrl}
                        alt={`${drv.nameEn} - GMG Transport LLC Driver`}
                        loading="eager"
                        className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <DriverAvatarSvg id={drv.id} accentHue={drv.accentHue} />
                    )}
                  </div>

                  {hasVerifiedCredentials ? (
                    <div className="space-y-2.5">
                      <h3 className="font-display font-bold text-lg text-[#10243A]">
                        {isAr ? drv.nameAr : drv.nameEn}
                      </h3>

                      <dl className="divide-y divide-slate-100 border-t border-slate-100 text-xs">
                        {drv.licenseNumber && (
                          <div className="py-1.5 flex items-center justify-between gap-2">
                            <dt className="text-slate-500 font-medium">
                              {isAr ? 'رقم الرخصة' : 'License No.'}
                            </dt>
                            <dd className="font-mono font-bold text-[#10243A] tabular-nums">
                              {drv.licenseNumber}
                            </dd>
                          </div>
                        )}
                        {drv.phone && (
                          <div className="py-1.5 flex items-center justify-between gap-2">
                            <dt className="text-slate-500 font-medium">
                              {isAr ? 'رقم الهاتف' : 'Phone'}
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
                    </div>
                  ) : drv.photoUrl ? (
                    <div className="space-y-1.5">
                      <h3 className="font-display font-bold text-lg text-[#10243A]">
                        {isAr ? drv.nameAr : drv.nameEn}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {isAr ? 'بانتظار تحديث بيانات الرخصة والهاتف' : 'License & phone details pending'}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-display font-bold text-base text-[#10243A]">
                          {isAr ? drv.nameAr : drv.nameEn}
                        </h3>
                        <span className="font-mono text-xs font-semibold text-[#B68924] tabular-nums">
                          {isAr ? `${drv.expYears} سنوات خبرة` : `${drv.expYears} yrs exp`}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-slate-500">
                        {isAr ? `اللغات: ${drv.languagesAr}` : `Languages: ${drv.languagesEn}`}
                      </p>

                      <p className="text-xs text-slate-700 leading-relaxed pt-1">
                        {isAr ? drv.bioAr : drv.bioEn}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. NUMBERS SECTION (Animated Counters) */}
      <section className="py-14 sm:py-16 bg-[#10243A] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 text-center">
            <div className="p-5 rounded-xl bg-white/5 border border-white/10 space-y-1">
              <p className="font-display font-bold text-3xl sm:text-4xl text-[#F3D48B] tabular-nums">
                <AnimatedCounter target={2022} animateFromZero={false} />
              </p>
              <p className="text-xs sm:text-sm text-slate-200 font-medium">
                {isAr ? 'سنة التأسيس' : 'Established'}
              </p>
            </div>

            <div className="p-5 rounded-xl bg-white/5 border border-white/10 space-y-1">
              <p className="font-display font-bold text-3xl sm:text-4xl text-white tabular-nums">
                <AnimatedCounter target={12} />
              </p>
              <p className="text-xs sm:text-sm text-slate-200 font-medium">
                {isAr ? 'سائقاً محترفاً' : 'Professional Drivers'}
              </p>
            </div>

            <div className="p-5 rounded-xl bg-white/5 border border-white/10 space-y-1">
              <p className="font-display font-bold text-3xl sm:text-4xl text-[#F3D48B] tabular-nums">
                <AnimatedCounter target={500} suffix="+" />
              </p>
              <p className="text-xs sm:text-sm text-slate-200 font-medium">
                {isAr ? 'عميل سعيد' : 'Happy Customers'}
              </p>
            </div>

            <div className="p-5 rounded-xl bg-white/5 border border-white/10 space-y-1">
              <p className="font-display font-bold text-3xl sm:text-4xl text-white tabular-nums">
                <AnimatedCounter target={2400} suffix="+" formatComma />
              </p>
              <p className="text-xs sm:text-sm text-slate-200 font-medium">
                {isAr ? 'رحلة منجزة' : 'Trips Completed'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 8. OUR FLEET (4 Vehicle Cards) */}
      <section id="fleet" className="scroll-mt-20 py-14 sm:py-16 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
                {isAr ? 'أسطولنا الحديث' : 'Our Fleet'}
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                {isAr
                  ? 'مركبات حديثة تناسب الأفراد والشركات والمجموعات'
                  : 'Vehicles Sized for Private, Corporate & Group Travel'}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/fleet')}
              className="text-sm font-semibold text-[#10243A] hover:text-[#B68924] transition-colors cursor-pointer"
            >
              {isAr ? 'استعراض كامل الأسطول ←' : 'Explore Full Fleet →'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {fleetList.map((vehicle) => (
              <article
                key={vehicle.id}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden">
                  <SafeImage
                    src={vehicle.image}
                    alt={vehicle.alt}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <h3 className="font-display font-bold text-base text-[#10243A]">
                      {isAr ? vehicle.nameAr : vehicle.nameEn}
                    </h3>
                    <p className="text-xs font-mono font-semibold text-[#B68924]">
                      {isAr ? vehicle.capacityAr : vehicle.capacityEn}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed pt-1">
                      {isAr ? vehicle.descAr : vehicle.descEn}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 9. CUSTOMER REVIEWS */}
      <section id="reviews" className="scroll-mt-20 py-14 sm:py-16 bg-[#F2F5F8] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
              {isAr ? 'آراء العملاء' : 'Customer Reviews'}
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              {isAr ? 'ماذا يقول عملاؤنا في الإمارات' : 'Trusted by Passengers & Corporate Teams'}
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {reviewsList.map((review) => (
              <article
                key={review.id}
                className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-1 text-[#D6A83E]" aria-label="5 out of 5 stars">
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star key={idx} className="w-4 h-4 fill-current" />
                    ))}
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">
                    “{isAr ? review.quoteAr : review.quoteEn}”
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-200">
                  <p className="font-display font-bold text-sm text-[#10243A]">{review.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isAr ? review.roleAr : review.roleEn}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 10. LICENSES & OFFICIAL DOCUMENTS */}
      <section id="licenses" className="scroll-mt-20 py-14 sm:py-16 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
                {isAr ? 'التراخيص والوثائق الرسمية' : 'Licenses, VAT & Insurance Documents'}
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                {isAr
                  ? 'وثائق رسمية وتأمين معتمد في الإمارات'
                  : 'Licensed, VAT-Registered & Insured UAE Operator'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/documents')}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-300 hover:border-[#D6A83E] bg-white text-xs font-semibold text-[#10243A] cursor-pointer transition-colors"
            >
              <FileCheck2 className="w-4 h-4 text-[#B68924]" />
              <span>{isAr ? 'صفحة وثائق الاعتماد' : 'Open Full Compliance Page'}</span>
            </button>
          </div>

          <OfficialDocumentsSection lang={lang} />
        </div>
      </section>

      {/* 11. CALL TO ACTION ("Book Your Ride Today") */}
      <section className="py-14 sm:py-16 bg-[#07111E] text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F3D48B]">
            <Award className="w-4 h-4" />
            <span>{isAr ? 'حجز فوري على مدار الساعة' : '24/7 UAE Dispatch Desk'}</span>
          </div>
          <h2 className="font-display font-bold text-3xl sm:text-4xl text-white">
            {isAr ? 'احجز رحلتك اليوم' : 'Book Your Ride Today'}
          </h2>
          <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
            {isAr
              ? 'تواصل معنا مباشرة عبر واتساب أو الهاتف أو البريد الإلكتروني للحصول على تأكيد فوري وتفاصيل السائق والمركبة.'
              : 'Need an airport pickup, corporate staff shuttle, or private group coach? Reach our Sharjah & Dubai dispatch desk directly.'}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
            <a
              href={whatsappRideUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[46px] inline-flex items-center gap-2 px-6 py-3 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{isAr ? 'واتساب: 8715 272 50 971+' : `WhatsApp ${phoneDisplay}`}</span>
            </a>

            <a
              href={phoneTel}
              className="min-h-[46px] inline-flex items-center gap-2 px-6 py-3 rounded-md bg-[#D6A83E] hover:bg-[#e5ba54] text-[#07111E] text-sm font-bold transition-colors whitespace-nowrap"
            >
              <Phone className="w-4 h-4" />
              <span>{isAr ? 'اتصل الآن' : `Call ${phoneDisplay}`}</span>
            </a>

            <a
              href="mailto:gmgtpt2022@gmail.com"
              className="min-h-[46px] inline-flex items-center gap-2 px-6 py-3 rounded-md bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <Mail className="w-4 h-4" />
              <span>gmgtpt2022@gmail.com</span>
            </a>

            {emailAddress.trim().toLowerCase() !== 'gmgtpt2022@gmail.com' && (
              <a
                href={`mailto:${emailAddress}`}
                className="min-h-[46px] inline-flex items-center gap-2 px-6 py-3 rounded-md bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <Mail className="w-4 h-4" />
                <span>{emailAddress}</span>
              </a>
            )}
          </div>
        </div>
      </section>

      {/* 12. LOCATION, WORKING HOURS, SOCIAL LINKS & INTERACTIVE MAP */}
      <section className="py-14 sm:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-[#F2F5F8] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
                  {isAr ? 'مقرنا ومناطق الخدمة' : 'Visit & Contact GMG Transport'}
                </p>
                <h2 className="font-display font-bold text-2xl text-[#10243A] mt-1">
                  GMG TRANSPORT LLC
                </h2>
              </div>

              <div className="space-y-3.5 text-sm text-slate-700">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#B68924] shrink-0 mt-1" />
                  <span>{content.office_address || locationText}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-[#B68924] shrink-0" />
                  <a href={phoneTel} className="font-mono text-xs font-semibold hover:underline">
                    {phoneDisplay}
                  </a>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#B68924] shrink-0" />
                  <a href={`mailto:${emailAddress}`} className="hover:underline">
                    {emailAddress}
                  </a>
                </div>
                <div className="flex items-start gap-3">
                  <Calendar className="w-4 h-4 text-[#B68924] shrink-0 mt-1" />
                  <div className="text-xs sm:text-sm space-y-0.5">
                    <p className="font-semibold text-[#10243A]">
                      {isAr ? 'ساعات العمل والتشغيل:' : 'Working Hours:'}
                    </p>
                    <p>
                      {isAr
                        ? 'عمليات النقل والتنسيق: يومياً 24 ساعة · المكتب: 08:00 ص – 08:00 م'
                        : 'Trip Dispatch: Open 24/7 · Office Desk: Mon–Sun 08:00 AM – 08:00 PM GST'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {isAr ? 'تابعنا وتواصل معنا' : 'Connect With Us'}
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={whatsappRideUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white border border-slate-200 hover:border-[#D6A83E] text-xs font-semibold text-[#10243A] transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href="https://www.instagram.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white border border-slate-200 hover:border-[#D6A83E] text-xs font-semibold text-[#10243A] transition-colors"
                >
                  <Instagram className="w-3.5 h-3.5 text-[#B68924]" />
                  <span>Instagram</span>
                </a>
                <a
                  href="https://www.linkedin.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white border border-slate-200 hover:border-[#D6A83E] text-xs font-semibold text-[#10243A] transition-colors"
                >
                  <Linkedin className="w-3.5 h-3.5 text-[#10243A]" />
                  <span>LinkedIn</span>
                </a>
                <button
                  type="button"
                  onClick={() => onNavigate('/flyer')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#10243A] text-white hover:bg-[#193555] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Car className="w-3.5 h-3.5 text-[#F3D48B]" />
                  <span>{isAr ? 'ملف الشركة A4' : 'Company Flyer'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between gap-3">
            <UAEHubsMap heightClass="h-[340px] lg:h-full min-h-[340px]" />
          </div>
        </div>
      </section>
    </div>
  );
}
