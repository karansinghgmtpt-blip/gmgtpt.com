import React, { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import {
  CLIENTS,
  CLIENT_CATEGORIES,
  CLIENT_STATS,
  CLIENT_TESTIMONIALS,
  type ClientCategory,
  type ClientPartner,
} from '../config/clients';

interface ClientsPageProps {
  onNavigate: (path: string) => void;
}

/**
 * Renders either the client's real image logo (`logoUrl`) at its exact original
 * aspect ratio, or a crisp color-accented geometric monogram emblem as fallback.
 * Both start in grayscale and reveal full color smoothly on card hover.
 */
function ClientLogoMark({
  client,
  size = 'card',
}: {
  client: ClientPartner;
  size?: 'card' | 'compact';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(client.logoUrl && !imgFailed);

  if (showImage && client.logoUrl) {
    return (
      <img
        src={client.logoUrl}
        alt={client.logoAlt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`w-auto object-contain grayscale opacity-75 transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:grayscale-0 group-hover:opacity-100 ${
          size === 'compact' ? 'max-h-8 max-w-[120px]' : 'max-h-14 max-w-[82%]'
        }`}
      />
    );
  }

  const isCompact = size === 'compact';

  return (
    <div
      className={`flex items-center transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100 ${
        isCompact ? 'gap-2.5' : 'flex-col justify-center gap-3 text-center'
      }`}
    >
      <svg
        viewBox="0 0 48 48"
        className={isCompact ? 'w-9 h-9 shrink-0' : 'w-12 h-12 shrink-0'}
        role="img"
        aria-label={client.logoAlt}
      >
        <rect
          x="1"
          y="1"
          width="46"
          height="46"
          rx="10"
          fill={client.accentColor}
        />
        <path
          d="M11 11 H26"
          stroke="#D6A83E"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <text
          x="24"
          y="30"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={client.monogram.length >= 3 ? '12.5' : '15.5'}
          fontWeight="700"
          fontFamily="Plus Jakarta Sans, sans-serif"
          letterSpacing="0.04em"
        >
          {client.monogram}
        </text>
      </svg>

      {!isCompact && (
        <span className="font-display font-bold text-sm sm:text-[15px] text-[#10243A] leading-snug px-2 line-clamp-2">
          {client.name}
        </span>
      )}
    </div>
  );
}

export function ClientsPage({ onNavigate }: ClientsPageProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeCategory, setActiveCategory] = useState<ClientCategory>('all');

  const filteredClients = useMemo(() => {
    if (activeCategory === 'all') return CLIENTS;
    return CLIENTS.filter((c) => c.category === activeCategory);
  }, [activeCategory]);

  const clientsById = useMemo(() => {
    const map = new Map<string, ClientPartner>();
    CLIENTS.forEach((c) => map.set(c.id, c));
    return map;
  }, []);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div className="bg-white text-slate-900">
      {/* 1. HERO SECTION */}
      <section className="relative bg-[#10243A] text-white overflow-hidden">
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(214,168,62,0.16),transparent_52%),linear-gradient(135deg,#07111E_0%,#10243A_64%,#0B192C_100%)]"
          aria-hidden="true"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-22">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-3xl space-y-4"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-[#F3D48B]">
              GMG Transport LLC · UAE Logistics Partnerships
            </p>
            <h1
              className="font-display font-bold leading-[1.08] tracking-tight text-white text-balance"
              style={{ fontSize: 'clamp(2.25rem, 4.2vw, 3.5rem)' }}
            >
              Our Clients
            </h1>
            <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
              Trusted long-term partnerships with freight forwarders, shipping lines, and commercial
              businesses across Jebel Ali, Dubai, and all seven UAE Emirates.
            </p>
          </motion.div>
        </div>
      </section>

      {/* 2. CLIENT LOGOS GRID (4 per row desktop, 2 per row mobile) */}
      <section className="py-16 sm:py-20 bg-[#F8FAFC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-slate-200 pb-6">
            <div className="space-y-1.5 max-w-xl">
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A] text-balance">
                Companies That Rely on Our Fleet
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Hover over any partner card to view its full-color mark. Daily 20ft, 40ft, and
                commercial dispatch contracts across the UAE.
              </p>
            </div>

            {/* Interactive filter controls */}
            <div
              role="tablist"
              aria-label="Filter clients by sector"
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70"
            >
              {CLIENT_CATEGORIES.map((cat) => {
                const isActive = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveCategory(cat.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D6A83E] ${
                      isActive
                        ? 'bg-[#10243A] text-white shadow-sm'
                        : 'text-slate-700 hover:text-[#10243A]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {filteredClients.map((client, idx) => (
              <motion.article
                key={client.id}
                layout
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{
                  duration: 0.3,
                  delay: prefersReducedMotion ? 0 : (idx % 4) * 0.04,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="group bg-white rounded-xl p-5 sm:p-7 shadow-[0_8px_28px_rgba(16,36,58,0.06)] hover:shadow-[0_14px_34px_rgba(16,36,58,0.12)] transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 flex flex-col items-center justify-between gap-4 min-h-[172px]"
              >
                <div className="flex-1 w-full flex items-center justify-center">
                  <ClientLogoMark client={client} size="card" />
                </div>

                <p className="text-[11px] sm:text-xs text-slate-500 text-center leading-snug pt-3 border-t border-slate-100 w-full">
                  {client.sector}
                </p>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* 3. STATS STRIP */}
      <section aria-label="Partnership highlights" className="bg-white border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:divide-x md:divide-slate-200">
            {CLIENT_STATS.map((stat, idx) => (
              <motion.div
                key={stat.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.3,
                  delay: prefersReducedMotion ? 0 : idx * 0.06,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className={idx > 0 ? 'md:pl-10 space-y-1' : 'space-y-1'}
              >
                <p className="font-display font-bold text-3xl sm:text-4xl text-[#10243A] tabular-nums tracking-tight">
                  {stat.value}
                </p>
                <p className="text-sm font-semibold text-[#B68924]">{stat.label}</p>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{stat.detail}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. TESTIMONIALS */}
      <section className="py-16 sm:py-20 bg-[#F2F5F8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl space-y-1.5">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A] text-balance">
              What Our Partners Say
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Feedback from dispatch and supply-chain teams coordinating daily freight across UAE
              ports and industrial hubs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {CLIENT_TESTIMONIALS.map((item, idx) => {
              const partner = clientsById.get(item.companyId);
              return (
                <motion.figure
                  key={item.id}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{
                    duration: 0.32,
                    delay: prefersReducedMotion ? 0 : idx * 0.06,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="group bg-white rounded-xl p-6 sm:p-7 shadow-[0_8px_28px_rgba(16,36,58,0.06)] flex flex-col justify-between gap-6"
                >
                  <blockquote className="space-y-3">
                    <span
                      aria-hidden="true"
                      className="block font-display text-4xl leading-none text-[#D6A83E] select-none"
                    >
                      &ldquo;
                    </span>
                    <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed">
                      {item.quote}
                    </p>
                  </blockquote>

                  <figcaption className="flex items-center gap-3 pt-4 border-t border-slate-100">
                    {partner && <ClientLogoMark client={partner} size="compact" />}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#10243A] truncate">
                        {item.authorName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {item.role}
                        {partner ? ` · ${partner.name}` : ''}
                      </p>
                    </div>
                  </figcaption>
                </motion.figure>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. CALL TO ACTION BANNER */}
      <section className="py-16 sm:py-20 bg-[#10243A] text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-2.5 max-w-2xl">
            <h2 className="font-display font-bold text-2xl sm:text-3xl lg:text-4xl text-white text-balance">
              Ready to partner with a dependable UAE fleet?
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Schedule recurring 20ft and 40ft container haulage from Jebel Ali or dedicated
              cross-Emirate trucks tailored to your dispatch volume.
            </p>
          </div>

          <a
            href="/contact"
            onClick={(e) => handleLinkClick(e, '/contact')}
            className="min-h-[48px] inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#D6A83E] hover:bg-[#e5ba54] text-[#07111E] text-sm font-bold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white"
          >
            <span>Become Our Client</span>
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </section>
    </div>
  );
}
