export type RateRegion =
  | 'Jebel Ali & South Dubai'
  | 'Dubai City'
  | 'Sharjah & Northern Emirates'
  | 'Abu Dhabi & Al Ain';

export type ToolChargeRule = 'none' | 'fixed' | 'team_confirm';

export interface RateCardEntry {
  id: string;
  destination: string;
  destinationAr: string;
  region: RateRegion;
  rateAed: number;
  toolChargeRule: ToolChargeRule;
  toolChargeAed?: number;
  aliases: string[];
}

export const RATE_CARD_TERMS_2026 = [
  { label: 'Credit terms', value: '30 days' },
  { label: 'Free time', value: '4 to 6 hours' },
  { label: 'Waiting charges', value: 'AED 500 per day after free time' },
  { label: 'Inspection charges', value: 'AED 100 per container' },
] as const;

export const RATE_CARD_2026: RateCardEntry[] = [
  {
    id: 'jebel-ali-north',
    destination: 'Jebel Ali North',
    destinationAr: 'جبل علي الشمالية',
    region: 'Jebel Ali & South Dubai',
    rateAed: 600,
    toolChargeRule: 'none',
    aliases: ['jebel ali north', 'jafza north', 'jebel ali free zone north'],
  },
  {
    id: 'jebel-ali-south',
    destination: 'Jebel Ali South',
    destinationAr: 'جبل علي الجنوبية',
    region: 'Jebel Ali & South Dubai',
    rateAed: 650,
    toolChargeRule: 'none',
    aliases: ['jebel ali south', 'jafza south', 'jebel ali free zone south'],
  },
  {
    id: 'jebel-ali-industrial',
    destination: 'Jebel Ali Industrial Area',
    destinationAr: 'منطقة جبل علي الصناعية',
    region: 'Jebel Ali & South Dubai',
    rateAed: 700,
    toolChargeRule: 'none',
    aliases: ['jebel ali industrial area', 'jebel ali industrial', 'jebel ali ind'],
  },
  {
    id: 'dwc',
    destination: 'DWC',
    destinationAr: 'دبي وورلد سنترال (DWC)',
    region: 'Jebel Ali & South Dubai',
    rateAed: 800,
    toolChargeRule: 'none',
    aliases: ['dwc', 'dubai world central', 'al maktoum airport', 'al maktoum', 'dubai south'],
  },
  {
    id: 'dip-techno-park',
    destination: 'DIP / Techno Park',
    destinationAr: 'مجمع دبي للاستثمار / تكنو بارك',
    region: 'Jebel Ali & South Dubai',
    rateAed: 700,
    toolChargeRule: 'none',
    aliases: ['dip', 'dubai investment park', 'dubai investments park', 'techno park', 'technopark', 'national industries park', 'nip'],
  },
  {
    id: 'dic',
    destination: 'DIC',
    destinationAr: 'مدينة دبي الصناعية (DIC)',
    region: 'Jebel Ali & South Dubai',
    rateAed: 850,
    toolChargeRule: 'none',
    aliases: ['dic', 'dubai industrial city', 'dubai internet city'],
  },
  {
    id: 'al-quoz',
    destination: 'Al Quoz',
    destinationAr: 'القوز',
    region: 'Dubai City',
    rateAed: 900,
    toolChargeRule: 'none',
    aliases: ['al quoz', 'quoz', 'al qouz'],
  },
  {
    id: 'satwa',
    destination: 'Satwa',
    destinationAr: 'السطوة',
    region: 'Dubai City',
    rateAed: 1000,
    toolChargeRule: 'none',
    aliases: ['satwa', 'al satwa'],
  },
  {
    id: 'nad-al-hamar',
    destination: 'Nad Al Hamar',
    destinationAr: 'ند الحمر',
    region: 'Dubai City',
    rateAed: 950,
    toolChargeRule: 'none',
    aliases: ['nad al hamar', 'nad al hammar', 'nadd al hamar'],
  },
  {
    id: 'al-barsha',
    destination: 'Al Barsha',
    destinationAr: 'البرشاء',
    region: 'Dubai City',
    rateAed: 900,
    toolChargeRule: 'none',
    aliases: ['al barsha', 'barsha'],
  },
  {
    id: 'business-bay',
    destination: 'Business Bay Area',
    destinationAr: 'منطقة الخليج التجاري',
    region: 'Dubai City',
    rateAed: 900,
    toolChargeRule: 'none',
    aliases: ['business bay area', 'business bay'],
  },
  {
    id: 'port-saeed-deira',
    destination: 'Port Saeed Deira',
    destinationAr: 'بور سعيد ديرة',
    region: 'Dubai City',
    rateAed: 1000,
    toolChargeRule: 'none',
    aliases: ['port saeed deira', 'port saeed', 'deira'],
  },
  {
    id: 'aweer-ras-al-khor',
    destination: 'Aweer / Ras Al Khor',
    destinationAr: 'العوير / رأس الخور',
    region: 'Dubai City',
    rateAed: 950,
    toolChargeRule: 'none',
    aliases: ['aweer', 'al aweer', 'ras al khor', 'ras al khor industrial'],
  },
  {
    id: 'rashidiya',
    destination: 'Rashidiya',
    destinationAr: 'الراشدية',
    region: 'Dubai City',
    rateAed: 900,
    toolChargeRule: 'none',
    aliases: ['rashidiya', 'al rashidiya'],
  },
  {
    id: 'al-qusais',
    destination: 'Al Qusais',
    destinationAr: 'القصيص',
    region: 'Dubai City',
    rateAed: 1000,
    toolChargeRule: 'none',
    aliases: ['al qusais', 'qusais', 'al qusais industrial'],
  },
  {
    id: 'cargo-village-fg05',
    destination: 'Cargo Village / FG-05',
    destinationAr: 'قرية الشحن / FG-05',
    region: 'Dubai City',
    rateAed: 1000,
    toolChargeRule: 'none',
    aliases: ['cargo village', 'fg-05', 'fg05', 'dubai cargo village', 'dxb cargo'],
  },
  {
    id: 'sharjah-industrial',
    destination: 'Sharjah Industrial Area',
    destinationAr: 'المنطقة الصناعية الشارقة',
    region: 'Sharjah & Northern Emirates',
    rateAed: 1300,
    toolChargeRule: 'none',
    aliases: ['sharjah industrial area', 'sharjah industrial', 'shj industrial'],
  },
  {
    id: 'sharjah-saif-zone',
    destination: 'Sharjah SAIF Zone',
    destinationAr: 'المنطقة الحرة لمطار الشارقة (SAIF)',
    region: 'Sharjah & Northern Emirates',
    rateAed: 1300,
    toolChargeRule: 'none',
    aliases: ['sharjah saif zone', 'saif zone', 'saif'],
  },
  {
    id: 'sajja-industrial',
    destination: 'Sajja Industrial Area',
    destinationAr: 'منطقة الصجعة الصناعية',
    region: 'Sharjah & Northern Emirates',
    rateAed: 1250,
    toolChargeRule: 'none',
    aliases: ['sajja industrial area', 'sajja', 'al sajaa', 'sajaa industrial'],
  },
  {
    id: 'umm-al-quwain',
    destination: 'Umm Al Quwain',
    destinationAr: 'أم القيوين',
    region: 'Sharjah & Northern Emirates',
    rateAed: 1600,
    toolChargeRule: 'fixed',
    toolChargeAed: 420,
    aliases: ['umm al quwain', 'umm al quawain', 'uaq', 'umm al qaiwain'],
  },
  {
    id: 'sharjah-hamriya',
    destination: 'Sharjah Hamriya Free Zone',
    destinationAr: 'المنطقة الحرة بالحمرية الشارقة',
    region: 'Sharjah & Northern Emirates',
    rateAed: 1350,
    toolChargeRule: 'none',
    aliases: ['sharjah hamriya free zone', 'hamriya free zone', 'hamriyah free zone', 'hamriya', 'hfza'],
  },
  {
    id: 'rak-exit-119',
    destination: 'RAK Exit 119',
    destinationAr: 'رأس الخيمة مخرج 119',
    region: 'Sharjah & Northern Emirates',
    rateAed: 2000,
    toolChargeRule: 'team_confirm',
    aliases: ['rak exit 119', 'exit 119'],
  },
  {
    id: 'rak-al-ghail',
    destination: 'RAK Al Ghail',
    destinationAr: 'الغيل رأس الخيمة',
    region: 'Sharjah & Northern Emirates',
    rateAed: 2000,
    toolChargeRule: 'team_confirm',
    aliases: ['rak al ghail', 'al ghail', 'ghail'],
  },
  {
    id: 'rak-city-port-saqr',
    destination: 'RAK City / Port Saqr',
    destinationAr: 'مدينة رأس الخيمة / ميناء صقر',
    region: 'Sharjah & Northern Emirates',
    rateAed: 2250,
    toolChargeRule: 'team_confirm',
    aliases: ['rak city', 'port saqr', 'saqr port', 'ras al khaimah', 'rak'],
  },
  {
    id: 'ajman-free-zone',
    destination: 'Ajman / Ajman Free Zone',
    destinationAr: 'عجمان / المنطقة الحرة بعجمان',
    region: 'Sharjah & Northern Emirates',
    rateAed: 1450,
    toolChargeRule: 'team_confirm',
    aliases: ['ajman free zone', 'ajman industrial', 'ajman', 'afz'],
  },
  {
    id: 'kizad-abu-dhabi',
    destination: 'KIZAD Abu Dhabi',
    destinationAr: 'كيزاد أبوظبي',
    region: 'Abu Dhabi & Al Ain',
    rateAed: 1150,
    toolChargeRule: 'none',
    aliases: ['kizad abu dhabi', 'kizad', 'kezad', 'khalifa industrial zone'],
  },
  {
    id: 'abu-dhabi-mussafah',
    destination: 'Abu Dhabi Mussafah',
    destinationAr: 'مصفح أبوظبي',
    region: 'Abu Dhabi & Al Ain',
    rateAed: 1550,
    toolChargeRule: 'none',
    aliases: ['abu dhabi mussafah', 'mussafah', 'musaffah', 'icad'],
  },
  {
    id: 'abu-dhabi-city-port-zayed',
    destination: 'Abu Dhabi City / Port Zayed',
    destinationAr: 'مدينة أبوظبي / ميناء زايد',
    region: 'Abu Dhabi & Al Ain',
    rateAed: 1950,
    toolChargeRule: 'none',
    aliases: ['abu dhabi city', 'port zayed', 'mina zayed', 'abu dhabi'],
  },
  {
    id: 'fujairah',
    destination: 'Fujairah',
    destinationAr: 'الفجيرة',
    region: 'Sharjah & Northern Emirates',
    rateAed: 2800,
    toolChargeRule: 'none',
    aliases: ['fujairah', 'port of fujairah', 'al fujairah'],
  },
  {
    id: 'al-ain',
    destination: 'Al Ain',
    destinationAr: 'العين',
    region: 'Abu Dhabi & Al Ain',
    rateAed: 2100,
    toolChargeRule: 'none',
    aliases: ['al ain', 'al-ain', 'ain industrial'],
  },
];

export type RateInquiryStatus =
  | 'quoted'
  | 'clarify_missing_destination'
  | 'flagged_for_human_review';

export interface RateInquiryAnalysis {
  status: RateInquiryStatus;
  matchedRoute: RateCardEntry | null;
  matchType: 'exact' | 'alias_or_nearby' | 'none';
  matchedKeyword: string | null;
  containerSize: '20ft' | '40ft' | '20ft / 40ft' | null;
  detectedLanguage: 'ar' | 'en';
  customerName: string;
  flagReasons: string[];
  draftSubject: string;
  draftBody: string;
}

const FLAG_PATTERNS: Array<{ reason: string; regex: RegExp }> = [
  {
    reason: 'Multiple containers or bulk shipment requested',
    regex:
      /\b(\d+\s*(x|containers?|cntrs?|teus?|feus?|trucks?|trips?|loads?)|multiple\s+containers?|several\s+containers?|bulk\s+quote|monthly\s+volume|weekly\s+shipment|fleet\s+contract)\b/i,
  },
  {
    reason: 'Special cargo or non-standard equipment mentioned',
    regex:
      /\b(reefer|refrigerated|chilled|frozen|cold\s+chain|hazmat|hazardous|dg\s+cargo|dangerous\s+goods|imdg|oversize|over-?dimensional|oog|out\s+of\s+gauge|lowbed|low\s+bed|heavy\s+machinery|iso\s+tank|flexitank|perishable|explosive|chemical)\b/i,
  },
  {
    reason: 'Urgent or same-day delivery schedule requested',
    regex: /\b(urgent|urgently|asap|emergency|immediately|right\s+now|within\s+1\s*hour|same[- ]day\s+rush)\b/i,
  },
  {
    reason: 'Discount, negotiation, or custom pricing requested',
    regex:
      /\b(discount|cheaper|lower\s+(rate|price)|reduce\s+(the\s+)?rate|best\s+(possible\s+)?price|negotiate|negotiation|special\s+rate|beat\s+this\s+quote)\b/i,
  },
  {
    reason: 'Pickup origin other than Jebel Ali mentioned',
    regex:
      /\b(from|pickup\s+(at|from|in)|ex[- ]works?\s+in)\s+(khalifa\s+port|kizad|port\s+rashid|mina\s+rashid|port\s+zayed|sharjah|ajman|fujairah|khorfakkan|sohar|muscat|abu\s+dhabi|al\s+ain|al\s+quoz|rak)\b/i,
  },
];

const UNLISTED_DESTINATION_HINTS =
  /\b(sohar|muscat|salalah|duqm|oman|saudi|riyadh|dammam|jeddah|bahrain|qatar|doha|kuwait|ruwais|liwa|madinat\s+zayed|hatta|kalba|khorfakkan|dibba|palm\s+jumeirah|deira\s+islands|dubai\s+marina)\b/i;

function extractCustomerName(fromHeader: string): string {
  const cleaned = fromHeader.replace(/<[^>]+>/g, '').replace(/["']/g, '').trim();
  if (!cleaned || cleaned.includes('@')) {
    const local = fromHeader.split('@')[0]?.replace(/[^a-zA-Z\s]/g, ' ').trim();
    if (local && local.length >= 2) {
      return local.charAt(0).toUpperCase() + local.slice(1);
    }
    return 'Valued Customer';
  }
  return cleaned;
}

function detectContainerSize(text: string): '20ft' | '40ft' | '20ft / 40ft' | null {
  const has20 = /\b(20\s*ft|20'|20\s*foot|20gp|20dc|twenty[- ]foot)\b/i.test(text);
  const has40 = /\b(40\s*ft|40'|40\s*foot|40gp|40hc|40hq|forty[- ]foot)\b/i.test(text);
  if (has20 && has40) return '20ft / 40ft';
  if (has20) return '20ft';
  if (has40) return '40ft';
  return null;
}

function findMatchingRateRoute(text: string): {
  route: RateCardEntry | null;
  matchType: 'exact' | 'alias_or_nearby' | 'none';
  matchedKeyword: string | null;
} {
  const normalized = text.toLowerCase().replace(/[^a-z0-9/\-\s]/g, ' ');

  // 1. Check exact destination names longest-first so "Jebel Ali Industrial Area" beats "Jebel Ali"
  const sortedByDestLength = [...RATE_CARD_2026].sort(
    (a, b) => b.destination.length - a.destination.length
  );
  for (const entry of sortedByDestLength) {
    const destLower = entry.destination.toLowerCase();
    const parts = destLower.split('/').map((s) => s.trim());
    if (normalized.includes(destLower)) {
      return { route: entry, matchType: 'exact', matchedKeyword: entry.destination };
    }
    for (const part of parts) {
      if (part.length >= 3 && new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(normalized)) {
        return { route: entry, matchType: 'exact', matchedKeyword: part };
      }
    }
  }

  // 2. Check aliases longest-first
  const aliasPairs: Array<{ alias: string; entry: RateCardEntry }> = [];
  for (const entry of RATE_CARD_2026) {
    for (const alias of entry.aliases) {
      aliasPairs.push({ alias: alias.toLowerCase(), entry });
    }
  }
  aliasPairs.sort((a, b) => b.alias.length - a.alias.length);

  for (const { alias, entry } of aliasPairs) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`\\b${escaped}\\b`, 'i').test(normalized)) {
      return { route: entry, matchType: 'alias_or_nearby', matchedKeyword: alias };
    }
  }

  return { route: null, matchType: 'none', matchedKeyword: null };
}

export function formatToolChargesNote(entry: RateCardEntry, lang: 'en' | 'ar' = 'en'): string {
  if (entry.toolChargeRule === 'fixed' && entry.toolChargeAed) {
    return lang === 'ar'
      ? `رسوم البوابات/الطرق: ${entry.toolChargeAed} درهم إماراتي`
      : `Tool charges: AED ${entry.toolChargeAed}`;
  }
  if (entry.toolChargeRule === 'team_confirm') {
    return lang === 'ar'
      ? 'رسوم البوابات/الطرق: إضافية (سيؤكد فريقنا المبلغ الدقيق عند التأكيد)'
      : 'Tool charges: applicable (our team will confirm the exact tool fee)';
  }
  return '';
}

export function analyzeRateInquiryEmail(input: {
  from: string;
  subject: string;
  bodyText: string;
}): RateInquiryAnalysis {
  const combinedText = `${input.subject || ''}\n${input.bodyText || ''}`;
  const isArabic = /[\u0600-\u06FF]/.test(combinedText);
  const lang: 'ar' | 'en' = isArabic ? 'ar' : 'en';
  const customerName = extractCustomerName(input.from || '');
  const baseSubject = (input.subject || 'Rate Inquiry').replace(/^re:\s*/i, '').trim();
  const draftSubject = `Re: ${baseSubject} - GMG Transport Rate Quote`;

  const containerSize = detectContainerSize(combinedText);
  const { route, matchType, matchedKeyword } = findMatchingRateRoute(combinedText);

  const flagReasons: string[] = [];
  for (const rule of FLAG_PATTERNS) {
    if (rule.regex.test(combinedText)) {
      flagReasons.push(rule.reason);
    }
  }
  if (!route && UNLISTED_DESTINATION_HINTS.test(combinedText)) {
    flagReasons.push('Destination requested is not on the Jebel Ali 2026 Rate Card');
  }

  const signatureEn =
    'GMG Transport Services\nPhone: +971 55 780 6988 | Email: info@gmgtransport.ae | Website: https://gmgtransport.ae';
  const signatureAr =
    'GMG Transport Services\nالهاتف: +971 55 780 6988 | البريد: info@gmgtransport.ae | الموقع: https://gmgtransport.ae';

  // Rule 4: Flag unusual / unlisted destination requests — DO NOT quote
  if (flagReasons.length > 0) {
    const draftBody =
      lang === 'ar'
        ? `السيد/ة ${customerName}،\n\nشكراً لتواصلكم مع GMG Transport Services.\n\nلقد استلمنا طلبكم ونود إعلامكم بأن فريق العمليات لدينا يراجع التفاصيل المذكورة في رسالتكم وسيتواصل معكم قريباً بالتفاصيل الكاملة.\n\nمع أطيب التحيات،\n${signatureAr}`
        : `Dear ${customerName},\n\nThank you for contacting GMG Transport Services.\n\nOur operations team is reviewing your transport request and will get back to you shortly.\n\nBest regards,\n${signatureEn}`;

    return {
      status: 'flagged_for_human_review',
      matchedRoute: route,
      matchType,
      matchedKeyword,
      containerSize,
      detectedLanguage: lang,
      customerName,
      flagReasons,
      draftSubject: `Re: ${baseSubject} - GMG Transport Services`,
      draftBody,
    };
  }

  // Rule 5: No destination mentioned -> ask for destination & container size (20ft or 40ft)
  if (!route) {
    const draftBody =
      lang === 'ar'
        ? `السيد/ة ${customerName}،\n\nشكراً لتواصلكم مع GMG Transport Services.\n\nلتزويدكم بالسعر الدقيق للنقل من جبل علي، يرجى تأكيد الوجهة المطلوبة وحجم الحاوية (20ft أو 40ft).\n\nمع أطيب التحيات،\n${signatureAr}`
        : `Dear ${customerName},\n\nThank you for contacting GMG Transport Services.\n\nTo provide an accurate container transport rate from Jebel Ali, could you please confirm your delivery destination and container size (20ft or 40ft)?\n\nBest regards,\n${signatureEn}`;

    return {
      status: 'clarify_missing_destination',
      matchedRoute: null,
      matchType: 'none',
      matchedKeyword: null,
      containerSize,
      detectedLanguage: lang,
      customerName,
      flagReasons: [],
      draftSubject,
      draftBody,
    };
  }

  // Quoted strictly from RATE_CARD_2026
  const toolLineEn =
    route.toolChargeRule === 'fixed' && route.toolChargeAed
      ? `\n- Tool Charges: AED ${route.toolChargeAed}`
      : route.toolChargeRule === 'team_confirm'
      ? `\n- Tool Charges: Applicable (our team will confirm the exact amount)`
      : '';

  const toolLineAr =
    route.toolChargeRule === 'fixed' && route.toolChargeAed
      ? `\n- رسوم البوابات/الطرق: ${route.toolChargeAed} درهم إماراتي`
      : route.toolChargeRule === 'team_confirm'
      ? `\n- رسوم البوابات/الطرق: إضافية (سيؤكد فريقنا المبلغ الدقيق)`
      : '';

  const matchConfirmationEn =
    matchType === 'alias_or_nearby' && matchedKeyword
      ? `Based on your reference to "${matchedKeyword}", please confirm your destination is ${route.destination}.\n\n`
      : '';

  const matchConfirmationAr =
    matchType === 'alias_or_nearby' && matchedKeyword
      ? `بناءً على إشارتكم إلى "${matchedKeyword}"، يرجى تأكيد أن الوجهة المطلوبة هي ${route.destinationAr} (${route.destination}).\n\n`
      : '';

  const draftBody =
    lang === 'ar'
      ? `السيد/ة ${customerName}،\n\nشكراً لتواصلكم مع GMG Transport Services.\n\n${matchConfirmationAr}فيما يلي عرض السعر للنقل من جبل علي:\n- المسار: من جبل علي إلى ${route.destination} (${route.destinationAr})\n- السعر: ${route.rateAed} درهم إماراتي للرحلة${toolLineAr}\n\nالشروط والأحكام:\n- شروط الائتمان: 30 يوماً\n- الوقت المجاني: من 4 إلى 6 ساعات\n- رسوم الانتظار: 500 درهم إماراتي لليوم بعد الوقت المجاني\n- رسوم الفحص: 100 درهم إماراتي لكل حاوية\n\nيرجى تأكيد حجم الحاوية (${containerSize || '20ft أو 40ft'}) وتاريخ التحميل المطلوب وجاهزية إذن التسليم (DO) لنتمكن من ترتيب الجدولة.\n\nمع أطيب التحيات،\n${signatureAr}`
      : `Dear ${customerName},\n\nThank you for contacting GMG Transport Services.\n\n${matchConfirmationEn}Please find our container transport rate below:\n- Route: From Jebel Ali to ${route.destination}\n- Rate: AED ${route.rateAed} per trip${toolLineEn}\n\nTerms & Conditions:\n- Credit terms: 30 days\n- Free time: 4 to 6 hours\n- Waiting charges: AED 500 per day after free time\n- Inspection charges: AED 100 per container\n\nPlease confirm your container size (${containerSize || '20ft or 40ft'}), preferred pickup date, and Delivery Order (DO) readiness so we can proceed.\n\nBest regards,\n${signatureEn}`;

  return {
    status: 'quoted',
    matchedRoute: route,
    matchType,
    matchedKeyword,
    containerSize,
    detectedLanguage: lang,
    customerName,
    flagReasons: [],
    draftSubject,
    draftBody,
  };
}
