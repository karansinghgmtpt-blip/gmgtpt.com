export type ClientCategory = 'all' | 'freight' | 'logistics' | 'commercial';

export interface ClientPartner {
  /** Unique slug ID for React rendering and testimonial linking */
  id: string;
  /** Official company name displayed on the client card */
  name: string;
  /** Short 2–3 letter monogram shown when no real logo image file is set */
  monogram: string;
  /** Brand color used for the emblem (transitions from grayscale to full color on hover) */
  accentColor: string;
  /** Filter category for the interactive client filter bar */
  category: Exclude<ClientCategory, 'all'>;
  /** Concise sector description shown as quiet unboxed metadata */
  sector: string;
  /**
   * Optional path or URL to the company's real logo image (e.g. '/assets/clients/emirates-logistics.png').
   * Images keep their original aspect ratio (`object-contain`), appear grayscale by default,
   * and reveal full color on hover. Leave empty to use the crisp SVG emblem automatically.
   */
  logoUrl?: string;
  /** Descriptive alt text for accessibility and SEO */
  logoAlt: string;
}

export interface ClientStatItem {
  id: string;
  value: string;
  label: string;
  detail: string;
}

export interface ClientTestimonial {
  id: string;
  quote: string;
  authorName: string;
  role: string;
  /** Matches a `ClientPartner.id` above to display its logo alongside the quote */
  companyId: string;
}

/**
 * Editable Client Filter Tabs
 */
export const CLIENT_CATEGORIES: Array<{ id: ClientCategory; label: string }> = [
  { id: 'all', label: 'All Partners' },
  { id: 'freight', label: 'Shipping & Freight' },
  { id: 'logistics', label: 'Logistics & Haulage' },
  { id: 'commercial', label: 'Commercial & Express' },
];

/**
 * Editable Stats Strip
 * Update these values anytime to reflect current operational milestones.
 */
export const CLIENT_STATS: ClientStatItem[] = [
  {
    id: 'active-clients',
    value: '10+',
    label: 'Active Corporate Clients',
    detail: 'Shipping lines, freight forwarders & commercial brands',
  },
  {
    id: 'uae-coverage',
    value: '7 Emirates',
    label: 'Full UAE Coverage',
    detail: 'Jebel Ali, KIZAD, Sharjah & cross-Emirate linehaul',
  },
  {
    id: 'established',
    value: 'Since 2022',
    label: 'Proven Dispatch Experience',
    detail: '12 veteran drivers supporting daily port turnarounds',
  },
];

/**
 * Editable Clients List
 * ---------------------
 * To ADD a client: copy any object below and append it to this array.
 * To REPLACE a logo with a real PNG/SVG: add `logoUrl: '/assets/clients/your-logo.png'`.
 */
export const CLIENTS: ClientPartner[] = [
  {
    id: 'emirates-logistics',
    name: 'Emirates Logistics',
    monogram: 'EL',
    accentColor: '#0E4B78',
    category: 'logistics',
    sector: 'Integrated Logistics & Supply Chain',
    logoAlt: 'Emirates Logistics logo',
  },
  {
    id: 'world-zone-shipping',
    name: 'World Zone Shipping',
    monogram: 'WZS',
    accentColor: '#1B6B5C',
    category: 'freight',
    sector: 'International Ocean & Air Freight',
    logoAlt: 'World Zone Shipping logo',
  },
  {
    id: 'south-ocean-freight-international',
    name: 'South Ocean Freight International',
    monogram: 'SOF',
    accentColor: '#1D4ED8',
    category: 'freight',
    sector: 'Global Freight Forwarding & Customs',
    logoAlt: 'South Ocean Freight International logo',
  },
  {
    id: 'ocean-wide-logistics',
    name: 'Ocean Wide Logistics',
    monogram: 'OWL',
    accentColor: '#0369A1',
    category: 'logistics',
    sector: 'Port Haulage & Container Distribution',
    logoAlt: 'Ocean Wide Logistics logo',
  },
  {
    id: 'ocean-bridge-logistics',
    name: 'Ocean Bridge Logistics',
    monogram: 'OBL',
    accentColor: '#B45309',
    category: 'logistics',
    sector: 'Sea-to-Land Cargo & Freight Services',
    logoAlt: 'Ocean Bridge Logistics logo',
  },
  {
    id: 'jordex-global',
    name: 'Jordex Global',
    monogram: 'JG',
    accentColor: '#4338CA',
    category: 'freight',
    sector: 'Cross-Border & Global Freight Solutions',
    logoAlt: 'Jordex Global logo',
  },
  {
    id: 'road-sky',
    name: 'Road Sky',
    monogram: 'RS',
    accentColor: '#0F766E',
    category: 'commercial',
    sector: 'Multimodal Land & Air Logistics',
    logoAlt: 'Road Sky logo',
  },
  {
    id: 'best-clothes',
    name: 'Best Clothes',
    monogram: 'BC',
    accentColor: '#9F1239',
    category: 'commercial',
    sector: 'Apparel & Commercial Retail Distribution',
    logoAlt: 'Best Clothes logo',
  },
  {
    id: 'express-way',
    name: 'Express Way',
    monogram: 'EW',
    accentColor: '#C2410C',
    category: 'commercial',
    sector: 'Time-Definite Cargo & Dispatch',
    logoAlt: 'Express Way logo',
  },
  {
    id: 'vsa-shipping-line',
    name: 'VSA Shipping Line',
    monogram: 'VSA',
    accentColor: '#1E3A8A',
    category: 'freight',
    sector: 'Maritime Liner & Container Operations',
    logoAlt: 'VSA Shipping Line logo',
  },
];

/**
 * Editable Client Testimonials
 * Replace quotes, names, or roles with approved partner statements anytime.
 */
export const CLIENT_TESTIMONIALS: ClientTestimonial[] = [
  {
    id: 'quote-emirates-logistics',
    quote:
      'Consistent Jebel Ali gate-out timing and clear driver updates from pickup to warehouse offload have made GMG Transport our reliable container haulage partner.',
    authorName: 'Tariq Al Mansoori',
    role: 'Operations Manager',
    companyId: 'emirates-logistics',
  },
  {
    id: 'quote-world-zone-shipping',
    quote:
      'When tight vessel cut-offs leave zero margin for delay, their dispatch desk confirms trailer allocation quickly and handles every Emirates delivery cleanly.',
    authorName: 'Rakesh Nair',
    role: 'Senior Port Coordinator',
    companyId: 'world-zone-shipping',
  },
  {
    id: 'quote-south-ocean-freight',
    quote:
      'From 20ft chassis moves to multi-drop commercial deliveries, the GMG team communicates proactively and keeps our clients on schedule week after week.',
    authorName: 'Nadia Haddad',
    role: 'Regional Logistics Lead',
    companyId: 'south-ocean-freight-international',
  },
];
