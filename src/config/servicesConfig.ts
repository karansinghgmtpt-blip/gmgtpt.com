/**
 * Our Services Page Configuration & Modular Service Catalog
 * ---------------------------------------------------------
 * Edit animation timings, brand hex colors, stats, or the list of 8 core services here.
 */

export const SERVICES_COLORS = {
  navy: '#10243A',
  navyDeep: '#07111E',
  navyMid: '#193555',
  gold: '#D6A83E',
  goldSoft: '#F3D48B',
  surfaceLight: '#F2F5F8',
  white: '#FFFFFF',
  borderLight: '#E2E8F0',
} as const;

// Animation timings (seconds): UI 200-600ms, crane/route/truck sequences up to 1500ms
export const SERVICES_TIMING = {
  fast: 0.22,
  ui: 0.36,
  reveal: 0.48,
  stagger: 0.095, // 95ms stagger (80-120ms budget)
  sequence: 1.35, // <= 1500ms
} as const;

export const SERVICES_EASE_OUT = [0.22, 1, 0.36, 1] as const;

export const SERVICES_SPRING = {
  type: 'spring' as const,
  stiffness: 200,
  damping: 20,
};

export function makeServicesStagger(
  reduced: boolean,
  staggerSec: number = SERVICES_TIMING.stagger
) {
  return {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: reduced ? 0 : staggerSec,
      },
    },
  };
}

export function makeServicesReveal(reduced: boolean, isCompact: boolean) {
  const offset = reduced ? 0 : isCompact ? 16 : 28;
  return {
    hidden: { opacity: reduced ? 1 : 0, y: offset },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: reduced ? 0 : SERVICES_TIMING.reveal,
        ease: SERVICES_EASE_OUT,
      },
    },
  };
}

export type ServiceSceneMode = 'port' | 'highway' | 'border' | 'warehouse';
export type ServiceIconType =
  | 'crane'
  | 'ship'
  | 'border'
  | 'truck'
  | 'factory'
  | 'return'
  | 'contract'
  | 'permit';

/** Hero Count-Up Statistics */
export const SERVICES_HERO_STATS = [
  {
    id: 'containers',
    endValue: 14500,
    suffix: '+',
    labelEn: 'Containers Moved',
    labelAr: 'حاوية منقولة',
  },
  {
    id: 'emirates',
    endValue: 7,
    suffix: '',
    labelEn: 'Emirates',
    labelAr: 'إمارات مغطاة',
  },
  {
    id: 'ports',
    endValue: 11,
    suffix: '',
    labelEn: 'Ports Served (UAE & Oman)',
    labelAr: 'موانئ مخدومة',
  },
  {
    id: 'dispatch',
    staticText: '24/7',
    labelEn: 'Dispatch',
    labelAr: 'تشغيل مستمر',
  },
];

export interface CoreServiceItem {
  id: string;
  num: string;
  sceneMode: ServiceSceneMode;
  iconType: ServiceIconType;
  relatedPins: string[];
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  bulletsEn: [string, string, string];
  bulletsAr: [string, string, string];
}

/** Section 1: 8 Core Container Transport Services */
export const CORE_SERVICES: CoreServiceItem[] = [
  {
    id: 'port-pickup',
    num: '01',
    sceneMode: 'port',
    iconType: 'crane',
    relatedPins: ['jebel-ali', 'khalifa', 'khalid', 'fujairah'],
    titleEn: 'Port Pickup and Delivery',
    titleAr: 'استلام وتوصيل من الموانئ',
    descEn:
      'Container collection from Jebel Ali, Khalifa Port, Khalid Port, Fujairah, Khorfakkan, and other UAE ports, delivered to your warehouse, factory, or yard.',
    descAr:
      'استلام الحاويات من جبل علي وميناء خليفة وميناء خالد والفجيرة وخورفكان وتوصيلها إلى مستودعك أو مصنعك.',
    bulletsEn: [
      'Direct terminal gate-out at all UAE container ports',
      '20ft & 40ft twist-lock skeletal chassis dispatch',
      'Scheduled factory, yard, and warehouse offloading',
    ],
    bulletsAr: [
      'خروج سريع من بوابات جميع موانئ الإمارات',
      'شاسيهات مخصصة لحاويات 20 و40 قدم مع أقفال أمان',
      'توصيل مجدول للمصانع والمستودعات والساحات',
    ],
  },
  {
    id: 'import-export',
    num: '02',
    sceneMode: 'port',
    iconType: 'ship',
    relatedPins: ['jebel-ali', 'khalifa', 'khalid'],
    titleEn: 'Import and Export Container Transport',
    titleAr: 'نقل حاويات الاستيراد والتصدير',
    descEn:
      'Door-to-port and port-to-door movement for loaded containers, with terminal time-slot and appointment handling.',
    descAr:
      'نقل من الباب إلى الميناء ومن الميناء إلى الباب للحاويات المحملة مع تنسيق مواعيد البوابات.',
    bulletsEn: [
      'DP World & port VBS appointment slot coordination',
      'Time-sensitive export cut-off gate deliveries',
      'Live milestone updates for forwarders and importers',
    ],
    bulletsAr: [
      'تنسيق حجوزات مواعيد الموانئ وبوابات التحميل',
      'الالتزام التام بمواعيد إغلاق بواخر التصدير',
      'تحديثات مباشرة لوكلاء الشحن والمستوردين',
    ],
  },
  {
    id: 'cross-border-oman',
    num: '03',
    sceneMode: 'border',
    iconType: 'border',
    relatedPins: ['jebel-ali', 'sohar', 'muscat'],
    titleEn: 'Cross-Border Oman Port-Yard Drop-Off',
    titleAr: 'إنزال الحاويات في ساحات موانئ عُمان',
    descEn:
      'Cross-border runs from Dubai and UAE ports to Oman destination ports (Muscat Port, Salalah Port, Sohar Port, Duqm Port) strictly for port-yard container grounding and return to the UAE. No cargo pickup or delivery beyond the port yard.',
    descAr:
      'رحلات عابرة للحدود من دبي وموانئ الإمارات إلى موانئ عُمان (مسقط، صلالة، صحار، الدقم) لإنزال الحاوية داخل ساحة الميناء فقط والعودة إلى الإمارات، دون استلام أو توصيل خارج ساحة الميناء.',
    bulletsEn: [
      'Port-yard container grounding (drop-off) only at Oman ports',
      'UAE–Oman border clearance & truck permit readiness',
      'Direct return to UAE — no beyond-port inland pickup or delivery',
    ],
    bulletsAr: [
      'إدخال الحاوية وإنزالها في ساحة الميناء العُماني فقط',
      'تجهيز مستندات التخليص الحدودي وتصاريح الشاحنات',
      'العودة المباشرة إلى الإمارات دون نقل داخلي خارج ساحة الميناء',
    ],
  },
  {
    id: 'inter-emirate',
    num: '04',
    sceneMode: 'highway',
    iconType: 'truck',
    relatedPins: ['jebel-ali', 'khalifa', 'khalid', 'fujairah'],
    titleEn: 'Inter-Emirate Container Haulage',
    titleAr: 'نقل الحاويات بين جميع الإمارات',
    descEn:
      'Daily movements between Dubai, Abu Dhabi, Sharjah, Ajman, Umm Al Quwain, Ras Al Khaimah, and Fujairah.',
    descAr:
      'رحلات يومية منتظمة بين دبي وأبوظبي والشارقة وعجمان وأم القيوين ورأس الخيمة والفجيرة.',
    bulletsEn: [
      'All 7 Emirates linked on daily highway corridors',
      'Same-day and next-day scheduled dispatch slots',
      'Single-unit or multi-truck convoy assignments',
    ],
    bulletsAr: [
      'ربط يومي بين جميع الإمارات السبع',
      'مواعيد انطلاق مرنة في نفس اليوم أو اليوم التالي',
      'تشغيل شاحنة واحدة أو قوافل حاويات متعددة',
    ],
  },
  {
    id: 'free-zone',
    num: '05',
    sceneMode: 'warehouse',
    iconType: 'factory',
    relatedPins: ['jebel-ali', 'khalifa', 'khalid', 'fujairah'],
    titleEn: 'Free Zone and Industrial Area Transfers',
    titleAr: 'نقل المناطق الحرة والصناعية',
    descEn:
      'JAFZA, KIZAD, Hamriyah, SAIF, RAKEZ, Fujairah Free Zone, and industrial areas across the UAE.',
    descAr:
      'نقل سلس بين جافزا وكيزاد والحمرية وSAIF وراكز والمنطقة الحرة بالفجيرة والمناطق الصناعية.',
    bulletsEn: [
      'Gate-passed prime movers for JAFZA, KIZAD & RAKEZ',
      'Customs-sealed bonded & non-bonded zone shuttles',
      'Dock-height container chassis for fast warehouse loading',
    ],
    bulletsAr: [
      'شاحنات بتصاريح دخول لجافزا وكيزاد والحمرية وراكز',
      'رحلات منتظمة بين الموانئ والمناطق الحرة والصناعية',
      'شاسيهات بارتفاع أرصفة المستودعات لتسهيل التفريغ',
    ],
  },
  {
    id: 'empty-return',
    num: '06',
    sceneMode: 'port',
    iconType: 'return',
    relatedPins: ['jebel-ali', 'khalifa', 'sohar'],
    titleEn: 'Empty Container Return and Repositioning',
    titleAr: 'إرجاع وإعادة تموضع الحاويات الفارغة',
    descEn:
      'Fast return of empty containers to shipping line depots and ports, and repositioning between yards (Yes, depot slot handled).',
    descAr:
      'إرجاع سريع للحاويات الفارغة إلى ساحات الخطوط الملاحية والموانئ وإعادة توزيعها بين الساحات.',
    bulletsEn: [
      'Prevents costly shipping line detention & demurrage',
      'Coordinated empty-depot drop-off and EIR receipts',
      'Cross-yard container repositioning across the UAE',
    ],
    bulletsAr: [
      'تجنب غرامات التأخير وأرضيات الخطوط الملاحية',
      'تسليم منسق في ساحات الإرجاع مع إيصال EIR',
      'إعادة تموضع الحاويات بين الساحات والمستودعات في الإمارات',
    ],
  },
  {
    id: 'dedicated-contract',
    num: '07',
    sceneMode: 'highway',
    iconType: 'contract',
    relatedPins: ['jebel-ali', 'khalifa', 'sohar', 'muscat'],
    titleEn: 'Dedicated and Contract Trucking',
    titleAr: 'عقود النقل المخصصة والطويلة الأجل',
    descEn:
      'Reserved prime movers, trailers, and drivers for regular container shipments with agreed commercial rates (Yes, dedicated fleet contracts available).',
    descAr:
      'تخصيص شاحنات ومقطورات وسائقين للشحنات الدورية بأسعار تعاقدية ثابتة ومضمونة.',
    bulletsEn: [
      'Guaranteed daily or weekly truck allocation',
      'Fixed lane rates for predictable logistics budgeting',
      'Monthly consolidated VAT invoicing & portal reporting',
    ],
    bulletsAr: [
      'توفير مضمون للشاحنات بشكل يومي أو أسبوعي',
      'أسعار ثابتة للمسارات المتكررة',
      'فوترة شهرية موحدة ومتوافقة مع ضريبة القيمة المضافة',
    ],
  },
  {
    id: 'overweight-permits',
    num: '08',
    sceneMode: 'border',
    iconType: 'permit',
    relatedPins: ['khalifa', 'jebel-ali', 'fujairah', 'sohar'],
    titleEn: 'Overweight and Special Permit Handling',
    titleAr: 'تصاريح الأوزان الزائدة والتصاريح الخاصة',
    descEn:
      'Support with overweight road permits and route approvals for heavy dense 20ft and 40ft container loads (Yes, permit handling supported).',
    descAr:
      'دعم استخراج تصاريح الأوزان الزائدة وموافقات المسار للحاويات الثقيلة في الإمارات وعُمان.',
    bulletsEn: [
      'RTA Dubai & ITC Abu Dhabi heavy-load permit coordination',
      'Axle-load balanced tri-axle container chassis assignment',
      'Pre-planned approved heavy-haul highway routing',
    ],
    bulletsAr: [
      'تنسيق تصاريح هيئة الطرق ومركز النقل المتكامل بأبوظبي',
      'تشغيل مقطورات ثلاثية المحاور متوازنة الأحمال',
      'تخطيط مسبق للمسارات المعتمدة للأوزان الثقيلة',
    ],
  },
];

/** Stylized 3D Map Pins across UAE & Northern Oman */
export interface ServiceMapPin {
  id: string;
  labelEn: string;
  labelAr: string;
  type: 'UAE Port' | 'Oman Port';
  x: number;
  z: number;
  linkedServiceIds: string[];
}

export const SERVICES_MAP_PINS: ServiceMapPin[] = [
  {
    id: 'khalifa',
    labelEn: 'Khalifa Port / KIZAD',
    labelAr: 'ميناء خليفة / كيزاد',
    type: 'UAE Port',
    x: -2.9,
    z: 0.72,
    linkedServiceIds: ['port-pickup', 'import-export', 'inter-emirate', 'free-zone', 'empty-return', 'overweight-permits'],
  },
  {
    id: 'jebel-ali',
    labelEn: 'Jebel Ali Port / JAFZA',
    labelAr: 'ميناء جبل علي / جافزا',
    type: 'UAE Port',
    x: -1.15,
    z: -0.2,
    linkedServiceIds: ['port-pickup', 'import-export', 'cross-border-oman', 'free-zone', 'empty-return', 'dedicated-contract'],
  },
  {
    id: 'khalid',
    labelEn: 'Khalid & Hamriyah Ports',
    labelAr: 'ميناء خالد والحمرية',
    type: 'UAE Port',
    x: -0.15,
    z: -0.95,
    linkedServiceIds: ['port-pickup', 'import-export', 'inter-emirate', 'free-zone'],
  },
  {
    id: 'fujairah',
    labelEn: 'Fujairah & Khorfakkan',
    labelAr: 'الفجيرة وخورفكان',
    type: 'UAE Port',
    x: 1.48,
    z: -0.78,
    linkedServiceIds: ['port-pickup', 'inter-emirate', 'free-zone', 'overweight-permits'],
  },
  {
    id: 'sohar',
    labelEn: 'Sohar Port (Yard Drop-Off)',
    labelAr: 'ميناء صحار (ساحة الميناء فقط)',
    type: 'Oman Port',
    x: 2.35,
    z: 0.55,
    linkedServiceIds: ['cross-border-oman', 'dedicated-contract', 'overweight-permits'],
  },
  {
    id: 'muscat',
    labelEn: 'Muscat & Salalah Ports (Yard Drop-Off)',
    labelAr: 'ميناء مسقط وصلالة (ساحة الميناء فقط)',
    type: 'Oman Port',
    x: 3.35,
    z: 1.45,
    linkedServiceIds: ['cross-border-oman', 'dedicated-contract'],
  },
];

/** Section 2: Container Size Options */
export const SERVICE_CONTAINER_SIZES = {
  '20ft': {
    titleEn: '20ft Container Transport',
    titleAr: 'نقل حاويات 20 قدم',
    bestForEn:
      'Best for dense and heavy cargo: structural steel, ceramic tiles, heavy machinery, and high-density FMCG pallets.',
    bestForAr:
      'الأنسب للبضائع الثقيلة والكثيفة: الحديد، السيراميك، الآلات الصناعية، وطبليات البضائع عالية الكثافة.',
    payloadEn: 'Max Payload: 28.2 Tons (28,200 kg)',
    payloadAr: 'الحمولة القصوى: 28.2 طن (28,200 كجم)',
    lengthLabel: '5.90 m · 33.2 m³',
    fillRatio: 0.72,
  },
  '40ft': {
    titleEn: '40ft & 40ft High Cube Container Transport',
    titleAr: 'نقل حاويات 40 قدم وHigh Cube',
    bestForEn:
      'Best for bulk and volume cargo: consumer goods, boxed retail inventory, lightweight industrial cargo, and High Cube shipments.',
    bestForAr:
      'الأنسب للشحنات الكبيرة والحجمية: البضائع التجارية، الكراتين، المعدات الخفيفة، وشحنات High Cube.',
    payloadEn: 'Max Payload: 30.0 Tons (30,000 kg)',
    payloadAr: 'الحمولة القصوى: 30.0 طن (30,000 كجم)',
    lengthLabel: '12.03 m · 67.7–76.4 m³',
    fillRatio: 0.96,
  },
} as const;

/** Section 3: Industries We Serve */
export const INDUSTRIES_SERVED = [
  {
    id: 'shipping',
    nameEn: 'Shipping Lines & Freight Forwarders',
    nameAr: 'الخطوط الملاحية ووكلاء الشحن',
    noteEn: 'Import/export shuttles & empty depot returns',
    noteAr: 'نقل الموانئ وإرجاع الحاويات الفارغة',
  },
  {
    id: 'construction',
    nameEn: 'Construction & Building Materials',
    nameAr: 'البناء ومواد الإنشاءات',
    noteEn: '20ft heavy containers for steel, stone & tiles',
    noteAr: 'حاويات 20 قدم للحديد والرخام والسيراميك',
  },
  {
    id: 'fmcg',
    nameEn: 'FMCG & Retail Distribution',
    nameAr: 'السلع الاستهلاكية والتجزئة',
    noteEn: '40ft High Cube warehouse & store replenishments',
    noteAr: 'حاويات 40 قدم للمستودعات ومراكز التوزيع',
  },
  {
    id: 'manufacturing',
    nameEn: 'Manufacturing & Free Zone Plants',
    nameAr: 'المصانع والمناطق الصناعية',
    noteEn: 'Raw material intake & finished goods export',
    noteAr: 'توريد المواد الخام وتصدير المنتجات',
  },
  {
    id: 'oilgas',
    nameEn: 'Oil & Gas Equipment Supply',
    nameAr: 'إمدادات النفط والغاز',
    noteEn: 'KIZAD, Mussafah & Oman port-yard container drop-offs',
    noteAr: 'نقل معدات الطاقة إلى كيزاد والمصفح وساحات موانئ عُمان',
  },
  {
    id: 'foodbev',
    nameEn: 'Food & Beverage Dry Cargo',
    nameAr: 'الأغذية والمشروبات',
    noteEn: 'Timed port clearance for packaged dry imports',
    noteAr: 'تخليص ونقل سريع للمواد الغذائية الجافة',
  },
];

/** Section 4: How It Works (4 Steps) */
export const SERVICE_PROCESS_STEPS = [
  {
    num: '01',
    titleEn: 'Share container size, pickup and drop-off',
    titleAr: 'حدد حجم الحاوية وموقع التحميل والتسليم',
    descEn: 'Send 20ft or 40ft container details, UAE pickup terminal, and UAE destination or Oman port-yard drop-off.',
    descAr: 'أرسل تفاصيل الحاوية (20 أو 40 قدم) وموقع التحميل في الإمارات والوجهة داخل الإمارات أو ساحة ميناء في عُمان.',
  },
  {
    num: '02',
    titleEn: 'Receive your quote',
    titleAr: 'استلم عرض السعر الواضح',
    descEn: 'Get fast, transparent AED pricing with port gate slot and border-permit options confirmed.',
    descAr: 'احصل على تسعير واضح وسريع مع تأكيد مواعيد البوابة وتصاريح العبور.',
  },
  {
    num: '03',
    titleEn: 'We pick up at the port or yard and deliver',
    titleAr: 'نستلم من الميناء أو الساحة ونقوم بالتوصيل',
    descEn: 'Our licensed heavy-truck driver collects your container with locked twist locks and departs immediately.',
    descAr: 'يتولى سائقونا المرخصون استلام الحاوية وتأمينها والانطلاق فوراً للوجهة.',
  },
  {
    num: '04',
    titleEn: 'Track and receive, with empty return if needed',
    titleAr: 'تتبع الرحلة حتى التسليم وإرجاع الفارغ عند الحاجة',
    descEn: 'Follow GPS progress, receive digital e-POD upon drop-off, and schedule empty depot return cleanly.',
    descAr: 'تابع المسار عبر GPS واستلم إثبات التسليم الرقمي مع خيار إرجاع الحاوية الفارغة.',
  },
];

/** Section 5: Why Choose Us */
export const WHY_CHOOSE_ITEMS = [
  {
    titleEn: 'Modern Fleet & Trained Drivers',
    titleAr: 'أسطول حديث وسائقون مدربون',
    descEn: 'Late-model heavy prime movers and tri-axle container trailers operated by port-certified drivers.',
    descAr: 'رؤوس شاحنات حديثة ومقطورات حاويات بقيادة سائقين معتمدين للموانئ.',
  },
  {
    titleEn: 'Live GPS Tracking',
    titleAr: 'تتبع GPS مباشر',
    descEn: 'Real-time truck monitoring and milestone status notifications from gate-out to unloading.',
    descAr: 'متابعة لحظية للشاحنة وإشعارات حالة الرحلة من الخروج حتى التفريغ.',
  },
  {
    titleEn: '24/7 Dispatch Desk',
    titleAr: 'تشغيل وخدمة 24/7',
    descEn: 'Round-the-clock operations team coordinating night port appointments and border schedules.',
    descAr: 'فريق عمليات متاح على مدار الساعة لتنسيق مواعيد الموانئ والحدود.',
  },
  {
    titleEn: 'Transparent Pricing With No Hidden Charges',
    titleAr: 'أسعار شفافة بدون رسوم مخفية',
    descEn: 'Clear container haulage quotes upfront covering standard route charges and confirmed wait terms.',
    descAr: 'تسعير واضح ومسبق دون أي تكاليف إضافية مفاجئة.',
  },
  {
    titleEn: 'Cross-Border Documentation Support',
    titleAr: 'دعم مستندات العبور لعُمان',
    descEn: 'Coordination of customs manifests, truck permits, and Oman border clearance workflows.',
    descAr: 'دعم كامل لإجراءات البوالص الجمركية وتصاريح الشاحنات على حدود عُمان.',
  },
  {
    titleEn: 'Insured Container Transport',
    titleAr: 'نقل مؤمن بالكامل',
    descEn: 'Commercial fleet coverage and goods-in-transit protection for total operational peace of mind.',
    descAr: 'تغطية تأمينية شاملة للأسطول والبضائع طوال مدة الرحلة.',
  },
];

/** Section 6: Documents We Help With */
export const DOCUMENTS_HELP_LIST = [
  { en: 'Bill of Lading (B/L)', ar: 'بوليصة الشحن البحري (Bill of Lading)' },
  { en: 'Delivery Order (DO)', ar: 'إذن التسليم (Delivery Order)' },
  { en: 'Commercial Invoice', ar: 'الفاتورة التجارية (Commercial Invoice)' },
  { en: 'Packing List', ar: 'قائمة التعبئة (Packing List)' },
  { en: 'Customs Declaration', ar: 'البيان الجمركي (Customs Declaration)' },
  { en: 'Truck and Driver Permits for Oman', ar: 'تصاريح الشاحنات والسائقين لدخول عُمان' },
];

/** Section 7: FAQ Accordion */
export const SERVICES_FAQS = [
  {
    qEn: 'What services do you offer?',
    aEn: 'Operated from Dubai with 10 trucks and 15 trailers, we provide UAE port pickup and delivery, import/export container transport, inter-emirate haulage across all 7 emirates, free zone transfers, empty container returns, dedicated contracts, overweight permit handling, and cross-border Oman port-yard container drop-offs (grounding only at Muscat, Salalah, Sohar, and Duqm ports with direct return to the UAE).',
    qAr: 'ما الخدمات التي تقدمونها؟',
    aAr: 'نعمل من دبي بأسطول يضم 10 شاحنات و15 مقطورة، ونقدم خدمات استلام وتوصيل الحاويات داخل جميع الإمارات السبع والمناطق الحرة، وإرجاع الفارغ، والعقود المخصصة، وتصاريح الأوزان، بالإضافة إلى إنزال الحاويات داخل ساحات موانئ عُمان فقط (مسقط وصلالة وصحار والدقم) والعودة إلى الإمارات دون نقل داخلي خارج ساحة الميناء.',
  },
  {
    qEn: 'Do you handle both 20ft and 40ft containers?',
    aEn: 'Yes, both sizes — including heavy 20ft containers, standard 40ft trailers, and 40ft High Cube units.',
    qAr: 'هل تنقلون حاويات 20 و40 قدم؟',
    aAr: 'نعم، ننقل الحجمين بما في ذلك حاويات 20 قدم الثقيلة وحاويات 40 قدم العادية وHigh Cube.',
  },
  {
    qEn: 'Do you handle full transport inside Oman or pickups from Oman ports?',
    aEn: 'No. At Oman destination ports outside the UAE (such as Muscat Port, Salalah Port, Sohar Port, and Duqm Port), our drivers are only permitted to enter the port yard, ground (drop off) the container, and return to the UAE. We do not pick up cargo or deliver beyond the port yard.',
    qAr: 'هل تنفذون عمليات نقل كاملة أو استلام بضائع داخل عُمان؟',
    aAr: 'لا، في الموانئ العُمانية خارج الإمارات (مثل ميناء مسقط وصلالة وصحار والدقم) تقتصر عملياتنا على دخول ساحة الميناء وإنزال الحاوية فقط ثم العودة إلى الإمارات، ولا نقوم باستلام أو توصيل البضائع خارج ساحة الميناء.',
  },
  {
    qEn: 'Can I get a same-day pickup?',
    aEn: 'Yes, same-day port pickup and local UAE delivery are available subject to truck availability and port gate appointment slot timing.',
    qAr: 'هل يمكنني الحصول على استلام في نفس اليوم؟',
    aAr: 'نعم، يتوفر الاستلام في نفس اليوم حسب توفر الشاحنات ومواعيد بوابات الميناء.',
  },
  {
    qEn: 'Do you offer long-term contracts?',
    aEn: 'Yes. We provide dedicated prime movers, skeletal trailers, and agreed fixed-rate monthly or annual contracts for factories, importers, and shipping lines.',
    qAr: 'هل تقدمون عقود نقل طويلة الأجل؟',
    aAr: 'نعم، نوفر شاحنات ومقطورات مخصصة بعقود شهرية وسنوية بأسعار ثابتة للمصانع والمستوردين.',
  },
  {
    qEn: 'How do I get a quote?',
    aEn: 'Use our online quote/booking form by clicking "Get a Container Quote" or message our 24/7 dispatch desk directly on WhatsApp with your container size and route.',
    qAr: 'كيف أحصل على عرض سعر؟',
    aAr: 'استخدم نموذج طلب التسعير عبر الموقع أو راسلنا مباشرة عبر واتساب مع تحديد حجم الحاوية والمسار.',
  },
];
