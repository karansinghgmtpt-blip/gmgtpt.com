import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { CLIENT_STATS, CLIENTS, type ClientPartner } from '../config/clients';

interface ClientsPageProps {
  onNavigate: (path: string) => void;
}

function ClientLogoMark({
  client,
  index,
}: {
  client: ClientPartner;
  index: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(client.logoUrl && !imgFailed);

  // Alternate subtle geometric navy / warm gold accents cleanly across cards
  const useDarkEmblem = index % 2 === 0;

  if (showImage && client.logoUrl) {
    return (
      <div className="h-24 w-full flex items-center justify-center px-4">
        <img
          src={client.logoUrl}
          alt={client.logoAlt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="max-h-14 max-w-[180px] object-contain"
        />
      </div>
    );
  }

  return (
    <div className="h-24 w-full flex items-center gap-3.5 px-5">
      <svg
        viewBox="0 0 48 48"
        className="w-11 h-11 shrink-0"
        role="img"
        aria-label={client.logoAlt}
      >
        <rect
          x="1"
          y="1"
          width="46"
          height="46"
          rx="10"
          fill={useDarkEmblem ? '#10243A' : '#F2F5F8'}
          stroke={useDarkEmblem ? '#10243A' : '#CBD5E1'}
          strokeWidth="1.5"
        />
        <path
          d="M8 10 H24"
          stroke="#D6A83E"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <text
          x="24"
          y="29"
          textAnchor="middle"
          fill={useDarkEmblem ? '#F3D48B' : '#10243A'}
          fontSize={client.monogram.length >= 3 ? '12.5' : '15'}
          fontWeight="700"
          fontFamily="Plus Jakarta Sans, sans-serif"
          letterSpacing="0.04em"
        >
          {client.monogram}
        </text>
      </svg>

      <div className="min-w-0">
        <p className="font-display font-bold text-sm text-[#10243A] leading-tight line-clamp-2">
          {client.name}
        </p>
      </div>
    </div>
  );
}

export function ClientsPage({ onNavigate }: ClientsPageProps) {
  const prefersReducedMotion = useReducedMotion();

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="bg-white text-slate-900">
      {/* 1. HERO SECTION */}
      <section className="relative bg-[#07111E] text-white overflow-hidden border-b border-slate-800">
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(214,168,62,0.14),transparent_52%),linear-gradient(135deg,#07111E_0%,#10243A_62%,#0B192C_100%)]"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="max-w-3xl space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F3D48B]">
              GMG Transport LLC · Client Partnerships
            </p>
            <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-[50px] leading-[1.1] tracking-tight text-white text-balance">
              Trusted by Leading Logistics &amp; Shipping Companies
            </h1>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
              We build long-term logistics partnerships founded on schedule reliability, disciplined
              Jebel Ali port turnarounds, and responsive UAE dispatch service excellence.
            </p>
            <div className="pt-2">
              <a
                href="/contact"
                onClick={(e) => handleLinkClick(e, '/contact')}
                className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#D6A83E] hover:bg-[#e5ba54] text-[#07111E] text-sm font-bold transition-colors whitespace-nowrap"
              >
                <span>Work With Our Dispatch Team</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 2. STATS STRIP */}
      <section aria-label="Partnership highlights" className="bg-[#F2F5F8] border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8 md:divide-x md:divide-slate-300">
            {CLIENT_STATS.map((stat, idx) => (
              <div key={stat.id} className={idx > 0 ? 'md:pl-8' : ''}>
                <p className="font-display font-bold text-xl sm:text-2xl text-[#10243A] tabular-nums">
                  {stat.value}
                </p>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. CLIENTS GRID (4 desktop / 2 tablet / 1 mobile) */}
      <section className="py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
            <div className="space-y-1.5 max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
                Our Clients
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A] text-balance">
                Companies We Serve Across the UAE
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-600">
              Supporting daily 20ft &amp; 40ft container and commercial fleet operations.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {CLIENTS.map((client, idx) => (
              <motion.article
                key={client.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{
                  duration: 0.35,
                  delay: prefersReducedMotion ? 0 : (idx % 4) * 0.05,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="group rounded-xl border border-slate-200 bg-white overflow-hidden transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(16,36,58,0.08)] hover:border-[#D6A83E]/70 flex flex-col justify-between"
              >
                <div className="bg-[#F8FAFC] border-b border-slate-200">
                  <ClientLogoMark client={client} index={idx} />
                </div>

                <div className="px-5 py-4 space-y-1">
                  <h3 className="font-display font-bold text-base text-[#10243A] leading-snug">
                    {client.name}
                  </h3>
                  <p className="text-xs text-slate-500">{client.sector}</p>
                </div>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* 4. CALL-TO-ACTION SECTION */}
      <section className="py-14 sm:py-16 bg-[#10243A] text-white border-t border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F3D48B]">
              Dedicated Fleet &amp; Container Contracts
            </p>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-white text-balance">
              Want to work with us? Get in touch
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Partner with GMG Transport LLC for reliable 20ft and 40ft container haulage from Jebel
              Ali, scheduled warehouse deliveries, and responsive account coordination.
            </p>
          </div>

          <a
            href="/contact"
            onClick={(e) => handleLinkClick(e, '/contact')}
            className="min-h-[44px] inline-flex items-center gap-2 px-6 py-3 rounded-md bg-[#D6A83E] hover:bg-[#e5ba54] text-[#07111E] text-sm font-bold transition-colors whitespace-nowrap shrink-0"
          >
            <span>Get in Touch</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>
    </div>
  );
}
