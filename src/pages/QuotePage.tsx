import React, { useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { AlertCircle, Calendar, CheckCircle2, Info, MapPin, Package, Ruler, Send } from 'lucide-react';
import { fetchJsonWithRetry } from '../lib/http';
import { MapsRoutePicker, type RouteSelection } from '../components/MapsRoutePicker';
import {
  QuoteSuccessCard,
  QuoteSuccessToast,
} from '../components/QuoteSuccessCelebration';
import { TurnstileWidget, resetTurnstileWidgets } from '../components/TurnstileWidget';
import {
  CONTAINER_DIMENSION_PRESETS,
  defaultDimensionsForSize,
  validateQuoteForm,
  type QuoteFieldErrors,
} from '../lib/quoteValidation';
import {
  RATE_CARD_2026,
  RATE_CARD_TERMS_2026,
  type RateRegion,
} from '../config/rateCard2026';
import { cleanRepeatedSurname } from '../lib/autoReplyGuard';

type TouchedMap = Partial<Record<keyof QuoteFieldErrors, boolean>>;

const DESTINATION_PORT_PRESETS = [
  { label: 'Muscat Port, Oman', lat: 23.6274, lng: 58.5718 },
  { label: 'Salalah Port, Oman', lat: 16.9531, lng: 54.0056 },
  { label: 'Sohar Port, Oman', lat: 24.4961, lng: 56.6217 },
  { label: 'Duqm Port, Oman', lat: 19.6694, lng: 57.7069 },
  { label: 'Jebel Ali Port, Dubai, UAE', lat: 25.0044, lng: 55.0605 },
  { label: 'Khalifa Port (KIZAD), Abu Dhabi, UAE', lat: 24.8055, lng: 54.6512 },
  { label: 'Port of Fujairah, UAE', lat: 25.1636, lng: 56.3578 },
];

function deriveInitialSize(initialService: string): '20ft' | '40ft' | 'Flatbed' {
  const lower = initialService.toLowerCase();
  if (lower.includes('20ft')) return '20ft';
  if (lower.includes('flatbed') || lower.includes('open')) return 'Flatbed';
  return '40ft';
}

export function QuotePage({ initialService = '' }: { initialService?: string }) {
  const initialSize = deriveInitialSize(initialService);

  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceType, setServiceType] = useState(
    initialService || '40ft Container Transportation'
  );
  const [containerSize, setContainerSize] = useState<'20ft' | '40ft' | 'Flatbed'>(initialSize);
  const [containerCount, setContainerCount] = useState('1');
  const [preferredDate, setPreferredDate] = useState('');
  const [containerDimensions, setContainerDimensions] = useState(() =>
    defaultDimensionsForSize(initialSize)
  );
  const [dimensionsCustomized, setDimensionsCustomized] = useState(false);
  const [message, setMessage] = useState('');
  const [route, setRoute] = useState<RouteSelection>({
    pickupLocation: '',
    pickupLat: null,
    pickupLng: null,
    deliveryLocation: '',
    deliveryLat: null,
    deliveryLng: null,
    estimatedDistanceKm: null,
    estimatedDurationMin: null,
    routeSource: 'manual',
  });

  const [touched, setTouched] = useState<TouchedMap>({
    containerDimensions: true,
    containerCount: true,
  });
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [autoReplySent, setAutoReplySent] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [cfTurnstileToken, setCfTurnstileToken] = useState('');
  const [turnstileStatus, setTurnstileStatus] = useState({ required: false, errored: false });
  const [rateSearch, setRateSearch] = useState('');
  const [rateRegion, setRateRegion] = useState<'All' | RateRegion>('All');

  const todayUtc = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const filteredRateCard = useMemo(() => {
    const q = rateSearch.trim().toLowerCase();
    return RATE_CARD_2026.filter((entry) => {
      const regionMatch = rateRegion === 'All' || entry.region === rateRegion;
      if (!regionMatch) return false;
      if (!q) return true;
      return (
        entry.destination.toLowerCase().includes(q) ||
        entry.region.toLowerCase().includes(q) ||
        entry.aliases.some((alias) => alias.toLowerCase().includes(q))
      );
    });
  }, [rateSearch, rateRegion]);

  // Real-time validation computation across every field
  const validation = useMemo(
    () =>
      validateQuoteForm({
        name,
        companyName,
        email,
        phone,
        containerSize,
        containerCount,
        preferredDate,
        containerDimensions,
        pickupLocation: route.pickupLocation,
        deliveryLocation: route.deliveryLocation,
        message,
      }),
    [
      name,
      companyName,
      email,
      phone,
      containerSize,
      containerCount,
      preferredDate,
      containerDimensions,
      route.pickupLocation,
      route.deliveryLocation,
      message,
    ]
  );

  const markTouched = (field: keyof QuoteFieldErrors) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };

  const visibleError = (field: keyof QuoteFieldErrors): string | null => {
    if (!submitAttempted && !touched[field]) return null;
    return validation.errors[field];
  };

  const isFieldValid = (field: keyof QuoteFieldErrors, value: string): boolean =>
    Boolean(value.trim()) && validation.errors[field] === null;

  const handleContainerSizeChange = (nextSize: '20ft' | '40ft' | 'Flatbed') => {
    setContainerSize(nextSize);
    if (!dimensionsCustomized) {
      setContainerDimensions(defaultDimensionsForSize(nextSize));
    }
    markTouched('containerDimensions');
  };

  const handleApplyPreset = (presetSize: '20ft' | '40ft' | 'Flatbed', dimensions: string) => {
    setContainerSize(presetSize);
    setContainerDimensions(dimensions);
    setDimensionsCustomized(false);
    markTouched('containerDimensions');
  };

  const handleRouteChange = (
    updater: React.SetStateAction<RouteSelection>
  ) => {
    const next = typeof updater === 'function' ? updater(route) : updater;
    if (next.pickupLocation !== route.pickupLocation && next.pickupLocation.length > 0) {
      markTouched('pickupLocation');
    }
    if (next.deliveryLocation !== route.deliveryLocation && next.deliveryLocation.length > 0) {
      markTouched('deliveryLocation');
    }
    setRoute(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setError(null);

    if (!validation.isValid) {
      const firstErr =
        validation.errors.name ||
        validation.errors.email ||
        validation.errors.phone ||
        validation.errors.containerCount ||
        validation.errors.preferredDate ||
        validation.errors.containerDimensions ||
        validation.errors.pickupLocation ||
        validation.errors.deliveryLocation ||
        validation.errors.message ||
        'Please correct the highlighted fields before submitting.';
      setError(firstErr);
      return;
    }

    if (turnstileStatus.required && (!cfTurnstileToken || turnstileStatus.errored)) {
      setError('Please complete the human verification check before submitting your enquiry.');
      return;
    }

    setSubmitting(true);
    try {
      const cleanedName = cleanRepeatedSurname(name) || name.trim();
      const submissionId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `sub-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const normalizedDims = validation.dimensionsMeta.normalized;
      const formattedContainerSpec = `${containerSize} (${normalizedDims})`;
      const distanceLine = route.estimatedDistanceKm
        ? `\n[Route Distance: ${route.estimatedDistanceKm} km]`
        : '';

      const { res, data } = await fetchJsonWithRetry('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enquiryType: 'Quote Request',
          name: cleanedName,
          companyName: companyName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          serviceType,
          pickupLocation: validation.pickupMeta.normalized,
          pickupLocationName: validation.pickupMeta.normalized,
          pickupLat: route.pickupLat,
          pickupLng: route.pickupLng,
          deliveryLocation: validation.deliveryMeta.normalized,
          deliveryLocationName: validation.deliveryMeta.normalized,
          deliveryLat: route.deliveryLat,
          deliveryLng: route.deliveryLng,
          containerSize: formattedContainerSpec,
          containerCount: validation.countMeta.count,
          preferredDate: validation.dateMeta.normalized,
          containerDimensions: normalizedDims,
          message: `${message.trim()}\n[Container Dimensions: ${normalizedDims}]${distanceLine}`,
          submissionId,
          cfTurnstileToken,
        }),
      });
      if (!res.ok) throw new Error(data.error || 'Failed to submit quote request.');
      setAutoReplySent(Boolean(data.autoReplySent));
      setSubmitted(true);
      setShowToast(true);
    } catch (err: any) {
      setError(err.message);
      resetTurnstileWidgets();
      setCfTurnstileToken('');
    } finally {
      setSubmitting(false);
    }
  };

  const dimsError = visibleError('containerDimensions');
  const countError = visibleError('containerCount');
  const dateError = visibleError('preferredDate');
  const pickupError = visibleError('pickupLocation');
  const deliveryError = visibleError('deliveryLocation');
  const nameError = visibleError('name');
  const companyError = visibleError('companyName');
  const emailError = visibleError('email');
  const phoneError = visibleError('phone');
  const messageError = visibleError('message');

  return (
    <div className="bg-white">
      <QuoteSuccessToast
        visible={showToast}
        containerSpec={`${validation.countMeta.count} × ${containerSize} (${validation.dimensionsMeta.normalized})`}
        pickup={validation.pickupMeta.normalized}
        delivery={validation.deliveryMeta.normalized}
        onDismiss={() => setShowToast(false)}
      />

      <section className="bg-[#10243A] text-white py-14">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
            Dubai, UAE · 10 Trucks & 15 Trailers
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl">
            Container Transport & Port Delivery Enquiry
          </h1>
          <p className="text-slate-300 text-sm sm:text-base max-w-2xl">
            Request rates for UAE haulage or cross-border container transport from Dubai to Oman
            ports (Muscat, Salalah, Sohar, Duqm). Receive an instant confirmation email and a formal
            reply within 24 hours on working days.
          </p>
        </div>
      </section>

      <section className="py-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <AnimatePresence mode="wait">
            {submitted ? (
              <QuoteSuccessCard
                key="quote-success"
                name={cleanRepeatedSurname(name) || name.trim()}
                email={email.trim()}
                serviceType={serviceType}
                containerSize={containerSize}
                containerDimensions={validation.dimensionsMeta.normalized}
                containerCount={validation.countMeta.count}
                preferredDate={validation.dateMeta.normalized}
                pickupLocation={validation.pickupMeta.normalized}
                deliveryLocation={validation.deliveryMeta.normalized}
                destinationLabel="Destination Port / Drop-Off"
                estimatedDistanceKm={route.estimatedDistanceKm}
                autoReplySent={autoReplySent}
                onReset={() => {
                  setSubmitted(false);
                  setAutoReplySent(false);
                  setShowToast(false);
                  setSubmitAttempted(false);
                  setMessage('');
                  setPreferredDate('');
                  setContainerCount('1');
                  setCfTurnstileToken('');
                  resetTurnstileWidgets();
                }}
              />
            ) : (
              <form
                key="quote-form"
                noValidate
                onSubmit={handleSubmit}
                className="border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6 bg-white"
              >
              {error && (
                <div
                  role="alert"
                  className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="quote-name"
                    className="block text-xs font-semibold text-[#10243A] mb-1.5"
                  >
                    Full Name *
                  </label>
                  <div className="relative">
                    <input
                      id="quote-name"
                      type="text"
                      required
                      value={name}
                      aria-invalid={Boolean(nameError) || undefined}
                      aria-describedby={nameError ? 'quote-name-err' : undefined}
                      onChange={(e) => {
                        setName(e.target.value);
                        markTouched('name');
                      }}
                      onBlur={() => markTouched('name')}
                      placeholder="Your name"
                      className={`w-full px-3 py-2.5 pr-9 text-sm border rounded-md focus:ring-2 focus:outline-none ${
                        nameError
                          ? 'border-rose-500 focus:ring-rose-200'
                          : isFieldValid('name', name)
                          ? 'border-emerald-500 focus:ring-[#D6A83E]'
                          : 'border-slate-300 focus:ring-[#D6A83E]'
                      }`}
                    />
                    {isFieldValid('name', name) && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-3 top-3 pointer-events-none" />
                    )}
                  </div>
                  {nameError && (
                    <p id="quote-name-err" role="alert" className="mt-1 text-xs text-rose-600">
                      {nameError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="quote-company"
                    className="block text-xs font-semibold text-[#10243A] mb-1.5"
                  >
                    Company Name
                  </label>
                  <input
                    id="quote-company"
                    type="text"
                    value={companyName}
                    aria-invalid={Boolean(companyError) || undefined}
                    onChange={(e) => {
                      setCompanyName(e.target.value);
                      markTouched('companyName');
                    }}
                    onBlur={() => markTouched('companyName')}
                    placeholder="Company LLC"
                    className={`w-full px-3 py-2.5 text-sm border rounded-md focus:ring-2 focus:outline-none ${
                      companyError
                        ? 'border-rose-500 focus:ring-rose-200'
                        : 'border-slate-300 focus:ring-[#D6A83E]'
                    }`}
                  />
                  {companyError && (
                    <p role="alert" className="mt-1 text-xs text-rose-600">
                      {companyError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="quote-email"
                    className="block text-xs font-semibold text-[#10243A] mb-1.5"
                  >
                    Email Address *
                  </label>
                  <div className="relative">
                    <input
                      id="quote-email"
                      type="email"
                      required
                      value={email}
                      aria-invalid={Boolean(emailError) || undefined}
                      aria-describedby={emailError ? 'quote-email-err' : undefined}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        markTouched('email');
                      }}
                      onBlur={() => markTouched('email')}
                      placeholder="logistics@company.ae"
                      className={`w-full px-3 py-2.5 pr-9 text-sm border rounded-md focus:ring-2 focus:outline-none ${
                        emailError
                          ? 'border-rose-500 focus:ring-rose-200'
                          : isFieldValid('email', email)
                          ? 'border-emerald-500 focus:ring-[#D6A83E]'
                          : 'border-slate-300 focus:ring-[#D6A83E]'
                      }`}
                    />
                    {isFieldValid('email', email) && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-3 top-3 pointer-events-none" />
                    )}
                  </div>
                  {emailError && (
                    <p id="quote-email-err" role="alert" className="mt-1 text-xs text-rose-600">
                      {emailError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="quote-phone"
                    className="block text-xs font-semibold text-[#10243A] mb-1.5"
                  >
                    Phone / WhatsApp Number *
                  </label>
                  <div className="relative">
                    <input
                      id="quote-phone"
                      type="tel"
                      required
                      value={phone}
                      aria-invalid={Boolean(phoneError) || undefined}
                      aria-describedby={phoneError ? 'quote-phone-err' : undefined}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        markTouched('phone');
                      }}
                      onBlur={() => markTouched('phone')}
                      placeholder="+971 50 123 4567"
                      className={`w-full px-3 py-2.5 pr-9 text-sm border rounded-md focus:ring-2 focus:outline-none ${
                        phoneError
                          ? 'border-rose-500 focus:ring-rose-200'
                          : isFieldValid('phone', phone)
                          ? 'border-emerald-500 focus:ring-[#D6A83E]'
                          : 'border-slate-300 focus:ring-[#D6A83E]'
                      }`}
                    />
                    {isFieldValid('phone', phone) && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-3 top-3 pointer-events-none" />
                    )}
                  </div>
                  {phoneError && (
                    <p id="quote-phone-err" role="alert" className="mt-1 text-xs text-rose-600">
                      {phoneError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="quote-service"
                    className="block text-xs font-semibold text-[#10243A] mb-1.5"
                  >
                    Service Required *
                  </label>
                  <select
                    id="quote-service"
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                  >
                    {[
                      'Dubai to Oman Cross-Border Container Transport',
                      '20ft Container Transportation',
                      '40ft Container Transportation',
                      'Empty Container Shifting',
                      'Port-to-Warehouse',
                      'Warehouse-to-Warehouse',
                      'Flatbed Transportation',
                      'Industrial Cargo',
                      'Commercial Transportation',
                    ].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="quote-size"
                    className="block text-xs font-semibold text-[#10243A] mb-1.5"
                  >
                    Container Size *
                  </label>
                  <select
                    id="quote-size"
                    value={containerSize}
                    onChange={(e) =>
                      handleContainerSizeChange(e.target.value as '20ft' | '40ft' | 'Flatbed')
                    }
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                  >
                    <option value="20ft">20ft Container</option>
                    <option value="40ft">40ft Container</option>
                    <option value="Flatbed">Flatbed / Open Cargo</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="quote-count"
                    className="block text-xs font-semibold text-[#10243A] mb-1.5"
                  >
                    Number of Containers *
                  </label>
                  <div className="relative">
                    <Package className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                    <input
                      id="quote-count"
                      type="number"
                      min={1}
                      max={50}
                      step={1}
                      required
                      value={containerCount}
                      aria-invalid={Boolean(countError) || undefined}
                      aria-describedby={countError ? 'quote-count-err' : undefined}
                      onChange={(e) => {
                        setContainerCount(e.target.value);
                        markTouched('containerCount');
                      }}
                      onBlur={() => markTouched('containerCount')}
                      placeholder="1"
                      className={`w-full pl-9 pr-9 py-2.5 text-sm border rounded-md focus:ring-2 focus:outline-none ${
                        countError
                          ? 'border-rose-500 focus:ring-rose-200'
                          : validation.countMeta.valid
                          ? 'border-emerald-500 focus:ring-[#D6A83E]'
                          : 'border-slate-300 focus:ring-[#D6A83E]'
                      }`}
                    />
                    {validation.countMeta.valid && !countError && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-3 top-3 pointer-events-none" />
                    )}
                  </div>
                  {countError && (
                    <p id="quote-count-err" role="alert" className="mt-1 text-xs text-rose-600">
                      {countError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="quote-date"
                    className="block text-xs font-semibold text-[#10243A] mb-1.5"
                  >
                    Preferred Date *
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                    <input
                      id="quote-date"
                      type="date"
                      min={todayUtc}
                      required
                      value={preferredDate}
                      aria-invalid={Boolean(dateError) || undefined}
                      aria-describedby={dateError ? 'quote-date-err' : undefined}
                      onChange={(e) => {
                        setPreferredDate(e.target.value);
                        markTouched('preferredDate');
                      }}
                      onBlur={() => markTouched('preferredDate')}
                      className={`w-full pl-9 pr-3 py-2.5 text-sm border rounded-md focus:ring-2 focus:outline-none ${
                        dateError
                          ? 'border-rose-500 focus:ring-rose-200'
                          : validation.dateMeta.valid
                          ? 'border-emerald-500 focus:ring-[#D6A83E]'
                          : 'border-slate-300 focus:ring-[#D6A83E]'
                      }`}
                    />
                  </div>
                  {dateError && (
                    <p id="quote-date-err" role="alert" className="mt-1 text-xs text-rose-600">
                      {dateError}
                    </p>
                  )}
                </div>
              </div>

              {/* Container Dimensions with Real-Time Format Validation & Presets */}
              <div className="rounded-lg border border-slate-200 bg-[#F2F5F8] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="quote-dimensions"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10243A]"
                  >
                    <Ruler className="w-3.5 h-3.5 text-[#D6A83E]" />
                    <span>Container / Cargo Dimensions (L × W × H) *</span>
                  </label>

                  {validation.dimensionsMeta.valid && validation.dimensionsMeta.volumeM3 !== null ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>
                        {validation.dimensionsMeta.lengthM}m × {validation.dimensionsMeta.widthM}m ×{' '}
                        {validation.dimensionsMeta.heightM}m · {validation.dimensionsMeta.volumeM3} m³
                      </span>
                    </span>
                  ) : (
                    <span className="text-[11px] font-medium text-slate-500">
                      Format: L × W × H m (or ft)
                    </span>
                  )}
                </div>

                <div className="relative">
                  <input
                    id="quote-dimensions"
                    type="text"
                    required
                    value={containerDimensions}
                    aria-invalid={Boolean(dimsError) || undefined}
                    aria-describedby="quote-dimensions-help"
                    onChange={(e) => {
                      setContainerDimensions(e.target.value);
                      setDimensionsCustomized(true);
                      markTouched('containerDimensions');
                    }}
                    onBlur={() => {
                      markTouched('containerDimensions');
                      if (validation.dimensionsMeta.valid) {
                        setContainerDimensions(validation.dimensionsMeta.normalized);
                      }
                    }}
                    placeholder="e.g. 12.19 × 2.44 × 2.59 m"
                    className={`w-full px-3 py-2.5 pr-9 text-sm bg-white border rounded-md font-mono focus:ring-2 focus:outline-none ${
                      dimsError
                        ? 'border-rose-500 focus:ring-rose-200'
                        : validation.dimensionsMeta.valid
                        ? 'border-emerald-500 focus:ring-[#D6A83E]'
                        : 'border-slate-300 focus:ring-[#D6A83E]'
                    }`}
                  />
                  {validation.dimensionsMeta.valid && !dimsError && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-3 top-3 pointer-events-none" />
                  )}
                </div>

                {dimsError ? (
                  <p
                    id="quote-dimensions-help"
                    role="alert"
                    className="text-xs text-rose-600 flex items-start gap-1.5"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{dimsError}</span>
                  </p>
                ) : (
                  <p id="quote-dimensions-help" className="text-[11px] text-slate-600">
                    Standard ISO container presets or enter custom cargo envelope in meters (`m`) or
                    feet (`ft`).
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {CONTAINER_DIMENSION_PRESETS.map((preset) => {
                    const isActive =
                      containerSize === preset.size &&
                      validation.dimensionsMeta.normalized === preset.dimensions;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPreset(preset.size, preset.dimensions)}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#10243A] text-[#D6A83E] border-[#10243A]'
                            : 'bg-white text-[#10243A] border-slate-300 hover:border-[#D6A83E]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pickup Location & Destination Port with Real-Time Validation & Oman Port Presets */}
              <div className="space-y-3">
                <MapsRoutePicker
                  value={route}
                  onChange={handleRouteChange}
                  labels={{
                    pickup: 'Pickup Location (Dubai / UAE) *',
                    delivery: 'Destination Port / Drop-Off Location *',
                  }}
                  pickupError={pickupError}
                  deliveryError={deliveryError}
                  pickupValid={validation.pickupMeta.valid}
                  deliveryValid={validation.deliveryMeta.valid}
                  onPickupBlur={() => markTouched('pickupLocation')}
                  onDeliveryBlur={() => markTouched('deliveryLocation')}
                  showQuickPicks={false}
                />

                <div className="rounded-lg border border-slate-200 bg-[#F2F5F8] p-3.5 space-y-2">
                  <p className="text-[11px] font-semibold text-[#10243A] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#D6A83E]" />
                    <span>Quick Select Destination Port (Oman & UAE):</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {DESTINATION_PORT_PRESETS.map((port) => {
                      const active = route.deliveryLocation === port.label;
                      return (
                        <button
                          key={port.label}
                          type="button"
                          onClick={() => {
                            setRoute((prev) => ({
                              ...prev,
                              deliveryLocation: port.label,
                              deliveryLat: port.lat,
                              deliveryLng: port.lng,
                              routeSource: 'manual',
                            }));
                            markTouched('deliveryLocation');
                          }}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#10243A] text-[#D6A83E] border-[#10243A]'
                              : 'bg-white text-[#10243A] border-slate-300 hover:border-[#D6A83E]'
                          }`}
                        >
                          {port.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950 leading-relaxed">
                  <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <strong>Oman Destination Ports Operational Notice:</strong> GMG Transport
                    operates 10 trucks and 15 trailers based in Dubai, UAE. At Oman ports (Muscat
                    Port, Salalah Port, Sohar Port, Duqm Port), our trucks can only enter the port
                    yard, drop (ground) the container, and return to the UAE. We do not provide
                    in-port, terminal, or beyond-yard cargo operations.
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="quote-message"
                    className="block text-xs font-semibold text-[#10243A]"
                  >
                    Cargo Weight, Volume & Schedule Notes *
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {message.trim().length}/1800
                  </span>
                </div>
                <textarea
                  id="quote-message"
                  required
                  rows={4}
                  value={message}
                  aria-invalid={Boolean(messageError) || undefined}
                  aria-describedby={messageError ? 'quote-message-err' : undefined}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    markTouched('message');
                  }}
                  onBlur={() => markTouched('message')}
                  placeholder="Describe cargo weight, number of trips, port/gate requirements, and target dates..."
                  className={`w-full px-3 py-2.5 text-sm border rounded-md focus:ring-2 focus:outline-none ${
                    messageError
                      ? 'border-rose-500 focus:ring-rose-200'
                      : isFieldValid('message', message)
                      ? 'border-emerald-500 focus:ring-[#D6A83E]'
                      : 'border-slate-300 focus:ring-[#D6A83E]'
                  }`}
                />
                {messageError && (
                  <p id="quote-message-err" role="alert" className="mt-1 text-xs text-rose-600">
                    {messageError}
                  </p>
                )}
              </div>

              {/* Pre-Submission Format Verification Summary */}
              <div className="rounded-lg border border-slate-200 bg-[#F2F5F8] px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                <span className="font-semibold text-[#10243A]">Validation Check:</span>
                {[
                  { label: 'Dimensions', ok: validation.dimensionsMeta.valid },
                  { label: 'Count & Date', ok: validation.countMeta.valid && validation.dateMeta.valid },
                  { label: 'Pickup Location', ok: validation.pickupMeta.valid },
                  { label: 'Destination Port', ok: validation.deliveryMeta.valid },
                  {
                    label: 'Contact & Notes',
                    ok:
                      !validation.errors.name &&
                      !validation.errors.email &&
                      !validation.errors.phone &&
                      !validation.errors.message,
                  },
                ].map((item) => (
                  <span
                    key={item.label}
                    className={`inline-flex items-center gap-1.5 font-medium ${
                      item.ok ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    {item.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-slate-400" />
                    )}
                    <span>{item.label}</span>
                  </span>
                ))}
              </div>

              <TurnstileWidget
                onToken={setCfTurnstileToken}
                onStatusChange={setTurnstileStatus}
              />

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting Enquiry...' : 'Submit Enquiry'}
              </button>
              </form>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Official 2026 Jebel Ali Rate Card Reference */}
      <section className="py-12 bg-[#F2F5F8] border-t border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
                Rate Card 2026 · From Jebel Ali (AED)
              </p>
              <h2 className="font-display font-bold text-2xl text-[#10243A]">
                Published Jebel Ali Container Haulage Rates
              </h2>
              <p className="text-sm text-slate-600 max-w-2xl">
                Standard point-to-point trip rates starting from Jebel Ali. Multi-container
                dispatches, special equipment, or unlisted zones are quoted individually by our
                operations desk.
              </p>
            </div>
            <input
              type="text"
              value={rateSearch}
              onChange={(e) => setRateSearch(e.target.value)}
              placeholder="Search destination (e.g. KIZAD, Al Quoz)..."
              className="px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-md w-full md:w-72 focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                'All',
                'Jebel Ali & South Dubai',
                'Dubai City',
                'Sharjah & Northern Emirates',
                'Abu Dhabi & Al Ain',
              ] as const
            ).map((region) => (
              <button
                key={region}
                type="button"
                onClick={() => setRateRegion(region)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                  rateRegion === region
                    ? 'bg-[#10243A] text-white border-[#10243A]'
                    : 'bg-white text-[#10243A] border-slate-300 hover:border-[#D6A83E]'
                }`}
              >
                {region === 'All' ? 'All Emirates & Zones' : region}
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead className="bg-[#10243A] text-white">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Destination (From Jebel Ali)</th>
                    <th className="py-3 px-4 font-semibold">Zone</th>
                    <th className="py-3 px-4 font-semibold">Rate (AED)</th>
                    <th className="py-3 px-4 font-semibold">Tool Charges</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredRateCard.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold text-[#10243A]">
                        {row.destination}
                      </td>
                      <td className="py-3 px-4 text-slate-600 text-xs">{row.region}</td>
                      <td className="py-3 px-4 font-mono font-bold text-[#10243A] tabular-nums">
                        AED {row.rateAed.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        {row.toolChargeRule === 'fixed' && row.toolChargeAed
                          ? `+ Tool Charges AED ${row.toolChargeAed}`
                          : row.toolChargeRule === 'team_confirm'
                          ? '+ Tool Charges (confirmed via team)'
                          : 'Standard'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSubmitted(false);
                            setRoute((prev) => ({
                              ...prev,
                              pickupLocation: 'Jebel Ali Port, Dubai',
                              deliveryLocation: `${row.destination}, UAE`,
                              routeSource: 'manual',
                            }));
                            markTouched('pickupLocation');
                            markTouched('deliveryLocation');
                            window.scrollTo({ top: 180, behavior: 'smooth' });
                          }}
                          className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:border-[#D6A83E] text-[#10243A] text-xs font-semibold cursor-pointer"
                        >
                          Use Route
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredRateCard.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-xs text-slate-500">
                        No listed destination matches your filter. Submit your custom route above for
                        operations review.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {RATE_CARD_TERMS_2026.map((term) => (
              <div key={term.label} className="space-y-0.5">
                <p className="font-semibold uppercase tracking-wider text-slate-500">
                  {term.label}
                </p>
                <p className="font-bold text-[#10243A] text-sm">{term.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
