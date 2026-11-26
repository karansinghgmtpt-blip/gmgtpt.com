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
  title: 'GMG Transport LLC | UAE Logistics & Transportation Services',
  description:
    'Your trusted logistics partner in the UAE. We provide reliable 20ft and 40ft container transportation, port-to-warehouse delivery, flatbed trailer services, and nationwide logistics solutions.',
  imageFile: 'og-home.jpg',
  imageAlt:
    'GMG Transport LLC heavy container truck operating at Jebel Ali corridor in Dubai, UAE',
  robots: 'index, follow',
};

export const ROUTE_SEO_MAP: Record<string, RouteSeoEntry> = {
  '/': DEFAULT_HOME_SEO,
  '/about': {
    path: '/about',
    title: 'About GMG Transport LLC | UAE Container & Freight Specialists',
    description:
      'Established in 2022 in Dubai, GMG Transport LLC delivers disciplined 20ft & 40ft container haulage, port clearance transport, and commercial fleet operations across all 7 Emirates.',
    imageFile: 'og-about.jpg',
    imageAlt:
      'GMG Transport LLC warehouse logistics and container staging operations in Dubai',
    robots: 'index, follow',
  },
  '/services': {
    path: '/services',
    title: 'Logistics & Container Transport Services UAE | GMG Transport LLC',
    description:
      'Explore our 20ft & 40ft container haulage, Jebel Ali port-to-warehouse delivery, empty container shifting, flatbed trailer transport, and dedicated contract logistics.',
    imageFile: 'og-services.jpg',
    imageAlt:
      'GMG Transport LLC port-to-warehouse container haulage operations at Jebel Ali Port',
    robots: 'index, follow',
  },
  '/fleet': {
    path: '/fleet',
    title: 'Our Container Truck & Trailer Fleet UAE | GMG Transport LLC',
    description:
      'Inspect GMG Transport LLC’s 9-truck commercial fleet equipped with GPS tracking, 20ft skeletal chassis, 40ft extendable container trailers, and heavy flatbed units.',
    imageFile: 'og-fleet.jpg',
    imageAlt:
      'GMG Transport LLC 20ft and 40ft container chassis fleet ready for dispatch across UAE',
    robots: 'index, follow',
  },
  '/coverage': {
    path: '/coverage',
    title: 'UAE Ports & Emirates Coverage | GMG Transport LLC',
    description:
      'Nationwide UAE freight coverage linking Jebel Ali Port, Port Rashid, Khalifa Port KIZAD, Sharjah, Ajman, Fujairah, and Ras Al Khaimah industrial zones.',
    imageFile: 'og-coverage.jpg',
    imageAlt:
      'GMG Transport LLC container transport corridor across UAE highways at sunrise',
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
  ].join('\n');
}
