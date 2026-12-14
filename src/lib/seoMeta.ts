export const SITE_NAME = 'GMG TRANSPORT LLC';
export const DEFAULT_PUBLIC_ORIGIN =
  'https://ais-pre-tsnnx7pdycb7dqnucpipbp-440085888753.europe-west2.run.app';

export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const OG_IMAGE_MIME = 'image/jpeg';

export interface RouteSeoEntry {
  path: string;
  title: string;
  description: string;
  imageFile: string;
  imageAlt: string;
  robots?: string;
}

export interface ResolvedSeoMeta {
  path: string;
  siteName: string;
  title: string;
  description: string;
  url: string;
  canonicalUrl: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  imageType: string;
  imageAlt: string;
  ogType: 'website';
  twitterCard: 'summary_large_image';
  robots: string;
  isPublicPage: boolean;
}

export const DEFAULT_HOME_SEO: RouteSeoEntry = {
  path: '/',
  title: 'GMG TRANSPORT LLC – UAE Container & Freight Logistics',
  description:
    'Reliable 20ft & 40ft container transportation, port-to-warehouse haulage, and flatbed logistics across Dubai, Jebel Ali, Abu Dhabi, and all Emirates.',
  imageFile: 'og-home.jpg',
  imageAlt: 'GMG Transport LLC 20ft and 40ft container trucks operating in Dubai and Jebel Ali Port',
  robots: 'index, follow',
};

export const ROUTE_SEO_MAP: Record<string, RouteSeoEntry> = {
  '/': DEFAULT_HOME_SEO,
  '/about': {
    path: '/about',
    title: 'About Us | GMG Transport LLC',
    description:
      'Established in 2022, GMG Transport LLC delivers safe, licensed passenger transport in the UAE with 12 professional drivers and a modern fleet.',
    imageFile: 'og-about.jpg',
    imageAlt:
      'GMG Transport LLC executive passenger transport fleet and professional drivers in the UAE',
    robots: 'index, follow',
  },
  '/services': {
    path: '/services',
    title: 'Container Transport UAE & Oman Port Drop-Off | 20ft & 40ft | GMG Transport LLC',
    description:
      'Dubai-based container transport operating 10 trucks and 15 trailers across all 7 UAE Emirates, plus cross-border Oman port-yard container drop-offs.',
    imageFile: 'og-services.jpg',
    imageAlt:
      'GMG Transport LLC 20ft and 40ft container trucking across the UAE and Oman port-yard drop-offs',
    robots: 'index, follow',
  },
  '/fleet': {
    path: '/fleet',
    title: '10 Trucks & 15 Trailers | 20ft & 40ft Container Fleet | GMG Transport LLC',
    description:
      'Dubai-based fleet of 10 prime mover trucks and 15 container trailers (20ft & 40ft) serving all 7 UAE Emirates and Oman port-yard drop-offs.',
    imageFile: 'og-fleet.jpg',
    imageAlt:
      'GMG Transport LLC fleet of 10 trucks and 15 trailers in Dubai, UAE',
    robots: 'index, follow',
  },
  '/clients': {
    path: '/clients',
    title: 'Our Clients | GMG Transport LLC',
    description:
      'Trusted by leading logistics companies, shipping lines, and freight forwarders across Jebel Ali, Dubai, and all seven UAE Emirates.',
    imageFile: 'og-about.jpg',
    imageAlt: 'Leading UAE logistics, shipping, and corporate clients served by GMG Transport LLC',
    robots: 'index, follow',
  },
  '/coverage': {
    path: '/coverage',
    title: 'UAE Container Trucking & Oman Port-Yard Drop-Off | GMG Transport LLC',
    description:
      '20ft and 40ft container trucking across all 7 UAE Emirates, plus cross-border container grounding (port-yard drop-off only) at Muscat, Salalah, Sohar & Duqm ports.',
    imageFile: 'og-coverage.jpg',
    imageAlt:
      'GMG Transport LLC 20ft and 40ft container trucking routes across UAE Emirates and Oman ports',
    robots: 'index, follow',
  },
  '/book': {
    path: '/book',
    title: 'Book a Container Truck Online UAE | GMG Transport LLC',
    description:
      'Schedule a 20ft or 40ft container truck or flatbed trailer online with instant dispatch reference, Jebel Ali port gate coordination, and live tracking.',
    imageFile: 'og-fleet.jpg',
    imageAlt:
      'Online container truck booking and dispatch scheduling with GMG Transport LLC',
    robots: 'index, follow',
  },
  '/quote': {
    path: '/quote',
    title: 'Request a Freight & Container Haulage Quote | GMG Transport LLC',
    description:
      'Get fast, transparent pricing for 20ft/40ft container transport, port-to-warehouse trips, flatbed cargo, and monthly fleet contracts anywhere in the UAE.',
    imageFile: 'og-services.jpg',
    imageAlt:
      'Request a container haulage and commercial cargo quotation from GMG Transport LLC',
    robots: 'index, follow',
  },
  '/track': {
    path: '/track',
    title: 'Track Container Booking & Live Trip Status | GMG Transport LLC',
    description:
      'Check real-time dispatch milestones, driver assignment, container gate-out progress, and proof of delivery using your GMG booking reference.',
    imageFile: 'og-coverage.jpg',
    imageAlt:
      'Live UAE container shipment and trip status tracking with GMG Transport LLC',
    robots: 'index, follow',
  },
  '/contact': {
    path: '/contact',
    title: 'Contact GMG Transport LLC | Dubai Dispatch & Operations Desk',
    description:
      'Reach GMG Transport LLC in Dubai for urgent container haulage, port clearance coordination, flatbed bookings, and corporate logistics partnerships across the UAE.',
    imageFile: 'og-contact.jpg',
    imageAlt:
      'Contact GMG Transport LLC 24/7 dispatch and warehouse delivery desk in Dubai',
    robots: 'index, follow',
  },
  '/flyer': {
    path: '/flyer',
    title: 'Company Flyer (A4) | GMG Transport LLC',
    description:
      'Bilingual English & Arabic A4 company profile flyer for GMG Transport LLC passenger, freight, customs clearance, and fleet services in Sharjah & UAE.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC official bilingual A4 flyer',
    robots: 'index, follow',
  },
  '/documents': {
    path: '/documents',
    title: 'Official Trade License, VAT & Haulier COI | GMG Transport LLC',
    description:
      'View and download GMG Transport LLC Dubai DED Trade License (1090842), UAE FTA VAT Registration Certificate (TRN 104022334700003), and Haulier Liability COI (P/01/2037/2026/140).',
    imageFile: 'og-about.jpg',
    imageAlt: 'GMG Transport LLC official UAE compliance documents, Trade License, VAT and Insurance',
    robots: 'index, follow',
  },
  '/sitemap': {
    path: '/sitemap',
    title: 'Site Map | GMG Transport LLC',
    description:
      'Complete HTML site map for GMG Transport LLC covering passenger transport services, fleet, drivers, booking, support, FAQ, and UAE legal policies.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC HTML Site Map and website directory',
    robots: 'index, follow',
  },
  '/faq': {
    path: '/faq',
    title: 'Frequently Asked Questions | GMG Transport LLC',
    description:
      'Answers to common questions about UAE airport transfers, city & corporate rides, container haulage, pricing, and cancellations at GMG Transport LLC.',
    imageFile: 'og-services.jpg',
    imageAlt: 'GMG Transport LLC UAE Transport FAQ',
    robots: 'index, follow',
  },
  '/privacy-policy': {
    path: '/privacy-policy',
    title: 'Privacy Policy | GMG Transport LLC',
    description:
      'Read how GMG Transport LLC collects, uses, and protects booking, passenger, and contact information in the United Arab Emirates.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Privacy Policy',
    robots: 'index, follow',
  },
  '/cookie-policy': {
    path: '/cookie-policy',
    title: 'Cookie Policy | GMG Transport LLC',
    description:
      'Learn how GMG Transport LLC uses essential and optional cookies for container truck bookings, portal security, and analytics under UAE PDPL and GDPR.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Cookie Policy',
    robots: 'index, follow',
  },
  '/terms': {
    path: '/terms',
    title: 'Terms & Conditions | GMG Transport LLC',
    description:
      'Review booking terms, passenger and transport guidelines, pricing, and UAE service conditions for GMG Transport LLC.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Terms and Conditions',
    robots: 'index, follow',
  },
  '/cancellation-policy': {
    path: '/cancellation-policy',
    title: 'Cancellation Policy | GMG Transport LLC',
    description:
      'Clear cancellation windows, rescheduling terms, and refund guidelines for GMG Transport LLC bookings in the UAE.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Cancellation Policy',
    robots: 'index, follow',
  },
  '/gmail': {
    path: '/gmail',
    title: 'Dispatch Gmail Workspace | GMG Transport LLC',
    description:
      'Connect Gmail to read customer quote enquiries, manage labels and drafts, and send container dispatch updates.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Dispatch Gmail Workspace',
    robots: 'noindex, nofollow',
  },
  '/forms': {
    path: '/forms',
    title: 'Dispatch Forms & Survey Hub | GMG Transport LLC',
    description:
      'Build 20ft and 40ft container intake Google Forms, view live responses, and persist pinned dispatch forms in Cloud Firestore.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Google Forms & Firestore Workspace',
    robots: 'noindex, nofollow',
  },
  '/docs': {
    path: '/docs',
    title: 'Operations SOPs & Rate Proposals (Google Docs) | GMG Transport LLC',
    description:
      'Draft 20ft and 40ft container rate proposals, manage UAE-Oman customs SOPs, and sync pinned Google Docs in Cloud Firestore.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Google Docs & Firestore Workspace',
    robots: 'noindex, nofollow',
  },
  '/login': {
    path: '/login',
    title: 'Portal Sign In | GMG Transport LLC',
    description:
      'Access the GMG Transport LLC customer, driver, or operations dispatch portal in the UAE.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC UAE Logistics Portal Sign In',
    robots: 'noindex, nofollow',
  },
  '/customer/login': {
    path: '/customer/login',
    title: 'Customer Portal Sign In | GMG Transport LLC',
    description:
      'Sign in to manage your container bookings, invoices, quotations, and shipment tracking with GMG Transport LLC.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Customer Portal Sign In',
    robots: 'noindex, nofollow',
  },
  '/customer/signup': {
    path: '/customer/signup',
    title: 'Create Customer Account | GMG Transport LLC',
    description:
      'Register a commercial shipper account with GMG Transport LLC for faster UAE container truck bookings and billing.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Customer Account Registration',
    robots: 'noindex, nofollow',
  },
  '/driver/login': {
    path: '/driver/login',
    title: 'Driver Dispatch Portal Sign In | GMG Transport LLC',
    description:
      'Sign in to the GMG Transport LLC UAE driver dispatch console for assigned trips and proof of delivery uploads.',
    imageFile: 'og-fleet.jpg',
    imageAlt: 'GMG Transport LLC Driver Dispatch Portal',
    robots: 'noindex, nofollow',
  },
  '/driver/signup': {
    path: '/driver/signup',
    title: 'Driver Fleet Application | GMG Transport LLC',
    description:
      'Apply to join GMG Transport LLC’s UAE container haulage driver fleet.',
    imageFile: 'og-fleet.jpg',
    imageAlt: 'GMG Transport LLC Driver Application',
    robots: 'noindex, nofollow',
  },
  '/admin/login': {
    path: '/admin/login',
    title: 'Operations Admin Portal | GMG Transport LLC',
    description: 'Authorized GMG Transport LLC fleet dispatch and operations login.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Operations Admin Portal',
    robots: 'noindex, nofollow',
  },
  '/reset-password': {
    path: '/reset-password',
    title: 'Reset Portal Password | GMG Transport LLC',
    description: 'Reset your GMG Transport LLC portal account password securely.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Account Password Reset',
    robots: 'noindex, nofollow',
  },
  '/customer/dashboard': {
    path: '/customer/dashboard',
    title: 'Customer Dashboard | GMG Transport LLC',
    description: 'Manage your GMG Transport LLC container bookings, trips, and invoices.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Customer Dashboard',
    robots: 'noindex, nofollow',
  },
  '/dashboard': {
    path: '/dashboard',
    title: 'Customer Dashboard | GMG Transport LLC',
    description: 'Manage your GMG Transport LLC container bookings, trips, and invoices.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Customer Dashboard',
    robots: 'noindex, nofollow',
  },
  '/driver/dashboard': {
    path: '/driver/dashboard',
    title: 'Driver Console | GMG Transport LLC',
    description: 'GMG Transport LLC assigned container trips and POD console.',
    imageFile: 'og-fleet.jpg',
    imageAlt: 'GMG Transport LLC Driver Console',
    robots: 'noindex, nofollow',
  },
  '/driver': {
    path: '/driver',
    title: 'Driver Console | GMG Transport LLC',
    description: 'GMG Transport LLC assigned container trips and POD console.',
    imageFile: 'og-fleet.jpg',
    imageAlt: 'GMG Transport LLC Driver Console',
    robots: 'noindex, nofollow',
  },
  '/admin/dashboard': {
    path: '/admin/dashboard',
    title: 'Dispatch Control Center | GMG Transport LLC',
    description: 'GMG Transport LLC operations dispatch and fleet control console.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Dispatch Control Center',
    robots: 'noindex, nofollow',
  },
  '/admin': {
    path: '/admin',
    title: 'Dispatch Control Center | GMG Transport LLC',
    description: 'GMG Transport LLC operations dispatch and fleet control console.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Dispatch Control Center',
    robots: 'noindex, nofollow',
  },
  '/otp-demo': {
    path: '/otp-demo',
    title: 'Email OTP Verification | GMG Transport LLC',
    description: 'Interactive frosted-glass email OTP verification flow.',
    imageFile: 'og-home.jpg',
    imageAlt: 'GMG Transport LLC Email OTP Verification',
    robots: 'noindex, nofollow',
  },
};

export function normalizeSeoPath(rawPath: string): string {
  const pathOnly = (rawPath || '/').split('?')[0].split('#')[0].trim();
  if (!pathOnly || pathOnly === '/') return '/';
  const clean = pathOnly.replace(/\/+$/, '');
  return clean.startsWith('/') ? clean : `/${clean}`;
}

export function normalizeBaseUrl(rawBaseUrl?: string): string {
  const candidate = (rawBaseUrl || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(candidate)) {
    return candidate;
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

export function resolveSeoForPath(rawPath: string, baseUrl?: string): ResolvedSeoMeta {
  const normalizedPath = normalizeSeoPath(rawPath);
  const entry = ROUTE_SEO_MAP[normalizedPath] || DEFAULT_HOME_SEO;
  const origin = normalizeBaseUrl(baseUrl);
  const canonicalPath = ROUTE_SEO_MAP[normalizedPath] ? normalizedPath : '/';
  const url = canonicalPath === '/' ? `${origin}/` : `${origin}${canonicalPath}`;
  const imageUrl = `${origin}/assets/og/${entry.imageFile}`;
  const robots = entry.robots || 'index, follow';

  return {
    path: canonicalPath,
    siteName: SITE_NAME,
    title: entry.title,
    description: entry.description,
    url,
    canonicalUrl: url,
    imageUrl,
    imageWidth: OG_IMAGE_WIDTH,
    imageHeight: OG_IMAGE_HEIGHT,
    imageType: OG_IMAGE_MIME,
    imageAlt: entry.imageAlt,
    ogType: 'website',
    twitterCard: 'summary_large_image',
    robots,
    isPublicPage: !robots.includes('noindex'),
  };
}

export function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function renderSeoMetaBlock(meta: ResolvedSeoMeta): string {
  const title = escapeHtmlAttr(meta.title);
  const description = escapeHtmlAttr(meta.description);
  const siteName = escapeHtmlAttr(meta.siteName);
  const url = escapeHtmlAttr(meta.url);
  const canonical = escapeHtmlAttr(meta.canonicalUrl);
  const image = escapeHtmlAttr(meta.imageUrl);
  const imageAlt = escapeHtmlAttr(meta.imageAlt);
  const robots = escapeHtmlAttr(meta.robots);

  return [
    `<title>${title}</title>`,
    `    <meta name="description" content="${description}" />`,
    `    <meta name="robots" content="${robots}" />`,
    `    <link rel="canonical" href="${canonical}" />`,
    `    <!-- Open Graph / WhatsApp / Facebook / LinkedIn -->`,
    `    <meta property="og:site_name" content="${siteName}" />`,
    `    <meta property="og:type" content="${meta.ogType}" />`,
    `    <meta property="og:locale" content="en_AE" />`,
    `    <meta property="og:title" content="${title}" />`,
    `    <meta property="og:description" content="${description}" />`,
    `    <meta property="og:url" content="${url}" />`,
    `    <meta property="og:image" content="${image}" />`,
    ...(meta.imageUrl.startsWith('https://')
      ? [`    <meta property="og:image:secure_url" content="${image}" />`]
      : []),
    `    <meta property="og:image:type" content="${meta.imageType}" />`,
    `    <meta property="og:image:width" content="${meta.imageWidth}" />`,
    `    <meta property="og:image:height" content="${meta.imageHeight}" />`,
    `    <meta property="og:image:alt" content="${imageAlt}" />`,
    `    <!-- Twitter Card -->`,
    `    <meta name="twitter:card" content="${meta.twitterCard}" />`,
    `    <meta name="twitter:title" content="${title}" />`,
    `    <meta name="twitter:description" content="${description}" />`,
    `    <meta name="twitter:image" content="${image}" />`,
    `    <meta name="twitter:image:alt" content="${imageAlt}" />`,
    ...(meta.path === '/about'
      ? [
          `    <script type="application/ld+json">${JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'LocalBusiness',
            name: 'GMG TRANSPORT LLC',
            slogan: 'Moving You Safely, Every Time.',
            foundingDate: '2022',
            url,
            telephone: '+971502728715',
            email: 'karansinghgmtpt@gmail.com',
            description: meta.description,
            address: {
              '@type': 'PostalAddress',
              streetAddress: 'Sharjah Industrial Area 12',
              addressLocality: 'Sharjah',
              addressCountry: 'AE',
            },
            areaServed: [
              'Dubai',
              'Sharjah',
              'Abu Dhabi',
              'Ajman',
              'Umm Al Quwain',
              'Ras Al Khaimah',
              'Fujairah',
            ].map((place) => ({ '@type': 'Place', name: place })),
          })}</script>`,
        ]
      : []),
    ...(meta.path === '/coverage'
      ? [
          `    <script type="application/ld+json">${JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'LocalBusiness',
            name: 'GMG TRANSPORT LLC',
            url,
            description: meta.description,
            serviceType: '20ft and 40ft Container Trucking',
            areaServed: [
              'Dubai',
              'Abu Dhabi',
              'Sharjah',
              'Ajman',
              'Umm Al Quwain',
              'Ras Al Khaimah',
              'Fujairah',
              'Oman',
              'Jebel Ali Port',
              'Khalifa Port',
              'Khalid Port',
              'Sohar Port',
              'Muscat',
              'Duqm Port',
              'Salalah Port',
            ].map((place) => ({ '@type': 'Place', name: place })),
          })}</script>`,
        ]
      : []),
    ...(meta.path === '/fleet'
      ? [
          `    <script type="application/ld+json">${JSON.stringify([
            {
              '@context': 'https://schema.org',
              '@type': 'LocalBusiness',
              name: 'GMG TRANSPORT LLC',
              url,
              description: meta.description,
              areaServed: [
                'Dubai',
                'Abu Dhabi',
                'Sharjah',
                'Ajman',
                'Umm Al Quwain',
                'Ras Al Khaimah',
                'Fujairah',
                'Oman',
              ].map((place) => ({ '@type': 'Place', name: place })),
            },
            {
              '@context': 'https://schema.org',
              '@type': 'Service',
              name: '20ft & 40ft Container Truck & Trailer Fleet',
              provider: { '@type': 'LocalBusiness', name: 'GMG TRANSPORT LLC' },
              serviceType: 'Heavy container truck transport across UAE and Oman',
              areaServed: [
                'United Arab Emirates',
                'Oman',
                'Jebel Ali Port',
                'Khalifa Port',
                'Khalid Port',
                'Fujairah Port',
                'Sohar Port',
                'Muscat',
                'Salalah Port',
              ],
            },
          ])}</script>`,
        ]
      : []),
    ...(meta.path === '/services'
      ? [
          `    <script type="application/ld+json">${JSON.stringify([
            {
              '@context': 'https://schema.org',
              '@type': 'LocalBusiness',
              name: 'GMG TRANSPORT LLC',
              url,
              description: meta.description,
              areaServed: [
                'Dubai',
                'Abu Dhabi',
                'Sharjah',
                'Ajman',
                'Umm Al Quwain',
                'Ras Al Khaimah',
                'Fujairah',
                'Oman',
              ].map((place) => ({ '@type': 'Place', name: place })),
            },
            ...[
              {
                name: 'Port Pickup and Delivery',
                description:
                  '20ft and 40ft container collection from Jebel Ali, Khalifa Port, Khalid Port, Fujairah, and Khorfakkan delivered to your warehouse or factory.',
              },
              {
                name: 'Import and Export Container Transport',
                description:
                  'Door-to-port and port-to-door movement for loaded 20ft and 40ft containers with terminal slot coordination.',
              },
              {
                name: 'Cross-Border Oman Port-Yard Container Drop-Off',
                description:
                  'Cross-border 20ft and 40ft container runs from Dubai and UAE ports to Muscat Port, Salalah Port, Sohar Port, and Duqm Port strictly for port-yard container grounding and return to the UAE.',
              },
              {
                name: 'Inter-Emirate Container Haulage',
                description:
                  'Daily 20ft and 40ft container haulage between Dubai, Abu Dhabi, Sharjah, Ajman, Umm Al Quwain, Ras Al Khaimah, and Fujairah.',
              },
              {
                name: 'Free Zone and Industrial Area Transfers',
                description:
                  'Container transfers serving JAFZA, KIZAD, Hamriyah, SAIF, RAKEZ, and Fujairah Free Zone.',
              },
              {
                name: 'Empty Container Return and Repositioning',
                description:
                  'Return of empty 20ft and 40ft containers to shipping line depots and port terminals across the UAE.',
              },
              {
                name: 'Dedicated and Contract Trucking',
                description:
                  'Reserved prime movers, container trailers, and drivers for recurring commercial shipments.',
              },
              {
                name: 'Overweight and Special Permit Handling',
                description:
                  'Overweight road permit coordination and route approvals for heavy 20ft and 40ft containers.',
              },
            ].map((svc) => ({
              '@context': 'https://schema.org',
              '@type': 'Service',
              name: svc.name,
              description: svc.description,
              serviceType: '20ft and 40ft Container Transport',
              provider: { '@type': 'LocalBusiness', name: 'GMG TRANSPORT LLC' },
              areaServed: [
                'United Arab Emirates',
                'Oman',
                'Jebel Ali Port',
                'Khalifa Port',
                'Khalid Port',
                'Fujairah Port',
                'Sohar Port',
                'Muscat',
                'Salalah Port',
              ],
            })),
          ])}</script>`,
        ]
      : []),
  ].join('\n');
}

export interface XmlSitemapEntry {
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: string;
  lastmod?: string;
}

export const XML_SITEMAP_ENTRIES: XmlSitemapEntry[] = [
  { path: '/', changefreq: 'weekly', priority: '1.0' },
  { path: '/about', changefreq: 'monthly', priority: '0.9' },
  { path: '/services', changefreq: 'weekly', priority: '0.9' },
  { path: '/fleet', changefreq: 'weekly', priority: '0.8' },
  { path: '/clients', changefreq: 'monthly', priority: '0.8' },
  { path: '/coverage', changefreq: 'monthly', priority: '0.8' },
  { path: '/book', changefreq: 'weekly', priority: '0.9' },
  { path: '/quote', changefreq: 'monthly', priority: '0.9' },
  { path: '/track', changefreq: 'weekly', priority: '0.8' },
  { path: '/contact', changefreq: 'monthly', priority: '0.8' },
  { path: '/faq', changefreq: 'monthly', priority: '0.7' },
  { path: '/flyer', changefreq: 'monthly', priority: '0.6' },
  { path: '/documents', changefreq: 'monthly', priority: '0.7' },
  { path: '/privacy-policy', changefreq: 'yearly', priority: '0.4' },
  { path: '/cookie-policy', changefreq: 'yearly', priority: '0.4' },
  { path: '/terms', changefreq: 'yearly', priority: '0.4' },
  { path: '/cancellation-policy', changefreq: 'yearly', priority: '0.4' },
  { path: '/sitemap', changefreq: 'monthly', priority: '0.5' },
];

export function buildSitemapXml(baseUrl?: string, lastmod = '2026-12-01'): string {
  const origin = normalizeBaseUrl(baseUrl);
  const urlNodes = XML_SITEMAP_ENTRIES.map((entry) => {
    const loc = entry.path === '/' ? `${origin}/` : `${origin}${entry.path}`;
    const mod = entry.lastmod || lastmod;
    return [
      '  <url>',
      `    <loc>${escapeHtmlAttr(loc)}</loc>`,
      `    <lastmod>${mod}</lastmod>`,
      `    <changefreq>${entry.changefreq}</changefreq>`,
      `    <priority>${entry.priority}</priority>`,
      '  </url>',
    ].join('\n');
  }).join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urlNodes,
    '</urlset>',
    '',
  ].join('\n');
}
