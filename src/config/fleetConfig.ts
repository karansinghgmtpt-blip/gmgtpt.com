/**
 * Our Fleet Page Configuration & Modular Data
 * -------------------------------------------
 * Edit animation timings, brand colors, fleet counts, and vehicle specs here.
 */

export const FLEET_COLORS = {
  navy: '#10243A',
  navyDeep: '#07111E',
  navyMid: '#193555',
  gold: '#D6A83E',
  goldSoft: '#F3D48B',
  surfaceLight: '#F2F5F8',
  white: '#FFFFFF',
  borderLight: '#E2E8F0',
} as const;

// Animation timings (seconds): UI 200-600ms, coupling/drive up to 1500ms
export const FLEET_TIMING = {
  fast: 0.22,
  ui: 0.36,
  reveal: 0.48,
  stagger: 0.09, // 90ms stagger (within 80-120ms budget)
  coupleDrive: 1.4,
} as const;

export const FLEET_EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const FLEET_SPRING = {
  type: 'spring' as const,
  stiffness: 200,
  damping: 20,
};

export type TruckHotspotId =
  | 'cab'
  | 'engine'
  | 'fifthWheel'
  | 'twistLocks'
  | 'axles'
  | 'tracker';

export type TruckHighlightTarget = TruckHotspotId | 'container';

export function makeFleetStagger(reduced: boolean, staggerSec: number = FLEET_TIMING.stagger) {
  return {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: reduced ? 0 : staggerSec,
      },
    },
  };
}

export function makeFleetReveal(reduced: boolean, isCompact: boolean) {
  const offset = reduced ? 0 : isCompact ? 16 : 30;
  return {
    hidden: { opacity: reduced ? 1 : 0, y: offset },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduced ? 0 : FLEET_TIMING.reveal,
        ease: FLEET_EASE_OUT,
      },
    },
  };
}

/** Hero Count-Up Statistics (edit numbers here) */
export const FLEET_HERO_STATS = [
  { id: 'movers', endValue: 10, suffix: '', labelEn: 'Trucks (Prime Movers)', labelAr: 'شاحنات (رؤوس جر)' },
  { id: 'trailers', endValue: 15, suffix: '', labelEn: 'Trailers', labelAr: 'مقطورات حاويات' },
  { id: 'age', endValue: 3, suffix: ' yrs', labelEn: 'Avg Fleet Age', labelAr: 'متوسط عمر الأسطول' },
  { id: 'dispatch', staticText: '24/7', labelEn: 'Dispatch', labelAr: 'تشغيل مستمر' },
  { id: 'ontime', endValue: 98, suffix: '%', labelEn: 'On-Time Delivery', labelAr: 'التزام بالمواعيد' },
];

/** Section 1: Three Core Vehicle Categories */
export interface FleetVehicleCategory {
  id: 'prime-mover' | 'trailer-20ft' | 'trailer-40ft';
  badgeEn: string;
  badgeAr: string;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  bestForEn?: string;
  bestForAr?: string;
  specs: Array<{ labelEn: string; labelAr: string; valueEn: string; valueAr: string }>;
  featuresEn: string[];
  featuresAr: string[];
  containerSizeLink?: '20ft' | '40ft';
}

export const FLEET_VEHICLES: FleetVehicleCategory[] = [
  {
    id: 'prime-mover',
    badgeEn: '6x4 / 4x2 Heavy Tractor',
    badgeAr: 'رأس تريلا ثقيل 6x4 / 4x2',
    titleEn: 'Prime Mover (Tractor Head)',
    titleAr: 'رأس الشاحنة (Prime Mover)',
    subtitleEn:
      'Heavy-duty 6x4 and 4x2 tractor units based in Dubai, UAE, engineered for high-GCW port shuttles and cross-border Oman port-yard drop-offs.',
    subtitleAr:
      'وحدات جر ثقيلة مقرها دبي، مصممة لنقل الحاويات من الموانئ والرحلات العابرة للحدود لإنزال الحاويات داخل ساحات موانئ عُمان.',
    specs: [
      { labelEn: 'Drivetrain', labelAr: 'نظام الدفع', valueEn: '6x4 & 4x2 Heavy Tractor', valueAr: '6x4 و 4x2 ثقيل' },
      { labelEn: 'Fleet Makes', labelAr: 'الطرازات', valueEn: 'Volvo FH / Scania / Mercedes / Howo', valueAr: 'فولفو / سكانيا / مرسيدس' },
      { labelEn: 'Engine Output', labelAr: 'قوة المحرك', valueEn: '460 – 540 HP Euro 5', valueAr: '460 – 540 حصان' },
      { labelEn: 'GCW Rating', labelAr: 'الوزن الإجمالي', valueEn: 'Up to 65,000 kg', valueAr: 'حتى 65,000 كجم' },
    ],
    featuresEn: ['Air-conditioned sleeper cab', 'Live GPS tracking', 'Speed limiter', 'Dual dash cam'],
    featuresAr: ['مقصورة مكيفة', 'تتبع GPS مباشر', 'محدد سرعة', 'كاميرا أمامية'],
  },
  {
    id: 'trailer-20ft',
    badgeEn: '1 × 20ft ISO Chassis',
    badgeAr: 'شاسيه حاوية 20 قدم',
    titleEn: '20ft Container Trailer',
    titleAr: 'مقطورة حاوية 20 قدم',
    subtitleEn:
      'Reinforced skeletal chassis built for dense 20ft port containers with locked ISO corner castings.',
    subtitleAr:
      'شاسيه هيكلي مقوى لحمل حاوية 20 قدم واحدة مع أقفال أمان قياسية.',
    bestForEn: 'Best for: dense and heavy cargo (steel, tiles, machinery, FMCG pallets)',
    bestForAr: 'الأنسب لـ: البضائع الثقيلة والكثيفة (الحديد، السيراميك، الآلات، الطبليات)',
    specs: [
      { labelEn: 'Configuration', labelAr: 'السعة', valueEn: '1 × 20ft ISO Container', valueAr: '1 × حاوية 20 قدم' },
      { labelEn: 'Axle Setup', labelAr: 'المحاور', valueEn: 'Tandem / Tri-Axle Heavy', valueAr: 'محورين / 3 محاور ثقيلة' },
      { labelEn: 'Max Payload', labelAr: 'الحمولة القصوى', valueEn: '28.2 Tons (28,200 kg)', valueAr: '28.2 طن' },
      { labelEn: 'Securing', labelAr: 'التثبيت', valueEn: '4 Heavy ISO Twist Locks', valueAr: '4 أقفال Twist Locks' },
    ],
    featuresEn: ['4 ISO twist locks', 'ABS air braking', 'Reinforced kingpin', 'Port terminal ready'],
    featuresAr: ['4 أقفال حاويات', 'نظام فرامل ABS', 'هيكل مقوى', 'جاهز للموانئ'],
    containerSizeLink: '20ft',
  },
  {
    id: 'trailer-40ft',
    badgeEn: '1 × 40ft / High Cube',
    badgeAr: 'شاسيه 40 قدم / High Cube',
    titleEn: '40ft Container Trailer',
    titleAr: 'مقطورة حاوية 40 قدم',
    subtitleEn:
      'Full-length and extendable skeletal trailers carrying 40ft standard, 40ft High Cube, or 2 × 20ft tandem loads.',
    subtitleAr:
      'مقطورات هيكلية طويلة وقابلة للتمديد لحاويات 40 قدم العادية وHigh Cube أو حاويتين 20 قدم.',
    bestForEn: 'Best for: bulk and volume shipments (and 2 × 20ft extendable combos)',
    bestForAr: 'الأنسب لـ: الشحنات الكبيرة والحجمية (مع خيار حاويتين 20 قدم)',
    specs: [
      { labelEn: 'Configuration', labelAr: 'السعة', valueEn: '1 × 40ft / HC (or 2 × 20ft)', valueAr: '1 × 40 قدم / High Cube' },
      { labelEn: 'Axle Setup', labelAr: 'المحاور', valueEn: 'Tri-Axle Air Suspension', valueAr: '3 محاور تعليق هوائي' },
      { labelEn: 'Max Payload', labelAr: 'الحمولة القصوى', valueEn: '30.0 Tons (30,000 kg)', valueAr: '30.0 طن' },
      { labelEn: 'Securing', labelAr: 'التثبيت', valueEn: '8–12 Multi-Point Twist Locks', valueAr: 'أقفال متعددة النقاط' },
    ],
    featuresEn: ['40ft High Cube ready', '2 × 20ft tandem option', 'Tri-axle stability', 'Oman border certified'],
    featuresAr: ['يدعم High Cube', 'خيار حاويتين 20 قدم', 'ثبات 3 محاور', 'معتمد لعبور عُمان'],
    containerSizeLink: '40ft',
  },
];

/** Section 2: 20ft vs 40ft Specifications Comparison (with 3D part mapping) */
export interface SpecComparisonRow {
  id: string;
  specEn: string;
  specAr: string;
  val20En: string;
  val20Ar: string;
  val40En: string;
  val40Ar: string;
  highlightPart: TruckHighlightTarget;
}

export const FLEET_SPECS_COMPARE: SpecComparisonRow[] = [
  {
    id: 'internal-len',
    specEn: 'Container Internal Length',
    specAr: 'الطول الداخلي للحاوية',
    val20En: '5.90 m (19 ft 4 in)',
    val20Ar: '5.90 م',
    val40En: '12.03 m (39 ft 6 in)',
    val40Ar: '12.03 م (40 قدم)',
    highlightPart: 'container',
  },
  {
    id: 'payload',
    specEn: 'Payload Capacity',
    specAr: 'سعة الحمولة الصافية',
    val20En: 'Up to 28,200 kg (28.2 Tons)',
    val20Ar: 'حتى 28.2 طن',
    val40En: 'Up to 30,000 kg (30.0 Tons)',
    val40Ar: 'حتى 30.0 طن',
    highlightPart: 'twistLocks',
  },
  {
    id: 'trailer-len',
    specEn: 'Trailer Length',
    specAr: 'طول المقطورة',
    val20En: '7.2 m Skeletal Chassis',
    val20Ar: '7.2 م شاسيه هيكلي',
    val40En: '12.5 m Skeletal / Extendable',
    val40Ar: '12.5 م شاسيه طويل',
    highlightPart: 'fifthWheel',
  },
  {
    id: 'axles',
    specEn: 'Axle Configuration',
    specAr: 'تكوين المحاور',
    val20En: 'Tandem / Tri-Axle Heavy',
    val20Ar: 'ثنائي / ثلاثي المحاور',
    val40En: 'Tri-Axle Air Suspension',
    val40Ar: 'ثلاثي المحاور هوائي',
    highlightPart: 'axles',
  },
  {
    id: 'ideal-cargo',
    specEn: 'Ideal Cargo',
    specAr: 'البضائع المثالية',
    val20En: 'Dense cargo: steel, tiles, machinery, pallets',
    val20Ar: 'بضائع كثيفة وثقيلة (حديد، سيراميك، آلات)',
    val40En: 'Bulk, volume cargo & 40ft High Cube loads',
    val40Ar: 'شحنات حجمية وكبيرة وHigh Cube',
    highlightPart: 'cab',
  },
  {
    id: 'oman',
    specEn: 'Cross-Border to Oman',
    specAr: 'العبور الحدودي إلى عُمان',
    val20En: 'Yes (UAE–Oman permitted)',
    val20Ar: 'نعم (بتصاريح عبور)',
    val40En: 'Yes (UAE–Oman permitted)',
    val40Ar: 'نعم (بتصاريح عبور)',
    highlightPart: 'tracker',
  },
];

export const FLEET_HOTSPOTS: Array<{
  id: TruckHotspotId;
  titleEn: string;
  titleAr: string;
  specEn: string;
  specAr: string;
  /** Base 3D coordinates for 20ft vs 40ft container length */
  pos20: [number, number, number];
  pos40: [number, number, number];
}> = [
  {
    id: 'cab',
    titleEn: 'A/C Sleeper Cab',
    titleAr: 'مقصورة القيادة المكيفة',
    specEn: 'Ergonomic heavy cab with dash cam, safety harness & defensive-driver HUD.',
    specAr: 'مقصورة مكيفة مزودة بكاميرا أمامية وأنظمة سلامة للسائق.',
    pos20: [-2.1, 1.55, 0.5],
    pos40: [-2.7, 1.55, 0.5],
  },
  {
    id: 'engine',
    titleEn: '460–540 HP Diesel Engine',
    titleAr: 'محرك ديزل 460–540 حصان',
    specEn: 'High-torque Euro 5 drivetrain built for full 65T GCW climbs & desert heat.',
    specAr: 'محرك عالي العزم مهيأ للأوزان الثقيلة وأجواء الخليج.',
    pos20: [-2.65, 0.95, 0.2],
    pos40: [-3.25, 0.95, 0.2],
  },
  {
    id: 'fifthWheel',
    titleEn: 'Heavy Fifth Wheel Coupling',
    titleAr: 'قرص القطر الخامس (Fifth Wheel)',
    specEn: '2-inch / 3.5-inch heavy forged kingpin coupling locking tractor to chassis.',
    specAr: 'قفل ربط فولاذي ثقيل بين رأس الشاحنة والمقطورة.',
    pos20: [-1.25, 0.72, 0],
    pos40: [-1.85, 0.72, 0],
  },
  {
    id: 'twistLocks',
    titleEn: 'ISO Container Twist Locks',
    titleAr: 'أقفال تثبيت الحاويات (Twist Locks)',
    specEn: 'Forged corner twist locks securing 20ft, 40ft, and 40ft HC containers.',
    specAr: 'أقفال زاوية فولاذية لتأمين حاويات 20 و40 قدم.',
    pos20: [0.35, 0.7, 0.6],
    pos40: [0.85, 0.7, 0.6],
  },
  {
    id: 'axles',
    titleEn: 'Tri-Axle Heavy Bogie',
    titleAr: 'محاور خلفية ثلاثية ثقيلة',
    specEn: 'Air-suspension heavy axles with ABS braking & axle-load compliance.',
    specAr: 'محاور بتعليق هوائي وفرامل ABS متوافقة مع الأوزان القانونية.',
    pos20: [0.95, 0.36, 0.62],
    pos40: [2.1, 0.36, 0.62],
  },
  {
    id: 'tracker',
    titleEn: 'Live GPS & Telemetry Unit',
    titleAr: 'جهاز تتبع GPS مباشر',
    specEn: '24/7 geofenced port gate telemetry, speed monitoring & live ETA links.',
    specAr: 'تتبع لحظي للمسار وسرعة الشاحنة وتنبيهات الوصول.',
    pos20: [-1.8, 2.02, 0],
    pos40: [-2.4, 2.02, 0],
  },
];

/** Section 3: Safety, Compliance & Maintenance */
export const FLEET_SAFETY_ITEMS = [
  {
    id: 'servicing',
    titleEn: 'Regular scheduled servicing and pre-trip inspections',
    titleAr: 'صيانة دورية مجدولة وفحص شامل قبل كل رحلة',
    detailEn: 'Preventive 10,000 km workshop checks on brakes, tires, twist locks, and couplings.',
    detailAr: 'فحص وقائي منتظم للفرامل والإطارات وأقفال الحاويات قبل الانطلاق.',
  },
  {
    id: 'regulations',
    titleEn: 'Compliance with UAE and Oman road transport regulations and valid permits',
    titleAr: 'امتثال كامل لأنظمة النقل البري في الإمارات وعُمان مع تصاريح سارية',
    detailEn: 'RTA, ITC Abu Dhabi, DP World port passes, and Oman Royal Police cross-border permits.',
    detailAr: 'تصاريح موانئ دبي وأبوظبي وتصاريح العبور الحدودي إلى سلطنة عُمان.',
  },
  {
    id: 'insurance',
    titleEn: 'Insurance coverage for cargo and vehicles',
    titleAr: 'تأمين شامل للشاحنات والبضائع المنقولة',
    detailEn: 'Commercial fleet comprehensive motor coverage plus goods-in-transit protection.',
    detailAr: 'تغطية تأمينية تجارية شاملة للأسطول وحماية البضائع أثناء النقل.',
  },
  {
    id: 'drivers',
    titleEn: 'Driver training, rest-hour compliance, and defensive driving',
    titleAr: 'تدريب السائقين والالتزام بساعات الراحة والقيادة الوقائية',
    detailEn: 'UAE heavy-vehicle licensed drivers certified in container lashing and port safety.',
    detailAr: 'سائقون مرخصون للنقل الثقيل ومدربون على تأمين الحاويات وسلامة الموانئ.',
  },
  {
    id: 'gps',
    titleEn: 'Real-time GPS tracking and live status updates for customers',
    titleAr: 'تتبع GPS فوري وتحديثات حالة مباشرة للعملاء',
    detailEn: 'Instant gate-out, border-clearance, and arrival alerts linked to your booking ref.',
    detailAr: 'إشعارات فورية للخروج من الميناء والعبور الحدودي والوصول.',
  },
  {
    id: 'overweight',
    titleEn: 'Overweight and special permit handling: Yes',
    titleAr: 'استخراج تصاريح الأوزان الزائدة والتصاريح الخاصة: نعم',
    detailEn: 'We coordinate RTA/ITC heavy-load road permits and route approvals when required.',
    detailAr: 'ننسق استخراج تصاريح الحمولة الزائدة والموافقات المرورية عند الحاجة.',
  },
];

/** Section 4: Technology & Tracking Highlights */
export const FLEET_TECH_ITEMS = [
  {
    id: 'live-gps',
    titleEn: 'Live GPS Tracking',
    titleAr: 'تتبع GPS مباشر',
    descEn: 'Continuous truck positioning from Dubai, Jebel Ali, Khalifa Port, and cross-border Oman port corridors.',
    descAr: 'متابعة لحظية لموقع الشاحنة على مدار الساعة.',
  },
  {
    id: 'route-monitor',
    titleEn: 'Route Monitoring',
    titleAr: 'مراقبة المسار',
    descEn: 'Speed limiter oversight, border checkpoint telemetry, and geofenced terminal logs.',
    descAr: 'مراقبة السرعة ونقاط العبور الجمركي والموانئ.',
  },
  {
    id: 'notifications',
    titleEn: 'Delivery Status Notifications',
    titleAr: 'إشعارات حالة التوصيل',
    descEn: 'Proactive dispatcher alerts at port gate-out, border clearance, and arrival.',
    descAr: 'تحديثات فورية عند الخروج من الميناء والتسليم.',
  },
  {
    id: 'epod',
    titleEn: 'Digital Proof of Delivery (e-POD)',
    titleAr: 'إثبات تسليم رقمي (e-POD)',
    descEn: 'Signed delivery notes and container condition photos uploaded immediately upon drop-off.',
    descAr: 'رفع بوليصة التسليم الموقعة وصور الحاوية فور التفريغ.',
  },
];

/** Section 6: Fleet FAQ */
export const FLEET_FAQS = [
  {
    qEn: 'What container sizes do you transport?',
    aEn: '20ft and 40ft containers — including standard 20ft ISO chassis, 40ft standard trailers, and 40ft High Cube units.',
    qAr: 'ما أحجام الحاويات التي تنقلونها؟',
    aAr: 'حاويات 20 قدم و40 قدم، بما في ذلك حاويات 40 قدم High Cube.',
  },
  {
    qEn: 'How old is your fleet?',
    aEn: 'Our active container fleet maintains an average age of 3 years, with preventive workshop inspections completed prior to every dispatch.',
    qAr: 'ما هو متوسط عمر أسطولكم؟',
    aAr: 'يبلغ متوسط عمر أسطولنا نحو 3 سنوات مع صيانة وقائية وفحص دوري قبل كل رحلة.',
  },
  {
    qEn: 'Are your trucks GPS tracked?',
    aEn: 'Yes. Every prime mover is equipped with live GPS telemetry, speed limiters, and dispatch status updates.',
    qAr: 'هل شاحناتكم مزودة بتتبع GPS؟',
    aAr: 'نعم، جميع الشاحنات مزودة بتتبع GPS مباشر وتنبيهات فورية لحالة الرحلة.',
  },
  {
    qEn: 'Do your trucks go to Oman?',
    aEn: 'Yes, for port-yard container drop-off (grounding) only. Our trucks cross the UAE border into Oman ports such as Muscat Port, Salalah Port, Sohar Port, and Duqm Port solely to enter the port yard, ground the container, and return to the UAE. We do not carry out full inland transport operations or pick up/deliver cargo beyond the Oman port yard.',
    qAr: 'هل تصل شاحناتكم إلى سلطنة عُمان؟',
    aAr: 'نعم، لإنزال الحاويات داخل ساحة الميناء فقط. تعبر شاحناتنا الحدود إلى موانئ عُمان (مثل ميناء مسقط وصلالة وصحار والدقم) للدخول إلى ساحة الميناء وإنزال الحاوية والعودة إلى الإمارات، ولا نقوم بالنقل الداخلي أو استلام وتسليم البضائع خارج ساحة الميناء.',
  },
  {
    qEn: 'Are drivers licensed and trained for heavy vehicles?',
    aEn: 'Yes. All drivers hold valid UAE heavy-truck licenses, port gate passes, and defensive driving & twist-lock safety certification.',
    qAr: 'هل السائقون مرخصون ومدربون للمركبات الثقيلة؟',
    aAr: 'نعم، جميع السائقين يحملون رخص قيادة ثقيلة سارية وتصاريح موانئ وتدريب سلامة.',
  },
  {
    qEn: 'Can I book a dedicated truck for a long-term contract?',
    aEn: 'Yes. We offer monthly and annual dedicated prime mover and chassis contracts for factories, importers, and freight forwarders.',
    qAr: 'هل يمكن حجز شاحنة مخصصة لعقد طويل الأجل؟',
    aAr: 'نعم، نوفر عقوداً شهرية وسنوية مخصصة للمصانع والمستوردين وشركات الشحن.',
  },
];
