import React, { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  FileCheck2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Printer,
  ShieldCheck,
  Truck,
  Users,
} from 'lucide-react';
import { SafeImage } from '../components/SafeImage';

type FlyerLangMode = 'bilingual' | 'en' | 'ar';

const SOCIAL_SNIPPETS = {
  instagramEn: `Need reliable UAE cargo transport, customs clearance, or Dubai Municipality inspection support?
Our Sharjah Industrial Area 12 fleet (14ft, 20ft, 40ft & 40ft skeleton trailers) + 12 veteran drivers deliver on time.
Call or WhatsApp +971 50 272 8715 | karansinghgmtpt@gmail.com #UAELogistics #SharjahTransport`,
  instagramAr: `تحتاج نقل بضائع موثوق في الإمارات أو دعم التخليص الجمركي وفحص بلدية دبي؟
أسطولنا في الصناعية 12 بالشارقة (14 و20 و40 قدم ومقطورات حاويات 40 قدم) مع 12 سائقاً محترفاً يلتزم بالموعد.
اتصل أو راسلنا واتساب: 971502728715+ | karansinghgmtpt@gmail.com #نقل_بضائع #الشارقة`,
  whatsappEn: `GMG Transport (Sharjah Industrial Area 12): 14ft, 20ft, 40ft trucks & 2×40ft container skeleton trailers.
Proven cargo haulage, customs clearance & Dubai Municipality (DM) inspection support by 12 drivers (10+ yrs exp).
Book now on WhatsApp/Call: +971 50 272 8715 | Email: karansinghgmtpt@gmail.com`,
  whatsappAr: `نقل وتخليص موثوق من الصناعية 12 بالشارقة: شاحنات 14 و20 و40 قدم ومقطورتا حاويات 40 قدم.
خبرة مجربة في نقل البضائع والتخليص الجمركي وفحوصات بلدية دبي مع 12 سائقاً (+10 سنوات خبرة).
للحجز الفوري عبر واتساب أو الاتصال: 971502728715+ | karansinghgmtpt@gmail.com`,
};

export function FlyerPage({ onNavigate }: { onNavigate?: (path: string) => void }) {
  const [langMode, setLangMode] = useState<FlyerLangMode>('bilingual');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard unsupported
    }
  };

  const whatsappDirect =
    'https://wa.me/971502728715?text=' +
    encodeURIComponent(
      'Hello, I would like a quote for cargo transport / customs & DM inspection assistance from Sharjah Industrial Area 12.'
    );

  const showEn = langMode === 'bilingual' || langMode === 'en';
  const showAr = langMode === 'bilingual' || langMode === 'ar';

  return (
    <div className="bg-slate-100 min-h-screen py-8 sm:py-10 print:bg-white print:py-0">
      {/* Control Toolbar (Hidden on Print) */}
      <div className="max-w-[920px] mx-auto px-4 mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <p className="text-xs font-semibold text-blue-900">
            Sharjah Industrial Area 12 · Marketing &amp; Print Kit
          </p>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            Bilingual A4 Company Flyer &amp; Social Copy
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
            {(
              [
                { id: 'bilingual', label: 'EN + AR' },
                { id: 'en', label: 'English' },
                { id: 'ar', label: 'العربية' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLangMode(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  langMode === tab.id
                    ? 'bg-[#0B2A5B] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[38px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Save A4 PDF</span>
          </button>
        </div>
      </div>

      {/* =====================================================================
          PRINTABLE A4 FLYER SHEET (Royal Blue & Safety Orange)
         ===================================================================== */}
      <div className="max-w-[820px] mx-auto px-4 print:max-w-none print:px-0">
        <article
          aria-label="A4 Transport & Logistics Flyer"
          className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-lg print:border-0 print:rounded-none print:shadow-none"
        >
          {/* 1. HERO BAND (Blue & Orange + Truck Photography) */}
          <div className="relative bg-[#0B2A5B] text-white overflow-hidden">
            <div className="h-1.5 w-full bg-[#F97316]" />

            <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
              <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-orange-300">
                    <span>Sharjah Industrial Area 12, UAE</span>
                    <span aria-hidden="true">·</span>
                    <span dir="rtl">المنطقة الصناعية 12، الشارقة</span>
                  </div>

                  {showEn && (
                    <div className="space-y-2">
                      <h2 className="font-display font-bold text-3xl sm:text-4xl leading-[1.1] tracking-tight text-white text-balance">
                        Reliable Freight. Fast Clearance.{' '}
                        <span className="text-[#FB923C]">Built to Deliver.</span>
                      </h2>
                      <p className="text-sm text-blue-100 leading-relaxed max-w-lg">
                        End-to-end commercial cargo haulage, customs clearance support, and Dubai
                        Municipality inspection assistance across all 7 Emirates.
                      </p>
                    </div>
                  )}

                  {showAr && (
                    <div
                      dir="rtl"
                      className={`space-y-1.5 ${showEn ? 'pt-3 border-t border-white/15' : ''}`}
                    >
                      <h2 className="font-display font-bold text-2xl sm:text-3xl leading-snug text-white">
                        شحن موثوق. تخليص سريع.{' '}
                        <span className="text-[#FB923C]">التزام بالتوصيل في الموعد.</span>
                      </h2>
                      <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">
                        نقل البضائع التجارية، ودعم التخليص الجمركي، والمساعدة في فحوصات بلدية دبي
                        بخبرة ميدانية موثوقة في جميع إمارات الدولة.
                      </p>
                    </div>
                  )}
                </div>

                {/* Key Fleet & Team Proof Strip */}
                <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/15">
                  <div>
                    <p className="font-display font-bold text-xl text-[#FB923C] tabular-nums">
                      12 Drivers
                    </p>
                    <p className="text-[11px] text-blue-100">10+ yrs exp each</p>
                  </div>
                  <div>
                    <p className="font-display font-bold text-xl text-white tabular-nums">
                      14ft–40ft
                    </p>
                    <p className="text-[11px] text-blue-100">Box &amp; flatbed trucks</p>
                  </div>
                  <div>
                    <p className="font-display font-bold text-xl text-[#FB923C] tabular-nums">
                      2 × 40ft
                    </p>
                    <p className="text-[11px] text-blue-100">Skeleton trailers</p>
                  </div>
                </div>
              </div>

              <div className="md:col-span-5 relative min-h-[240px] md:min-h-full bg-[#081F44]">
                <SafeImage
                  src="/src/assets/images/flyer_truck_hero_1796133240345.jpg"
                  alt="Blue and orange heavy container and cargo transport fleet in Sharjah UAE"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-[#0B2A5B] via-[#0B2A5B]/25 to-transparent" />
              </div>
            </div>
          </div>

          {/* 2. SERVICES & PROVEN EXPERIENCE */}
          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-3">
              {showEn && (
                <h3 className="font-display font-bold text-xl text-[#0B2A5B]">
                  Core Transport &amp; Clearance Services
                </h3>
              )}
              {showAr && (
                <h3 dir="rtl" className="font-display font-bold text-xl text-[#0B2A5B]">
                  خدمات النقل والتخليص الرئيسية
                </h3>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Service 1 */}
              <div className="rounded-lg border border-blue-100 bg-slate-50 p-4 space-y-2.5">
                <div className="w-9 h-9 rounded-md bg-[#0B2A5B] text-[#FB923C] flex items-center justify-center">
                  <Truck className="w-5 h-5" />
                </div>
                {showEn && (
                  <div className="space-y-1">
                    <h4 className="font-display font-bold text-base text-[#0B2A5B]">
                      01. Cargo Transport
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Safe door-to-door commercial freight &amp; container transport from Sharjah
                      Industrial Area 12 to ports, warehouses, and all Emirates.
                    </p>
                  </div>
                )}
                {showAr && (
                  <div
                    dir="rtl"
                    className={`space-y-1 ${showEn ? 'pt-2 border-t border-slate-200' : ''}`}
                  >
                    <h4 className="font-display font-bold text-sm text-[#0B2A5B]">
                      نقل البضائع والحاويات
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      شحن تجاري آمن من الباب إلى الباب ومن الموانئ والمستودعات عبر جميع إمارات
                      الدولة.
                    </p>
                  </div>
                )}
              </div>

              {/* Service 2 */}
              <div className="rounded-lg border border-blue-100 bg-slate-50 p-4 space-y-2.5">
                <div className="w-9 h-9 rounded-md bg-[#F97316] text-white flex items-center justify-center">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                {showEn && (
                  <div className="space-y-1">
                    <h4 className="font-display font-bold text-base text-[#0B2A5B]">
                      02. Customs Clearance Support
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Hands-on customs coordination already completed smoothly for many import and
                      export clients across UAE ports.
                    </p>
                  </div>
                )}
                {showAr && (
                  <div
                    dir="rtl"
                    className={`space-y-1 ${showEn ? 'pt-2 border-t border-slate-200' : ''}`}
                  >
                    <h4 className="font-display font-bold text-sm text-[#0B2A5B]">
                      دعم التخليص الجمركي
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      متابعة شاملة لمعاملات الجمارك تم تنفيذها بنجاح للعديد من عملائنا في موانئ
                      الدولة.
                    </p>
                  </div>
                )}
              </div>

              {/* Service 3 */}
              <div className="rounded-lg border border-blue-100 bg-slate-50 p-4 space-y-2.5">
                <div className="w-9 h-9 rounded-md bg-[#0B2A5B] text-[#FB923C] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                {showEn && (
                  <div className="space-y-1">
                    <h4 className="font-display font-bold text-base text-[#0B2A5B]">
                      03. Dubai Municipality (DM) Inspection Assistance
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Proven DM inspection support—we have already handled customs and DM
                      inspections for many clients without delays.
                    </p>
                  </div>
                )}
                {showAr && (
                  <div
                    dir="rtl"
                    className={`space-y-1 ${showEn ? 'pt-2 border-t border-slate-200' : ''}`}
                  >
                    <h4 className="font-display font-bold text-sm text-[#0B2A5B]">
                      المساعدة في فحص بلدية دبي (DM)
                    </h4>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      خبرة مجربة في فحوصات بلدية دبي؛ أنجزنا بالفعل معاملات الجمارك والفحص للعديد
                      من العملاء.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* 3. FLEET CAPACITY + CONTAINER TRAILER PHOTO */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch pt-2">
              <div className="md:col-span-5 rounded-lg overflow-hidden border border-slate-200 min-h-[190px]">
                <SafeImage
                  src="/src/assets/images/flyer_skeleton_trailer_1796133240353.jpg"
                  alt="Blue and orange prime mover pulling 40ft skeleton trailer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="md:col-span-7 rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  {showEn && (
                    <h3 className="font-display font-bold text-lg text-[#0B2A5B]">
                      Our Versatile Fleet
                    </h3>
                  )}
                  {showAr && (
                    <h3 dir="rtl" className="font-display font-bold text-lg text-[#0B2A5B]">
                      أسطولنا الجاهز لجميع الحمولات
                    </h3>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-md bg-blue-50/70 border border-blue-100">
                    {showEn && (
                      <p className="font-bold text-[#0B2A5B]">14ft Trucks</p>
                    )}
                    {showAr && (
                      <p dir="rtl" className="font-semibold text-[#EA580C]">
                        شاحنات 14 قدم
                      </p>
                    )}
                    <p className="text-slate-600 mt-0.5">
                      {showEn ? 'Rapid city & warehouse deliveries' : 'توصيل سريع داخل المدن'}
                    </p>
                  </div>

                  <div className="p-3 rounded-md bg-blue-50/70 border border-blue-100">
                    {showEn && (
                      <p className="font-bold text-[#0B2A5B]">20ft Trucks</p>
                    )}
                    {showAr && (
                      <p dir="rtl" className="font-semibold text-[#EA580C]">
                        شاحنات 20 قدم
                      </p>
                    )}
                    <p className="text-slate-600 mt-0.5">
                      {showEn ? 'Mid-load commercial freight' : 'شحن تجاري متوسط الحجم'}
                    </p>
                  </div>

                  <div className="p-3 rounded-md bg-blue-50/70 border border-blue-100">
                    {showEn && (
                      <p className="font-bold text-[#0B2A5B]">40ft Trucks</p>
                    )}
                    {showAr && (
                      <p dir="rtl" className="font-semibold text-[#EA580C]">
                        شاحنات 40 قدم
                      </p>
                    )}
                    <p className="text-slate-600 mt-0.5">
                      {showEn ? 'High-volume industrial haulage' : 'نقل صناعي وتجاري كبير'}
                    </p>
                  </div>

                  <div className="p-3 rounded-md bg-orange-50 border border-orange-200">
                    {showEn && (
                      <p className="font-bold text-[#0B2A5B]">2 × 40ft Skeleton Trailers</p>
                    )}
                    {showAr && (
                      <p dir="rtl" className="font-semibold text-[#EA580C]">
                        مقطورتان هيكليتان 40 قدم
                      </p>
                    )}
                    <p className="text-slate-600 mt-0.5">
                      {showEn
                        ? 'Dedicated container port transport'
                        : 'مخصصة لنقل الحاويات من الموانئ'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 4. WHY CHOOSE US (4 Pillars) */}
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 pb-2.5">
                {showEn && (
                  <h3 className="font-display font-bold text-xl text-[#0B2A5B]">
                    Why Choose Us
                  </h3>
                )}
                {showAr && (
                  <h3 dir="rtl" className="font-display font-bold text-xl text-[#0B2A5B]">
                    لماذا تختارنا؟
                  </h3>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                  <Users className="w-4 h-4 text-[#F97316]" />
                  {showEn && (
                    <>
                      <p className="font-bold text-[#0B2A5B]">12 Experienced Drivers</p>
                      <p className="text-slate-600 leading-relaxed">
                        Every driver brings 10+ years of UAE road &amp; port experience.
                      </p>
                    </>
                  )}
                  {showAr && (
                    <div dir="rtl" className={showEn ? 'pt-1.5 border-t border-slate-200' : ''}>
                      <p className="font-bold text-[#0B2A5B]">12 سائقاً بخبرة +10 سنوات</p>
                      <p className="text-slate-600 leading-relaxed">
                        خبرة واسعة لكل سائق في طرق وموانئ الإمارات.
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                  <Truck className="w-4 h-4 text-[#F97316]" />
                  {showEn && (
                    <>
                      <p className="font-bold text-[#0B2A5B]">Flexible Fleet</p>
                      <p className="text-slate-600 leading-relaxed">
                        Right truck size ready on call—14ft, 20ft, 40ft &amp; skeleton trailers.
                      </p>
                    </>
                  )}
                  {showAr && (
                    <div dir="rtl" className={showEn ? 'pt-1.5 border-t border-slate-200' : ''}>
                      <p className="font-bold text-[#0B2A5B]">أسطول مرن ومتنوع</p>
                      <p className="text-slate-600 leading-relaxed">
                        شاحنات 14 و20 و40 قدم ومقطورات حاويات جاهزة للطلب.
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                  <Clock className="w-4 h-4 text-[#F97316]" />
                  {showEn && (
                    <>
                      <p className="font-bold text-[#0B2A5B]">On-Time Delivery</p>
                      <p className="text-slate-600 leading-relaxed">
                        Punctual dispatch and reliable turnaround to keep your cargo moving.
                      </p>
                    </>
                  )}
                  {showAr && (
                    <div dir="rtl" className={showEn ? 'pt-1.5 border-t border-slate-200' : ''}>
                      <p className="font-bold text-[#0B2A5B]">تسليم دقيق في الموعد</p>
                      <p className="text-slate-600 leading-relaxed">
                        التزام تام بمواعيد التحميل والتسليم دون تأخير.
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                  <FileCheck2 className="w-4 h-4 text-[#F97316]" />
                  {showEn && (
                    <>
                      <p className="font-bold text-[#0B2A5B]">Customs &amp; DM Support</p>
                      <p className="text-slate-600 leading-relaxed">
                        Proven track record clearing customs &amp; Dubai Municipality inspections.
                      </p>
                    </>
                  )}
                  {showAr && (
                    <div dir="rtl" className={showEn ? 'pt-1.5 border-t border-slate-200' : ''}>
                      <p className="font-bold text-[#0B2A5B]">دعم الجمارك وبلدية دبي</p>
                      <p className="text-slate-600 leading-relaxed">
                        سجل ناجح في تخليص المعاملات وفحوصات بلدية دبي.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 5. CTA & CONTACT FOOTER BAR (Blue & Orange) */}
          <div className="bg-[#0B2A5B] text-white p-6 sm:p-8 border-t-4 border-[#F97316]">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-1.5">
                {showEn && (
                  <p className="font-display font-bold text-xl text-white">
                    Book Your Truck or Request Customs &amp; DM Support Today
                  </p>
                )}
                {showAr && (
                  <p dir="rtl" className="font-display font-bold text-lg text-[#FB923C]">
                    احجز شاحنتك أو اطلب دعم التخليص وفحص بلدية دبي اليوم
                  </p>
                )}
                <p className="text-xs text-blue-100">
                  {showEn && 'Fast dispatch & quotations directly from Sharjah Industrial Area 12'}
                  {showEn && showAr && ' · '}
                  {showAr && <span dir="rtl">انطلاق سريع وتسعير فوري من الصناعية 12 بالشارقة</span>}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 print:hidden">
                <a
                  href={whatsappDirect}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp +971 50 272 8715</span>
                </a>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/book')}
                    className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-md bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Book Online</span>
                  </button>
                )}
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-white/15 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#FB923C] shrink-0" />
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-blue-200">
                    Phone / WhatsApp
                  </p>
                  <p className="font-mono font-bold text-white tabular-nums">+971 50 272 8715</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#FB923C] shrink-0" />
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-blue-200">Email</p>
                  <p className="font-mono font-bold text-white">karansinghgmtpt@gmail.com</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#FB923C] shrink-0" />
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-blue-200">Location</p>
                  <p className="font-semibold text-white">
                    Sharjah Industrial Area 12, UAE
                  </p>
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>

      {/* =====================================================================
          3-LINE SOCIAL MEDIA COPY (Instagram & WhatsApp Status — EN & AR)
         ===================================================================== */}
      <section className="max-w-[820px] mx-auto px-4 mt-10 space-y-5 print:hidden">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#EA580C]">
            Ready-to-Post 3-Line Social Copy
          </p>
          <h2 className="font-display font-bold text-xl text-[#0B2A5B]">
            Instagram &amp; WhatsApp Status Versions (English &amp; Arabic)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              key: 'instagramEn',
              title: 'Instagram Caption (English · 3 Lines)',
              dir: 'ltr' as const,
              text: SOCIAL_SNIPPETS.instagramEn,
            },
            {
              key: 'instagramAr',
              title: 'كابشن إنستغرام (العربية · 3 أسطر)',
              dir: 'rtl' as const,
              text: SOCIAL_SNIPPETS.instagramAr,
            },
            {
              key: 'whatsappEn',
              title: 'WhatsApp Status (English · 3 Lines)',
              dir: 'ltr' as const,
              text: SOCIAL_SNIPPETS.whatsappEn,
            },
            {
              key: 'whatsappAr',
              title: 'حالة واتساب (العربية · 3 أسطر)',
              dir: 'rtl' as const,
              text: SOCIAL_SNIPPETS.whatsappAr,
            },
          ].map((item) => (
            <div
              key={item.key}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-[#0B2A5B]">{item.title}</h3>
                  <button
                    type="button"
                    onClick={() => void handleCopy(item.key, item.text)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-50 hover:bg-blue-100 text-[#0B2A5B] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedKey === item.key ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <p
                  dir={item.dir}
                  className="text-xs text-slate-700 leading-relaxed whitespace-pre-line bg-slate-50 border border-slate-200 rounded-lg p-3.5"
                >
                  {item.text}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
