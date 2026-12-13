/**
 * Coverage Areas Page Configuration & Modular Animation Presets
 * -------------------------------------------------------------
 * Adjust timings, brand colors, spring physics, and UAE/Oman port lists here.
 */

export const COVERAGE_COLORS = {
  navy: '#10243A',
  navyDeep: '#07111E',
  navyMid: '#193555',
  gold: '#D6A83E',
  goldSoft: '#F3D48B',
  surfaceLight: '#F2F5F8',
  white: '#FFFFFF',
  borderLight: '#E2E8F0',
  slateMuted: '#64748B',
} as const;

// Animation timings (seconds): UI 200-600ms, route & truck travel up to 1500ms
export const COVERAGE_TIMING = {
  fast: 0.22,
  ui: 0.36,
  reveal: 0.48,
  stagger: 0.09, // 90ms stagger (within 80-120ms budget)
  routeDraw: 1.35,
  truckTravel: 1.45,
} as const;

export const COVERAGE_EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const COVERAGE_SPRING = {
  type: 'spring' as const,
  stiffness: 200,
  damping: 20,
};

export function rtlSign(isRtl: boolean): number {
  return isRtl ? -1 : 1;
}

export function makeCoverageStagger(reduced: boolean, staggerSec: number = COVERAGE_TIMING.stagger) {
  return {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: reduced ? 0 : staggerSec,
      },
    },
  };
}

export function makeCoverageReveal(reduced: boolean, isCompact: boolean) {
  const offset = reduced ? 0 : isCompact ? 16 : 30;
  return {
    hidden: { opacity: reduced ? 1 : 0, y: offset },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduced ? 0 : COVERAGE_TIMING.reveal,
        ease: COVERAGE_EASE_OUT,
      },
    },
  };
}

export interface EmirateCoverageItem {
  id: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  portsAndAreas: string[];
  portsAndAreasAr: string[];
  /** Approximate map coordinates in 3D scene space [x, z] & 2D SVG [x, y] */
  coords3d: [number, number];
  svgPin: [number, number];
  /** Extrusion tint shade for 3D map distinction */
  regionColor: number;
}

/**
 * Editable UAE Coverage List (7 Emirates)
 * Update ports, zones, or 1-line summaries here.
 */
export const EMIRATES_COVERAGE: EmirateCoverageItem[] = [
  {
    id: 'dubai',
    nameEn: 'Dubai',
    nameAr: 'دبي',
    descriptionEn:
      'Dedicated 20ft & 40ft port shuttles, free-zone container transfers, and industrial warehouse deliveries.',
    descriptionAr:
      'نقل متواصل للحاويات 20 و40 قدم بين الموانئ والمناطق الحرة ومستودعات دبي.',
    portsAndAreas: [
      'Jebel Ali Port',
      'Jebel Ali Free Zone (JAFZA)',
      'Dubai Investments Park',
      'Al Quoz',
      'Ras Al Khor',
      'Port Rashid',
    ],
    portsAndAreasAr: [
      'ميناء جبل علي',
      'منطقة جبل علي الحرة (جافزا)',
      'مجمع دبي للاستثمار',
      'القوز الصناعية',
      'رأس الخور',
      'ميناء راشد',
    ],
    coords3d: [-1.1, -0.35],
    svgPin: [255, 198],
    regionColor: 0x1b3a5c,
  },
  {
    id: 'abu-dhabi',
    nameEn: 'Abu Dhabi',
    nameAr: 'أبوظبي',
    descriptionEn:
      'Heavy-duty container linehaul serving deepwater terminals, industrial zones, and inland Al Ain corridors.',
    descriptionAr:
      'خطوط نقل حاويات ثقيلة تربط الموانئ العميقة والمناطق الصناعية ومدينة العين.',
    portsAndAreas: [
      'Khalifa Port',
      'KIZAD',
      'Mussafah',
      'ICAD',
      'Musaffah Port',
      'Al Ain',
    ],
    portsAndAreasAr: [
      'ميناء خليفة',
      'كيزاد',
      'مصفح',
      'آيكاد',
      'ميناء مصفح',
      'العين',
    ],
    coords3d: [-2.75, 0.75],
    svgPin: [148, 252],
    regionColor: 0x152f4b,
  },
  {
    id: 'sharjah',
    nameEn: 'Sharjah',
    nameAr: 'الشارقة',
    descriptionEn:
      'Frequent port pickups and factory container deliveries connecting East and West Coast trade hubs.',
    descriptionAr:
      'سحب منتظم للحاويات وتوصيل للمصانع عبر الموانئ والمناطق الصناعية في الشارقة.',
    portsAndAreas: [
      'Khalid Port',
      'Hamriyah Port and Free Zone',
      'Sharjah Industrial Areas',
      'Sajaa',
    ],
    portsAndAreasAr: [
      'ميناء خالد',
      'ميناء والمنطقة الحرة بالحمرية',
      'المناطق الصناعية بالشارقة',
      'الصجعة',
    ],
    coords3d: [-0.28, -0.78],
    svgPin: [298, 172],
    regionColor: 0x1f4369,
  },
  {
    id: 'ajman',
    nameEn: 'Ajman',
    nameAr: 'عجمان',
    descriptionEn:
      'Fast container turnarounds linking port berths, free zone warehouses, and manufacturing plots.',
    descriptionAr:
      'رحلات سريعة ومنتظمة بين ميناء عجمان والمنطقة الحرة والمناطق الصناعية.',
    portsAndAreas: [
      'Ajman Port',
      'Ajman Free Zone',
      'Ajman Industrial Area',
    ],
    portsAndAreasAr: [
      'ميناء عجمان',
      'منطقة عجمان الحرة',
      'المنطقة الصناعية بعجمان',
    ],
    coords3d: [0.15, -1.05],
    svgPin: [315, 152],
    regionColor: 0x244c77,
  },
  {
    id: 'umm-al-quwain',
    nameEn: 'Umm Al Quwain',
    nameAr: 'أم القيوين',
    descriptionEn:
      'Scheduled 20ft and 40ft trailer dispatches across coastal ports, free trade zones, and industrial estates.',
    descriptionAr:
      'تسيير شاحنات الحاويات 20 و40 قدم لميناء أحمد بن راشد والمنطقة الحرة والمناطق الصناعية.',
    portsAndAreas: [
      'Ahmed Bin Rashid Port',
      'UAQ Free Trade Zone',
      'Industrial areas',
    ],
    portsAndAreasAr: [
      'ميناء أحمد بن راشد',
      'منطقة أم القيوين الحرة',
      'المناطق الصناعية',
    ],
    coords3d: [0.55, -1.35],
    svgPin: [336, 132],
    regionColor: 0x1c3d61,
  },
  {
    id: 'ras-al-khaimah',
    nameEn: 'Ras Al Khaimah',
    nameAr: 'رأس الخيمة',
    descriptionEn:
      'Long-haul container chassis support for northern quarries, ceramics plants, and port terminals.',
    descriptionAr:
      'نقل حاويات طويل المدى لخدمة ميناء صقر وهيئة مناطق رأس الخيمة الاقتصادية (راكز).',
    portsAndAreas: [
      'Saqr Port',
      'RAKEZ',
      'Industrial zones',
    ],
    portsAndAreasAr: [
      'ميناء صقر',
      'راكز (RAKEZ)',
      'المناطق الصناعية',
    ],
    coords3d: [1.05, -1.85],
    svgPin: [365, 98],
    regionColor: 0x20466e,
  },
  {
    id: 'fujairah',
    nameEn: 'Fujairah',
    nameAr: 'الفجيرة',
    descriptionEn:
      'Direct East Coast container corridors bypassing the Strait of Hormuz for rapid Gulf-to-Ocean routing.',
    descriptionAr:
      'ربط مباشر لموانئ الساحل الشرقي لتسريع حركة الحاويات بين الخليج وبحر العرب.',
    portsAndAreas: [
      'Fujairah Port',
      'Fujairah Free Zone',
      'Khorfakkan Port (Sharjah, East Coast)',
    ],
    portsAndAreasAr: [
      'ميناء الفجيرة',
      'منطقة الفجيرة الحرة',
      'ميناء خورفكان (الشارقة، الساحل الشرقي)',
    ],
    coords3d: [1.62, -0.75],
    svgPin: [406, 165],
    regionColor: 0x27517d,
  },
];

export interface OmanDestinationItem {
  id: string;
  nameEn: string;
  nameAr: string;
  transitTimeEn: string;
  transitTimeAr: string;
  coords3d: [number, number];
  svgPin: [number, number];
}

export const OMAN_DESTINATIONS: OmanDestinationItem[] = [
  {
    id: 'sohar',
    nameEn: 'Sohar Port (Port Yard Drop-Off Only)',
    nameAr: 'ميناء صحار (إنزال في ساحة الميناء فقط)',
    transitTimeEn: '6–8 hrs from Dubai · Grounding only',
    transitTimeAr: '6–8 ساعات من دبي · إنزال فقط',
    coords3d: [2.25, 0.55],
    svgPin: [446, 218],
  },
  {
    id: 'muscat',
    nameEn: 'Muscat Port (Port Yard Drop-Off Only)',
    nameAr: 'ميناء مسقط (إنزال في ساحة الميناء فقط)',
    transitTimeEn: '10–14 hrs from Dubai · Grounding only',
    transitTimeAr: '10–14 ساعة من دبي · إنزال فقط',
    coords3d: [3.2, 1.45],
    svgPin: [524, 256],
  },
  {
    id: 'duqm',
    nameEn: 'Duqm Port (Port Yard Drop-Off Only)',
    nameAr: 'ميناء الدقم (إنزال في ساحة الميناء فقط)',
    transitTimeEn: '18–24 hrs from Dubai · Grounding only',
    transitTimeAr: '18–24 ساعة من دبي · إنزال فقط',
    coords3d: [2.85, 3.15],
    svgPin: [508, 345],
  },
  {
    id: 'salalah',
    nameEn: 'Salalah Port (Port Yard Drop-Off Only)',
    nameAr: 'ميناء صلالة (إنزال في ساحة الميناء فقط)',
    transitTimeEn: '24–30 hrs from Dubai · Grounding only',
    transitTimeAr: '24–30 ساعة من دبي · إنزال فقط',
    coords3d: [1.55, 3.85],
    svgPin: [418, 375],
  },
];

export const OMAN_BORDER_CROSSINGS = [
  { nameEn: 'Hatta / Al Wajajah', nameAr: 'حتا / الوجاجة' },
  { nameEn: 'Al Ain–Buraimi', nameAr: 'العين – البريمي' },
  { nameEn: 'Khatmat Malaha', nameAr: 'خطمة ملاحة' },
  { nameEn: 'Wadi Al Jizzi', nameAr: 'وادي الجزي' },
];

export const OMAN_REQUIRED_DOCS = [
  { nameEn: 'Bill of lading', nameAr: 'بوليصة الشحن (Bill of Lading)' },
  { nameEn: 'Delivery order', nameAr: 'إذن التسليم (Delivery Order)' },
  { nameEn: 'Commercial invoice', nameAr: 'الفاتورة التجارية' },
  { nameEn: 'Packing list', nameAr: 'قائمة التعبئة' },
  { nameEn: 'Truck and driver permits', nameAr: 'تصاريح الشاحنة والسائق للعبور الحدودي' },
];

export interface ContainerOptionSpec {
  id: '20ft' | '40ft';
  titleEn: string;
  titleAr: string;
  summaryEn: string;
  summaryAr: string;
  highCubeNoteEn?: string;
  highCubeNoteAr?: string;
  fillRatio: number;
  specs: Array<{ labelEn: string; labelAr: string; valueEn: string; valueAr: string }>;
}

export const CONTAINER_OPTIONS: ContainerOptionSpec[] = [
  {
    id: '20ft',
    titleEn: '20ft Container',
    titleAr: 'حاوية 20 قدم',
    summaryEn: '20ft standard ISO container on a dedicated skeletal chassis — ideal for dense or heavy cargo.',
    summaryAr: 'حاوية قياسية 20 قدم على شاسيه مخصص — مثالية للبضائع الكثيفة أو الثقيلة.',
    fillRatio: 0.62,
    specs: [
      { labelEn: 'Internal Dimensions', labelAr: 'الأبعاد الداخلية', valueEn: '5.90m × 2.35m × 2.39m', valueAr: '5.90م × 2.35م × 2.39م' },
      { labelEn: 'Cubic Capacity', labelAr: 'السعة الحجمية', valueEn: '33.2 m³', valueAr: '33.2 م³' },
      { labelEn: 'Max Payload', labelAr: 'أقصى حمولة صافية', valueEn: '28,200 kg', valueAr: '28,200 كجم' },
      { labelEn: 'Pallet Capacity', labelAr: 'سعة الطبليات', valueEn: '10–11 Euro / Standard', valueAr: '10–11 طبلية قياسية' },
    ],
  },
  {
    id: '40ft',
    titleEn: '40ft Container',
    titleAr: 'حاوية 40 قدم',
    summaryEn: '40ft standard & 40ft High Cube chassis service — ideal for bulk shipments.',
    summaryAr: 'حاوية 40 قدم قياسية وعالية الارتفاع (High Cube) — مثالية للشحنات الكبيرة.',
    highCubeNoteEn: '40ft High Cube (2.89m height / 76.4 m³) available on request',
    highCubeNoteAr: 'متوفر حاوية 40 قدم High Cube بارتفاع 2.89م وسعة 76.4 م³ عند الطلب',
    fillRatio: 0.96,
    specs: [
      { labelEn: 'Internal Dimensions', labelAr: 'الأبعاد الداخلية', valueEn: '12.03m × 2.35m × 2.39m (HC 2.69m)', valueAr: '12.03م × 2.35م × 2.39م' },
      { labelEn: 'Cubic Capacity', labelAr: 'السعة الحجمية', valueEn: '67.7 m³ (76.4 m³ HC)', valueAr: '67.7 م³ (76.4 م³ HC)' },
      { labelEn: 'Max Payload', labelAr: 'أقصى حمولة صافية', valueEn: '28,800 kg', valueAr: '28,800 كجم' },
      { labelEn: 'Pallet Capacity', labelAr: 'سعة الطبليات', valueEn: '21–25 Pallets', valueAr: '21–25 طبلية' },
    ],
  },
];

export const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    titleEn: 'Share container size, pickup and drop-off',
    titleAr: 'حدد حجم الحاوية وموقع التحميل والتسليم',
  },
  {
    step: '02',
    titleEn: 'Receive your quote',
    titleAr: 'استلم عرض السعر الفوري',
  },
  {
    step: '03',
    titleEn: 'We pick up at the port or yard and deliver',
    titleAr: 'نستلم الحاوية من الميناء أو الساحة ونقوم بالتوصيل',
  },
  {
    step: '04',
    titleEn: 'Track and receive, with return of the empty container if needed',
    titleAr: 'تتبع الشحنة حتى الاستلام مع إرجاع الحاوية الفارغة عند الحاجة',
  },
];

export const COVERAGE_FAQS = [
  {
    qEn: 'Do you move both 20ft and 40ft containers?',
    aEn: 'Yes, both sizes — including standard 20ft chassis, 40ft skeletal trailers, and 40ft High Cube units.',
    qAr: 'هل تنقلون حاويات 20 قدم و40 قدم؟',
    aAr: 'نعم، نوفر نقل الحجمين بما في ذلك شاسيه 20 قدم وتريلات 40 قدم القياسية وHigh Cube.',
  },
  {
    qEn: 'Do you pick up from all UAE ports?',
    aEn: 'Yes, including Jebel Ali, Khalifa Port, Khalid Port, Port Rashid, Hamriyah Port, Ajman Port, Ahmed Bin Rashid Port, Saqr Port, Fujairah Port, and Khorfakkan Port.',
    qAr: 'هل تستلمون الحاويات من جميع موانئ الإمارات؟',
    aAr: 'نعم، بما في ذلك ميناء جبل علي، ميناء خليفة، ميناء خالد، ميناء راشد، الحمرية، عجمان، أم القيوين، صقر، الفجيرة وخورفكان.',
  },
  {
    qEn: 'Do you deliver to Oman?',
    aEn: 'Our trucks cross the UAE border to Oman destination ports (including Muscat Port, Salalah Port, Sohar Port, and Duqm Port), but operations there are limited: drivers only enter the port yard to ground (drop off) the container and then return to the UAE. We do not have permission for full transport inside Oman and do not pick up or deliver cargo beyond the port yard.',
    qAr: 'هل توفرون التوصيل إلى سلطنة عُمان؟',
    aAr: 'تعبر شاحناتنا الحدود إلى موانئ عُمان (مثل ميناء مسقط وصلالة وصحار والدقم)، لكن عملياتنا في موانئ الوجهة محدودة؛ حيث يدخل السائقون ساحة الميناء لإنزال الحاوية فقط ثم يعودون إلى الإمارات، ولا نقوم بالنقل الكامل داخل عُمان أو استلام وتوصيل البضائع خارج ساحة الميناء.',
  },
  {
    qEn: 'Can you handle empty container returns?',
    aEn: 'Yes. We coordinate empty container drop-off back to port terminals or designated shipping line empty yards after unloading.',
    qAr: 'هل تتولون إرجاع الحاويات الفارغة؟',
    aAr: 'نعم، ننسق إرجاع الحاوية الفارغة إلى الميناء أو ساحة الخط الملاحي المعتمدة بعد التفريغ.',
  },
  {
    qEn: 'Do you provide overweight or special permits?',
    aEn: 'Yes. Our dispatch team arranges RTA / ITC road permits and escorts when heavy container weights require special clearance.',
    qAr: 'هل توفرون تصاريح الأوزان الزائدة أو التصاريح الخاصة؟',
    aAr: 'نعم، يتولى فريق العمليات استخراج التصاريح اللازمة عند وجود أوزان زائدة تتطلب موافقات خاصة.',
  },
  {
    qEn: 'How do I get a quote?',
    aEn: 'Use the booking form or message us on WhatsApp with your container size (20ft or 40ft), pickup port/city, and drop-off destination.',
    qAr: 'كيف أحصل على عرض سعر؟',
    aAr: 'استخدم نموذج الحجز أو عرض السعر، أو راسلنا مباشرة عبر واتساب مع حجم الحاوية ومسار النقل.',
  },
];
