import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, MapPin, MessageCircle, ShieldCheck, Truck } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { SafeImage } from '../components/SafeImage';
import { TrackMyBooking } from '../components/TrackMyBooking';

function AnimatedCounter({ target, suffix = '' }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    let frame = 0;
    const totalFrames = 28;
    const timer = setInterval(() => {
      frame += 1;
      const progress = Math.min(1, frame / totalFrames);
      setVal(Math.round(target * progress));
      if (frame >= totalFrames) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer);
  }, [target]);

  return (
    <span className="tabular-nums">
      {val}
      {suffix}
    </span>
  );
}

const HOME_SERVICES = [
  {
    num: '01',
    title: '40ft & 20ft Container Transportation',
    desc: 'Dedicated skeletal and flatbed container haulage from port terminals to warehouses and industrial zones across the UAE.',
    span: 'md:col-span-2',
    image: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
  },
  {
    num: '02',
    title: 'Port-to-Warehouse Haulage',
    desc: 'Coordinated pickup from Jebel Ali Port, Port Rashid, Khalifa Port (KIZAD), and Fujairah to inland storage facilities.',
    span: 'md:col-span-1',
    image: '/src/assets/images/hero_dubai_container_truck_1795545269245.jpg',
  },
  {
    num: '03',
    title: 'Empty Container Shifting',
    desc: 'Rapid empty container repositioning between yards, depots, and shipping line terminals with disciplined turnaround.',
    span: 'md:col-span-1',
    image: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
  },
  {
    num: '04',
    title: 'Flatbed & Industrial Material Transport',
    desc: 'Heavy-duty flatbed trailers configured for steel coils, construction equipment, palletized commercial cargo, and industrial loads.',
    span: 'md:col-span-2',
    image: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg',
  },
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

export function HomePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { fleet, content, getWhatsAppUrl } = useSite();
  const availableCount = fleet.filter((u) => u.status === 'Available').length;
  const totalFleetCount = fleet.length || 9;

  return (
    <div>
      {/* Hero Section */}
      <section className="relative bg-[#10243A] text-white overflow-hidden">
        <div className="absolute inset-0">
          <SafeImage
            src="/src/assets/images/hero_dubai_container_truck_1795545269245.jpg"
            alt="GMG TRANSPORT LLC container truck operating near Jebel Ali Port in Dubai"
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#10243A]/95 via-[#10243A]/80 to-[#10243A]/40" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
          <div className="max-w-2xl space-y-6">
            <p className="text-xs font-medium tracking-wider uppercase text-[#D6A83E]">
              Established 2022 · United Arab Emirates · Container & Freight Logistics
            </p>
            <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[56px] leading-[1.08] tracking-tight text-balance">
              {content.hero_headline}
            </h1>
            <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl">
              {content.hero_subtitle} Operating {totalFleetCount} container trucks across Dubai,
              Jebel Ali, Abu Dhabi, KIZAD, Sharjah, and all Emirates, subject to dispatch
              availability.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('/book')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#D6A83E] text-[#10243A] font-semibold text-sm rounded-md hover:bg-[#e3b74d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Book a Truck
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/quote')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 text-white border border-white/25 font-semibold text-sm rounded-md hover:bg-white/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Request a Quote
              </button>
              <a
                href={getWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 bg-emerald-700/90 text-white font-semibold text-sm rounded-md hover:bg-emerald-600 transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp Dispatch
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Verified Company Statistics Bar */}
      <section className="bg-[#F2F5F8] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <div className="font-display font-bold text-3xl text-[#10243A]">
                <AnimatedCounter target={totalFleetCount} />
              </div>
              <p className="text-xs font-medium text-slate-600 mt-1">
                Container Trucks in Active UAE Fleet ({availableCount} currently available)
              </p>
            </div>
            <div>
              <div className="font-display font-bold text-3xl text-[#10243A] tabular-nums">
                2022
              </div>
              <p className="text-xs font-medium text-slate-600 mt-1">
                Year Established in United Arab Emirates
              </p>
            </div>
            <div>
              <div className="font-display font-bold text-3xl text-[#10243A]">
                <AnimatedCounter target={7} />
              </div>
              <p className="text-xs font-medium text-slate-600 mt-1">
                Emirates Covered · Jebel Ali, KIZAD & Mussafah
              </p>
            </div>
            <div>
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

      {/* Public Track My Booking Band */}
      <section className="py-12 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <TrackMyBooking onNavigate={onNavigate} />
        </div>
      </section>

      {/* Company Introduction */}
      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#D6A83E]">
                {content.secondary_tagline}
              </p>
              <h2 className="font-display font-bold text-3xl sm:text-4xl text-[#10243A] tracking-tight text-balance">
                Disciplined Container & Commercial Freight Operations Across the UAE
              </h2>
              <p className="text-slate-600 leading-relaxed">{content.about_intro}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-4 border border-slate-200 rounded-lg">
                  <p className="text-sm font-semibold text-[#10243A]">Port & Terminal Expertise</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Scheduled pickups and gate coordination at Jebel Ali, Khalifa Port (KIZAD), and
                    Fujairah.
                  </p>
                </div>
                <div className="p-4 border border-slate-200 rounded-lg">
                  <p className="text-sm font-semibold text-[#10243A]">Direct Dispatch Control</p>
                  <p className="text-xs text-slate-600 mt-1">
                    Booking requests reviewed by live dispatchers with milestone updates through
                    proof of delivery.
                  </p>
                </div>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/about')}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#10243A] hover:text-[#D6A83E] transition-colors cursor-pointer"
                >
                  Learn more about GMG TRANSPORT LLC
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[320px] rounded-lg overflow-hidden border border-slate-200">
                <SafeImage
                  src="/src/assets/images/about_warehouse_logistics_1795545270625.jpg"
                  alt="UAE distribution hub with container trucks docked at warehouse loading bays"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Services Overview Bento Grid */}
      <section className="py-16 lg:py-20 bg-[#F2F5F8] border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#10243A]/70">
                Core Capabilities
              </p>
              <h2 className="font-display font-bold text-3xl text-[#10243A] mt-1 tracking-tight">
                Container, Flatbed & Commercial Cargo Solutions
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/services')}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#10243A] hover:text-[#D6A83E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              View all 8 services
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {HOME_SERVICES.map((svc) => (
              <div
                key={svc.num}
                className={`${svc.span} bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col`}
              >
                <div className="h-52 overflow-hidden">
                  <SafeImage
                    src={svc.image}
                    alt={svc.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-mono font-medium text-slate-500">
                      {svc.num}. UAE Freight Service
                    </p>
                    <h3 className="font-display font-bold text-xl text-[#10243A] mt-1">
                      {svc.title}
                    </h3>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">{svc.desc}</p>
                  </div>
                  <div className="pt-5">
                    <button
                      type="button"
                      onClick={() => onNavigate('/quote')}
                      className="text-xs font-semibold text-[#10243A] hover:text-[#D6A83E] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      Request Quotation
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why Choose GMG Transport? */}
      <section className="py-16 lg:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display font-bold text-3xl text-[#10243A] tracking-tight">
              Why Businesses Choose GMG TRANSPORT LLC
            </h2>
            <p className="text-slate-600 mt-2">
              Structured dispatch accountability from port gate release to final warehouse
              offloading.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 border-t border-slate-200 pt-8">
            <div className="space-y-2.5">
              <Truck className="w-5 h-5 text-[#D6A83E]" />
              <h3 className="font-display font-semibold text-lg text-[#10243A]">
                9 Container Trucks
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Dedicated prime movers, 20ft/40ft skeletal chassis, and flatbed trailers maintained
                for daily commercial dispatch.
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
      </section>

      {/* UAE Coverage & Client Testimonials / Commitments */}
      <section className="py-16 lg:py-20 bg-[#10243A] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#D6A83E]">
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
                    <span>{loc}</span>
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
                  onClick={() => onNavigate('/coverage')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#D6A83E] text-[#10243A] font-semibold text-xs rounded-md hover:bg-[#e3b74d] transition-colors cursor-pointer"
                >
                  Explore UAE Coverage Map
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-4">
              <p className="text-xs font-semibold tracking-wider uppercase text-[#D6A83E]">
                Client Feedback & Service Standards
              </p>
              <div className="bg-white/5 border border-white/10 rounded-lg p-6 space-y-3">
                <p className="text-sm text-slate-200 leading-relaxed">
                  "Consistent Jebel Ali port clearance coordination and punctual offloading at our
                  Al Quoz distribution facility. Having booking references and delivery proof in one
                  portal simplified our import workflow."
                </p>
                <p className="text-xs text-slate-400">
                  Import & Distribution Operations · Dubai Free Zone Trading Partner
                </p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-lg p-6 space-y-3">
                <p className="text-sm text-slate-200 leading-relaxed">
                  "Reliable flatbed and 40ft container runs between Mussafah and Dubai Industrial
                  City with clear rate quotations and responsive dispatch communication."
                </p>
                <p className="text-xs text-slate-400">
                  Industrial Supply Logistics · Abu Dhabi & Dubai Corridor Client
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Conversion / Contact Band */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-[#F2F5F8] border border-slate-200 rounded-lg p-8 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-xl space-y-2">
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                Ready to Schedule a Container or Flatbed Movement?
              </h2>
              <p className="text-sm text-slate-600">
                Submit a truck booking request with your route and container details, or request a
                custom UAE transportation quotation.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('/book')}
                className="px-5 py-3 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] transition-colors whitespace-nowrap cursor-pointer"
              >
                Book a Truck
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/contact')}
                className="px-5 py-3 bg-white border border-slate-300 text-[#10243A] text-sm font-semibold rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                Contact Dispatch
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
