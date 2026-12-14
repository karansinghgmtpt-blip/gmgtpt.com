import React, { useState } from 'react';
import {
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  FileCheck2,
  HelpCircle,
  Home,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { openCookieSettings } from '../lib/cookieConsent';

export type LegalOrFaqSection = 'faq' | 'privacy' | 'cookies' | 'terms' | 'cancellation';

interface LegalAndFaqPageProps {
  section: LegalOrFaqSection;
  onNavigate: (path: string) => void;
}

const FAQ_ITEMS = [
  {
    q: 'How far in advance should I book an airport or city transfer in the UAE?',
    a: 'We recommend booking at least 4–6 hours ahead for standard Dubai and Sharjah pickups, or 24 hours in advance for early-morning airport arrivals, VIP coaches, and multi-vehicle corporate events. For urgent same-day dispatch, message our WhatsApp desk directly.',
  },
  {
    q: 'Which UAE airports and emirates does GMG Transport LLC cover?',
    a: 'Our licensed chauffeurs serve Dubai International (DXB), Al Maktoum International (DWC), Zayed International Abu Dhabi (AUH), and Sharjah International (SHJ), as well as inter-emirate transfers across Dubai, Sharjah, Abu Dhabi, Ajman, UAQ, Ras Al Khaimah, and Fujairah.',
  },
  {
    q: 'Are your drivers experienced and professionally licensed?',
    a: 'Yes. GMG Transport LLC operates with a dedicated team of 12 full-time UAE-licensed drivers, clean modern vehicles, regular safety inspections, and commercial transport insurance.',
  },
  {
    q: 'Do you track incoming flights for airport pickups?',
    a: 'Yes. Share your flight number when booking and our dispatch team monitors landing times so your driver adjusts pickup timing if your flight arrives early or is delayed.',
  },
  {
    q: 'Can I book a vehicle with a driver on an hourly or full-day basis?',
    a: 'Yes. We offer flexible hourly and full-day chauffeur packages for corporate roadshows, hotel excursions, family sightseeing, and conference shuttles.',
  },
  {
    q: 'How do I modify or cancel an existing reservation?',
    a: 'Contact our dispatch team via phone or WhatsApp with your booking reference. Free modifications or cancellations apply within the notice window stated in our Cancellation Policy.',
  },
];

export function LegalAndFaqPage({ section, onNavigate }: LegalAndFaqPageProps) {
  const { content, faqs, getWhatsAppUrl } = useSite();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const faqList =
    faqs.length > 0
      ? faqs.map((item) => ({ q: item.questionEn, a: item.answerEn }))
      : FAQ_ITEMS;

  const metaMap: Record<
    LegalOrFaqSection,
    {
      title: string;
      eyebrow: string;
      subtitle: string;
      icon: React.ComponentType<{ className?: string }>;
      path: string;
    }
  > = {
    faq: {
      title: 'Frequently Asked Questions',
      eyebrow: 'BOOKING & PASSENGER SUPPORT',
      subtitle:
        'Everything you need to know about reservations, UAE airport pickups, chauffeurs, pricing, and schedule changes.',
      icon: HelpCircle,
      path: '/faq',
    },
    privacy: {
      title: 'Privacy Policy',
      eyebrow: 'LEGAL & DATA PROTECTION',
      subtitle:
        'How GMG Transport LLC collects, secures, and uses personal and trip details across the United Arab Emirates.',
      icon: Lock,
      path: '/privacy-policy',
    },
    cookies: {
      title: 'Cookie Policy',
      eyebrow: 'COOKIE PREFERENCES & TRACKING',
      subtitle:
        'Transparent disclosure of how GMG Transport LLC uses essential and optional cookies under UAE PDPL, GDPR, and CCPA principles.',
      icon: ShieldCheck,
      path: '/cookie-policy',
    },
    terms: {
      title: 'Terms & Conditions',
      eyebrow: 'LEGAL & SERVICE AGREEMENT',
      subtitle:
        'Standard service conditions governing passenger transport, hourly hires, pricing, and safety compliance.',
      icon: Scale,
      path: '/terms',
    },
    cancellation: {
      title: 'Cancellation Policy',
      eyebrow: 'BOOKING FLEXIBILITY & REFUNDS',
      subtitle:
        'Clear modification rules, free cancellation windows, airport grace periods, and refund timelines.',
      icon: CalendarCheck,
      path: '/cancellation-policy',
    },
  };

  const active = metaMap[section];
  const HeaderIcon = active.icon;

  const tabs: { key: LegalOrFaqSection; label: string; path: string }[] = [
    { key: 'faq', label: 'FAQ', path: '/faq' },
    { key: 'privacy', label: 'Privacy Policy', path: '/privacy-policy' },
    { key: 'cookies', label: 'Cookie Policy', path: '/cookie-policy' },
    { key: 'terms', label: 'Terms & Conditions', path: '/terms' },
    { key: 'cancellation', label: 'Cancellation Policy', path: '/cancellation-policy' },
  ];

  return (
    <div className="bg-[#F8FAFC] text-[#0F172A] min-h-screen">
      {/* Header */}
      <section className="bg-[#07111E] text-white border-b border-white/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 mb-5">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-[#F3D48B] transition-colors"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </a>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <a
              href="/sitemap"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/sitemap');
              }}
              className="text-slate-300 hover:text-[#F3D48B] transition-colors"
            >
              Site Map
            </a>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span className="text-[#F3D48B] font-medium" aria-current="page">
              {active.title}
            </span>
          </nav>

          <div className="flex items-start gap-4">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#D6A83E]/15 border border-[#D6A83E]/30 text-[#F3D48B] shrink-0">
              <HeaderIcon className="w-6 h-6" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F3D48B]">
                {active.eyebrow}
              </p>
              <h1 className="font-display font-bold text-3xl sm:text-4xl text-white mt-1.5">
                {active.title}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 mt-2 max-w-2xl">
                {active.subtitle}
              </p>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap gap-2">
            {tabs.map((tab) => (
              <a
                key={tab.key}
                href={tab.path}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(tab.path);
                }}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors ${
                  tab.key === section
                    ? 'bg-[#D6A83E] text-[#07111E]'
                    : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 hover:text-white'
                }`}
              >
                {tab.label}
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Body Content */}
      <section className="py-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          {section === 'faq' && (
            <div className="space-y-3">
              {faqList.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span className="font-display font-semibold text-sm sm:text-base text-[#10243A]">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#B68924] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-6 pb-5 pt-1 text-sm text-slate-600 leading-relaxed border-t border-slate-100">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {section === 'privacy' && (
            <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 text-sm text-slate-700 leading-relaxed">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 text-xs text-slate-500">
                <span>GMG Transport LLC · United Arab Emirates (Est. 2022)</span>
                <span>Last Updated: December 2026</span>
              </div>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  1. Information We Collect
                </h2>
                <p>
                  When you request a quote, book a ride, or contact our dispatch desk, we collect
                  the contact and trip details you provide—such as your name, phone/WhatsApp number,
                  email address, pickup and drop-off addresses, flight numbers, and passenger count.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  2. How We Use Your Details
                </h2>
                <p>
                  We use your information strictly to assign licensed drivers, coordinate timely
                  pickups, send booking confirmations and invoices, improve customer support, and
                  satisfy applicable UAE transport regulatory requirements. We never sell personal
                  data to third parties.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  3. Data Retention &amp; Security
                </h2>
                <p>
                  Booking records are stored using encrypted cloud infrastructure with role-based
                  access limited to authorized dispatchers and assigned drivers. You may request
                  correction or deletion of your contact records at any time via{' '}
                  <a
                    href={`mailto:${content.contact_email || 'karansinghgmtpt@gmail.com'}`}
                    className="text-[#10243A] font-medium underline"
                  >
                    {content.contact_email || 'karansinghgmtpt@gmail.com'}
                  </a>
                  .
                </p>
              </section>
            </article>
          )}

          {section === 'cookies' && (
            <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 text-sm text-slate-700 leading-relaxed">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 text-xs text-slate-500">
                <span>GMG Transport LLC · UAE PDPL, GDPR &amp; CCPA Cookie Standards</span>
                <button
                  type="button"
                  onClick={openCookieSettings}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#10243A] text-white text-xs font-semibold hover:bg-[#193554] transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D6A83E]" />
                  <span>Manage Cookie Settings</span>
                </button>
              </div>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  1. What Are Cookies?
                </h2>
                <p>
                  Cookies are small text files placed on your computer or mobile device when you
                  visit our transportation booking platform. They help remember your dispatch
                  session, secure portal sign-ins, and improve route planning efficiency.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  2. Cookie Categories We Use
                </h2>
                <ul className="list-disc pl-5 space-y-2">
                  <li>
                    <strong>Strictly Necessary (Always Active):</strong> Essential for truck and
                    container reservations, customer/driver portal authentication, payment security,
                    and live shipment tracking.
                  </li>
                  <li>
                    <strong>Analytics (Consent Required):</strong> Helps us understand popular UAE
                    ports, industrial corridors, and page performance without selling personal data.
                  </li>
                  <li>
                    <strong>Functional (Consent Required):</strong> Remembers saved pickup/drop-off
                    warehouses, preferred English/Arabic interface language, and quotation form inputs.
                  </li>
                  <li>
                    <strong>Marketing (Consent Required):</strong> Delivers relevant freight rate
                    promotions and measures campaign effectiveness only if you opt in.
                  </li>
                </ul>
              </section>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  3. Retention &amp; Your Choices
                </h2>
                <p>
                  Your cookie preference selection is stored for <strong>12 months</strong>. You may
                  withdraw consent or update categories at any time via the{' '}
                  <button
                    type="button"
                    onClick={openCookieSettings}
                    className="font-semibold text-[#10243A] underline decoration-[#D6A83E] underline-offset-4 hover:text-[#8E6512] cursor-pointer"
                  >
                    Cookie settings
                  </button>{' '}
                  control in the website footer or by emailing{' '}
                  <a
                    href={`mailto:${content.contact_email || 'karansinghgmtpt@gmail.com'}`}
                    className="text-[#10243A] font-medium underline"
                  >
                    {content.contact_email || 'karansinghgmtpt@gmail.com'}
                  </a>
                  .
                </p>
              </section>
            </article>
          )}

          {section === 'terms' && (
            <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 text-sm text-slate-700 leading-relaxed">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 text-xs text-slate-500">
                <span>GMG Transport LLC · UAE Service Terms</span>
                <span>Last Updated: December 2026</span>
              </div>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  1. Bookings &amp; Confirmations
                </h2>
                <p>
                  All bookings are confirmed once reviewed by our UAE dispatch desk and assigned a
                  booking reference. Passengers are responsible for providing accurate pickup times,
                  locations, passenger counts, and luggage volume.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  2. Pricing, Salik &amp; Airport Parking
                </h2>
                <p>
                  Quotations clearly state whether Salik tolls, airport parking fees, waiting charges,
                  and 5% UAE VAT are included or billed transparently at cost. Overtime on hourly or
                  daily chauffeur rentals is billed according to agreed hourly rates.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  3. Passenger Safety &amp; Conduct
                </h2>
                <p>
                  All passengers must wear seatbelts in compliance with UAE traffic regulations.
                  Smoking inside fleet vehicles is strictly prohibited. GMG Transport LLC reserves
                  the right to refuse transport if passenger behavior compromises driver or vehicle
                  safety.
                </p>
              </section>
            </article>
          )}

          {section === 'cancellation' && (
            <article className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6 text-sm text-slate-700 leading-relaxed">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 text-xs text-slate-500">
                <span>GMG Transport LLC · Cancellation &amp; Rescheduling</span>
                <span>Last Updated: December 2026</span>
              </div>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  1. Standard Single-Vehicle Transfers
                </h2>
                <p>
                  Cancellations or schedule changes requested at least <strong>12 hours</strong>{' '}
                  before pickup are eligible for free rescheduling or a full refund of any advance
                  payment.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  2. Late Cancellations &amp; No-Shows
                </h2>
                <p>
                  Cancellations made less than 4 hours before pickup—or once a driver has already
                  been dispatched to the pickup location—may incur a dispatch fee up to 50%–100% of
                  the agreed trip fare.
                </p>
              </section>
              <section className="space-y-2">
                <h2 className="font-display font-bold text-lg text-[#10243A]">
                  3. Airport Grace Period
                </h2>
                <p>
                  Airport arrivals include up to <strong>60 minutes</strong> of complimentary wait
                  time after actual flight touchdown (15 minutes for hotel and city pickups).
                </p>
              </section>
            </article>
          )}

          {/* Support CTA Strip */}
          <div className="bg-[#10243A] text-white rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <FileCheck2 className="w-5 h-5 text-[#F3D48B] shrink-0 mt-0.5" />
              <div>
                <h3 className="font-display font-bold text-base">Need immediate assistance?</h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Speak directly with GMG Transport LLC dispatch in the UAE.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <a
                href={getWhatsAppUrl('Hello GMG Transport LLC, I have a question.')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#D6A83E] text-[#07111E] text-xs font-semibold hover:bg-[#e5ba54] transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
              <a
                href={`tel:${(content.contact_phone || '+971502728715').replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white/10 text-white text-xs font-semibold hover:bg-white/15 transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>Call Dispatch</span>
              </a>
              <a
                href={`mailto:${content.contact_email || 'karansinghgmtpt@gmail.com'}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white/10 text-white text-xs font-semibold hover:bg-white/15 transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
