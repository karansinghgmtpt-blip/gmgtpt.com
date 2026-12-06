import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarCheck,
  Car,
  ChevronRight,
  Compass,
  ExternalLink,
  FileCode2,
  FileText,
  Home,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';

interface SiteMapSubLink {
  label: string;
  href: string;
}

interface SiteMapLinkItem {
  label: string;
  href: string;
  description?: string;
  subLinks?: SiteMapSubLink[];
}

interface SiteMapGroup {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  items: SiteMapLinkItem[];
}

const SITE_MAP_GROUPS: SiteMapGroup[] = [
  {
    id: 'main-pages',
    title: 'MAIN PAGES',
    subtitle: 'Company overview, team, fleet & credentials',
    icon: Building2,
    items: [
      {
        label: 'Home',
        href: '/',
        description: 'GMG Transport LLC UAE overview and quick dispatch access',
      },
      {
        label: 'About Us',
        href: '/about',
        description: 'Our Story, Meet the Owner, Mission & Vision, Why Choose Us',
        subLinks: [
          { label: 'Our Story', href: '/about#our-story' },
          { label: 'Meet the Owner', href: '/about#owner' },
          { label: 'Mission & Vision', href: '/about#mission' },
          { label: 'Why Choose Us', href: '/about#why-choose-us' },
        ],
      },
      {
        label: 'Our Drivers',
        href: '/about#drivers',
        description: '12 professional, multilingual licensed drivers',
      },
      {
        label: 'Our Fleet',
        href: '/fleet',
        description: 'Executive SUVs, vans, minibuses, coaches & commercial units',
        subLinks: [{ label: 'Passenger Fleet Overview', href: '/about#fleet' }],
      },
      {
        label: 'Our Clients',
        href: '/clients',
        description: 'Leading shipping lines, freight forwarders & commercial partners in UAE',
      },
      {
        label: 'Customer Reviews',
        href: '/about#reviews',
        description: 'Verified passenger and corporate client ratings',
      },
      {
        label: 'Official Documents & Licenses',
        href: '/documents',
        description: 'DED Trade License (1090842), UAE VAT (TRN 104022334700003) & Orient COI',
        subLinks: [{ label: 'About Compliance Section', href: '/about#licenses' }],
      },
    ],
  },
  {
    id: 'services',
    title: 'SERVICES',
    subtitle: 'Passenger transfers & dedicated chauffeur hire',
    icon: Car,
    items: [
      {
        label: 'Airport Transfers',
        href: '/services',
        description: '24/7 pickups & drop-offs for DXB, AUH, SHJ & DWC',
      },
      {
        label: 'City Transfers',
        href: '/services',
        description: 'Point-to-point inter-emirate rides across all 7 Emirates',
      },
      {
        label: 'Hotel Pick-up & Drop-off',
        href: '/services',
        description: 'Punctual chauffeur arrivals at UAE hotels & resorts',
      },
      {
        label: 'Corporate / Staff Transport',
        href: '/services',
        description: 'Scheduled daily commutes & executive business travel',
      },
      {
        label: 'Tourist Transport',
        href: '/services',
        description: 'Private sightseeing & group excursions across the UAE',
      },
      {
        label: 'Event Transport',
        href: '/services',
        description: 'Coordinated fleet shuttles for conferences & VIP events',
      },
      {
        label: 'Hourly / Daily Rental with Driver',
        href: '/services',
        description: 'Flexible vehicle hire with an experienced uniformed driver',
      },
    ],
  },
  {
    id: 'booking-support',
    title: 'BOOKING & SUPPORT',
    subtitle: 'Reservations, quotes, tracking & assistance',
    icon: CalendarCheck,
    items: [
      {
        label: 'Book Your Ride',
        href: '/book',
        description: 'Schedule your pickup date, vehicle class & UAE route online',
      },
      {
        label: 'Get a Quote',
        href: '/quote',
        description: 'Fast transparent pricing for single trips or monthly plans',
      },
      {
        label: 'Track My Booking',
        href: '/track',
        description: 'Live booking reference lookup and trip status updates',
      },
      {
        label: 'Coverage & UAE Map',
        href: '/coverage',
        description: 'Service zones across Dubai, Sharjah, Abu Dhabi & Northern Emirates',
      },
      {
        label: 'FAQ',
        href: '/faq',
        description: 'Answers on bookings, drivers, airport pickups & pricing',
      },
      {
        label: 'Contact Us',
        href: '/contact',
        description: 'WhatsApp, Phone, Email, Map & UAE Office Location',
      },
      {
        label: 'Company Flyer (A4)',
        href: '/flyer',
        description: 'Printable English & Arabic company profile flyer',
      },
      {
        label: 'Brand Intro & Logo Reveal',
        href: '/logo-reveal',
        description: '5-second 16:9 animated logo reveal player and 4K video export',
      },
    ],
  },
  {
    id: 'legal',
    title: 'LEGAL',
    subtitle: 'Policies, passenger terms & website directory',
    icon: ShieldCheck,
    items: [
      {
        label: 'Privacy Policy',
        href: '/privacy-policy',
        description: 'How booking and contact details are safeguarded',
      },
      {
        label: 'Cookie Policy',
        href: '/cookie-policy',
        description: 'Essential booking cookies, analytics consent & preference controls',
      },
      {
        label: 'Terms & Conditions',
        href: '/terms',
        description: 'UAE passenger & transport booking terms and responsibilities',
      },
      {
        label: 'Cancellation Policy',
        href: '/cancellation-policy',
        description: 'Rescheduling notice periods, wait-time & refund rules',
      },
      {
        label: 'Site Map',
        href: '/sitemap',
        description: 'Complete visitor directory of all website sections',
      },
    ],
  },
];

export function SiteMapPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { content, getWhatsAppUrl } = useSite();
  const [query, setQuery] = useState('');

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith('/sitemap.xml') || href.startsWith('http')) return;
    e.preventDefault();
    onNavigate(href);
  };

  const normalizedQuery = query.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    if (!normalizedQuery) return SITE_MAP_GROUPS;
    return SITE_MAP_GROUPS.map((group) => {
      const groupMatches =
        group.title.toLowerCase().includes(normalizedQuery) ||
        group.subtitle.toLowerCase().includes(normalizedQuery);
      if (groupMatches) return group;

      const matchingItems = group.items.filter((item) => {
        const selfMatch =
          item.label.toLowerCase().includes(normalizedQuery) ||
          (item.description || '').toLowerCase().includes(normalizedQuery) ||
          item.href.toLowerCase().includes(normalizedQuery);
        const subMatch = (item.subLinks || []).some(
          (sub) =>
            sub.label.toLowerCase().includes(normalizedQuery) ||
            sub.href.toLowerCase().includes(normalizedQuery)
        );
        return selfMatch || subMatch;
      });

      return { ...group, items: matchingItems };
    }).filter((group) => group.items.length > 0);
  }, [normalizedQuery]);

  const totalMatches = useMemo(
    () => filteredGroups.reduce((acc, g) => acc + g.items.length, 0),
    [filteredGroups]
  );

  return (
    <div className="bg-[#F8FAFC] text-[#0F172A] min-h-screen">
      {/* Header & Search */}
      <section className="bg-[#07111E] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          {/* Breadcrumb */}
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-xs text-slate-400 mb-6"
          >
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className="inline-flex items-center gap-1.5 text-slate-300 hover:text-[#F3D48B] transition-colors"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Home</span>
            </a>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span className="text-[#F3D48B] font-medium" aria-current="page">
              Site Map
            </span>
          </nav>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F3D48B]">
                GMG TRANSPORT LLC · UNITED ARAB EMIRATES · EST. 2022
              </p>
              <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl tracking-tight text-white">
                Website Site Map
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
                Browse every page, transport service, fleet showcase, booking tool, and legal
                policy across GMG Transport LLC in one structured directory.
              </p>
            </div>

            {/* Search Filter Box */}
            <div className="lg:col-span-5">
              <label htmlFor="sitemap-search" className="sr-only">
                Search site map pages and services
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="sitemap-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search pages, services, FAQ, or policies..."
                  className="w-full pl-10 pr-10 py-3 rounded-lg bg-[#0F1E33] border border-white/15 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#D6A83E] focus:border-transparent transition-shadow"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-400 px-1">
                <span>
                  {normalizedQuery
                    ? `${totalMatches} matching ${totalMatches === 1 ? 'link' : 'links'} across ${filteredGroups.length} ${filteredGroups.length === 1 ? 'section' : 'sections'}`
                    : `${SITE_MAP_GROUPS.reduce((a, g) => a + g.items.length, 0)} organized links across 4 sections`}
                </span>
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#F3D48B] hover:underline"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>sitemap.xml</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main 4-Column Site Map Grid */}
      <section className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {filteredGroups.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-xl mx-auto">
              <Compass className="w-8 h-8 text-[#B68924] mx-auto mb-3" />
              <h2 className="font-display font-bold text-lg text-[#10243A]">
                No matching pages found
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                No links matched &ldquo;{query}&rdquo;. Try searching for Airport, Drivers, Fleet,
                Quote, or Privacy.
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-4 inline-flex items-center px-4 py-2 rounded-md bg-[#10243A] text-white text-xs font-semibold hover:bg-[#193554] transition-colors cursor-pointer"
              >
                Show All Links
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-start">
              {filteredGroups.map((group) => {
                const Icon = group.icon;
                return (
                  <section
                    key={group.id}
                    aria-labelledby={`group-heading-${group.id}`}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs hover:shadow-md transition-shadow"
                  >
                    <div className="bg-[#10243A] text-white px-5 py-4 border-b border-white/10">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-[#D6A83E]/15 text-[#F3D48B] shrink-0">
                          <Icon className="w-4 h-4" />
                        </span>
                        <div>
                          <h2
                            id={`group-heading-${group.id}`}
                            className="font-display font-bold text-sm tracking-wider uppercase text-white"
                          >
                            {group.title}
                          </h2>
                          <p className="text-[11px] text-slate-300 mt-0.5">{group.subtitle}</p>
                        </div>
                      </div>
                    </div>

                    <ul className="divide-y divide-slate-100 p-2">
                      {group.items.map((item) => (
                        <li key={`${group.id}-${item.label}`} className="py-1">
                          <a
                            href={item.href}
                            onClick={(e) => handleLinkClick(e, item.href)}
                            className="group block rounded-lg px-3 py-2.5 hover:bg-[#F8FAFC] transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm text-[#10243A] group-hover:text-[#B68924] transition-colors">
                                {item.label}
                              </span>
                              <ArrowRight
                                className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#B68924] group-hover:translate-x-1 transition-all shrink-0"
                                aria-hidden="true"
                              />
                            </div>
                            {item.description && (
                              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                {item.description}
                              </p>
                            )}
                          </a>

                          {item.subLinks && item.subLinks.length > 0 && (
                            <ul className="pl-5 pr-3 pb-2 space-y-1">
                              {item.subLinks.map((sub) => (
                                <li key={sub.href}>
                                  <a
                                    href={sub.href}
                                    onClick={(e) => handleLinkClick(e, sub.href)}
                                    className="group inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-[#10243A] hover:underline py-0.5 transition-colors"
                                  >
                                    <ChevronRight className="w-3 h-3 text-[#B68924] group-hover:translate-x-0.5 transition-transform" />
                                    <span>{sub.label}</span>
                                  </a>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}

          {/* XML Sitemap & Direct Dispatch Strip */}
          <div className="mt-10 bg-white border border-slate-200 rounded-xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start gap-3.5">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#10243A] text-[#F3D48B] shrink-0">
                <FileText className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base text-[#10243A]">
                  Search Engine XML Sitemap &amp; Direct Assistance
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
                  Search crawlers can index our structured XML sitemap directly at{' '}
                  <a
                    href="/sitemap.xml"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-xs text-[#10243A] underline hover:text-[#B68924]"
                  >
                    /sitemap.xml
                  </a>
                  . Need help booking a ride? Reach our UAE team on{' '}
                  <span className="font-mono text-xs text-[#10243A]">{content.contact_phone}</span>.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-slate-300 text-xs font-semibold text-[#10243A] hover:bg-slate-50 transition-colors"
              >
                <FileCode2 className="w-4 h-4 text-[#B68924]" />
                <span>Open XML Sitemap</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              </a>
              <a
                href={getWhatsAppUrl('Hello GMG Transport LLC, I need help with a booking.')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md bg-[#D6A83E] text-[#07111E] text-xs font-semibold hover:bg-[#e5ba54] transition-colors"
              >
                <span>WhatsApp Dispatch</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
