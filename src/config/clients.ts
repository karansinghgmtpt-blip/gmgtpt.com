export interface ClientPartner {
  /** Unique slug ID for React rendering */
  id: string;
  /** Official company name displayed on the client card */
  name: string;
  /** Short 2–3 letter mark shown when no logo image URL is set */
  monogram: string;
  /** Concise sector or partnership category shown as quiet metadata */
  sector: string;
  /**
   * Optional path or URL to the company's real logo (e.g. '/assets/clients/emirates-logistics.png').
   * Leave undefined or empty to display the clean typographic logo card automatically.
   */
  logoUrl?: string;
  /** Descriptive alt text for accessibility and SEO */
  logoAlt: string;
}

export interface ClientStatItem {
  id: string;
  value: string;
  label: string;
}

/**
 * Editable Client Stats Strip
 * Update these labels or values anytime to reflect current partnership milestones.
 */
export const CLIENT_STATS: ClientStatItem[] = [
  {
    id: 'active-clients',
    value: '10+ Active Clients',
    label: 'Freight forwarders, shipping lines & commercial brands',
  },
  {
    id: 'long-term-partnerships',
    value: 'Long-Term Partnerships',
    label: 'Recurring Jebel Ali & inter-Emirate dispatch contracts',
  },
  {
    id: 'reliable-service',
    value: 'Reliable Service',
    label: 'On-time container gate-out & verified UAE delivery',
  },
];

/**
 * Editable Clients List
 * ---------------------
 * To add a new client: copy any object below and append it to this array.
 * To swap in a real logo image: add `logoUrl: '/assets/clients/your-logo.png'`.
 */
export const CLIENTS: ClientPartner[] = [
  {
    id: 'emirates-logistics',
    name: 'Emirates Logistics',
    monogram: 'EL',
    sector: 'Integrated Logistics & Supply Chain',
    logoAlt: 'Emirates Logistics company logo',
  },
  {
    id: 'world-zone-shipping',
    name: 'World Zone Shipping',
    monogram: 'WZS',
    sector: 'International Ocean & Air Freight',
    logoAlt: 'World Zone Shipping company logo',
  },
  {
    id: 'south-ocean-freight-international',
    name: 'South Ocean Freight International',
    monogram: 'SOF',
    sector: 'Global Freight Forwarding & Customs',
    logoAlt: 'South Ocean Freight International company logo',
  },
  {
    id: 'ocean-wide-logistics',
    name: 'Ocean Wide Logistics',
    monogram: 'OWL',
    sector: 'Port Haulage & Container Distribution',
    logoAlt: 'Ocean Wide Logistics company logo',
  },
  {
    id: 'ocean-bridge-logistics',
    name: 'Ocean Bridge Logistics',
    monogram: 'OBL',
    sector: 'Sea-to-Land Cargo & Freight Services',
    logoAlt: 'Ocean Bridge Logistics company logo',
  },
  {
    id: 'jordex-global',
    name: 'Jordex Global',
    monogram: 'JG',
    sector: 'Cross-Border & Global Freight Solutions',
    logoAlt: 'Jordex Global company logo',
  },
  {
    id: 'road-sky',
    name: 'Road Sky',
    monogram: 'RS',
    sector: 'Multimodal Land & Air Logistics',
    logoAlt: 'Road Sky company logo',
  },
  {
    id: 'best-clothes',
    name: 'Best Clothes',
    monogram: 'BC',
    sector: 'Apparel & Commercial Retail Distribution',
    logoAlt: 'Best Clothes company logo',
  },
  {
    id: 'express-way',
    name: 'Express Way',
    monogram: 'EW',
    sector: 'Time-Definite Cargo & Dispatch',
    logoAlt: 'Express Way company logo',
  },
  {
    id: 'vsa-shipping-line',
    name: 'VSA Shipping Line',
    monogram: 'VSA',
    sector: 'Maritime Liner & Container Operations',
    logoAlt: 'VSA Shipping Line company logo',
  },
];
