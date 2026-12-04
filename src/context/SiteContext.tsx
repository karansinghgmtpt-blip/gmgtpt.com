import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchJsonWithRetry } from '../lib/http';
import type {
  CompanyLicenseRecord,
  CustomerReviewRecord,
  FaqItemRecord,
  FleetUnit,
  PassengerFleetRecord,
  PublicDriverRecord,
} from '../types';

interface SiteContextValue {
  fleet: FleetUnit[];
  passengerFleet: PassengerFleetRecord[];
  publicDrivers: PublicDriverRecord[];
  reviews: CustomerReviewRecord[];
  faqs: FaqItemRecord[];
  licenses: CompanyLicenseRecord[];
  content: Record<string, string>;
  settings: Record<string, string>;
  mapsApiKeyConfigured: boolean;
  turnstileEnabled: boolean;
  turnstileSiteKey: string;
  loading: boolean;
  refreshSite: () => Promise<void>;
  getWhatsAppUrl: (customText?: string) => string;
}

const DEFAULT_CONTENT: Record<string, string> = {
  hero_headline: 'MOVING DUBAI. CONNECTING BUSINESSES.',
  hero_subtitle: 'Your Reliable Transportation Partner Across the UAE.',
  secondary_tagline: 'YOUR TRUSTED LOGISTICS PARTNER.',
  about_intro:
    'Established in 2022 in the United Arab Emirates, GMG TRANSPORT LLC provides dependable container haulage, port-to-warehouse freight movement, and flatbed cargo transport across all seven Emirates.',
  contact_phone: '+971 50 000 0000',
  contact_email: 'operations@gmgtransport.ae',
  office_address: 'Dubai, United Arab Emirates (Operations across Jebel Ali, KIZAD & Mussafah)',
};

const SiteContext = createContext<SiteContextValue | null>(null);

const ENV_WHATSAPP_FALLBACK =
  ((import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined) || '').replace(/\D/g, '') ||
  '971500000000';

export function SiteProvider({ children }: { children: React.ReactNode }) {
  const [fleet, setFleet] = useState<FleetUnit[]>([]);
  const [passengerFleet, setPassengerFleet] = useState<PassengerFleetRecord[]>([]);
  const [publicDrivers, setPublicDrivers] = useState<PublicDriverRecord[]>([]);
  const [reviews, setReviews] = useState<CustomerReviewRecord[]>([]);
  const [faqs, setFaqs] = useState<FaqItemRecord[]>([]);
  const [licenses, setLicenses] = useState<CompanyLicenseRecord[]>([]);
  const [content, setContent] = useState<Record<string, string>>(DEFAULT_CONTENT);
  const [settings, setSettings] = useState<Record<string, string>>({
    whatsapp_number: ENV_WHATSAPP_FALLBACK,
    vat_rate_percent: '5',
    vat_enabled: 'true',
  });
  const [mapsApiKeyConfigured, setMapsApiKeyConfigured] = useState(false);
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);
  const [turnstileSiteKey, setTurnstileSiteKey] = useState('');
  const [loading, setLoading] = useState(true);

  const refreshSite = useCallback(async () => {
    try {
      const { res, data } = await fetchJsonWithRetry('/api/site');
      if (res.ok) {
        setFleet(data.fleet || []);
        setPassengerFleet(data.passengerFleet || []);
        setPublicDrivers(data.publicDrivers || []);
        setReviews(data.reviews || []);
        setFaqs(data.faqs || []);
        setLicenses(data.licenses || []);
        setContent({ ...DEFAULT_CONTENT, ...(data.content || {}) });
        setSettings((prev) => ({
          ...prev,
          ...(data.settings || {}),
          ...(data.whatsappNumber ? { whatsapp_number: String(data.whatsappNumber) } : {}),
        }));
        setMapsApiKeyConfigured(Boolean(data.mapsApiKeyConfigured));
        setTurnstileEnabled(Boolean(data.turnstileEnabled));
        setTurnstileSiteKey(String(data.turnstileSiteKey || '').trim());
      }
    } catch (err) {
      console.warn('Unable to refresh site data from backend; using default copy:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSite();
  }, [refreshSite]);

  const getWhatsAppUrl = useCallback(
    (customText = 'Hello GMG TRANSPORT LLC, I would like to enquire about UAE container transportation.') => {
      const digits = (settings.whatsapp_number || ENV_WHATSAPP_FALLBACK).replace(/\D/g, '');
      return `https://wa.me/${digits}?text=${encodeURIComponent(customText)}`;
    },
    [settings.whatsapp_number]
  );

  return (
    <SiteContext.Provider
      value={{
        fleet,
        passengerFleet,
        publicDrivers,
        reviews,
        faqs,
        licenses,
        content,
        settings,
        mapsApiKeyConfigured,
        turnstileEnabled,
        turnstileSiteKey,
        loading,
        refreshSite,
        getWhatsAppUrl,
      }}
    >
      {children}
    </SiteContext.Provider>
  );
}

export function useOptionalSite() {
  return useContext(SiteContext);
}

export function useSite() {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error('useSite must be used inside SiteProvider');
  return ctx;
}
