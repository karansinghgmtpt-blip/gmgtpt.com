import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Globe, Truck, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSite } from '../context/SiteContext';
import { auth } from '../lib/firebase';
import { fetchJsonWithRetry, refreshProxySessionIfNeeded, resolveApiUrl } from '../lib/http';
import { MAX_BOOKINGS_PER_SLOT, isPastDateInDubai } from '../lib/bookingHelpers';
import { MapsRoutePicker, type RouteSelection } from '../components/MapsRoutePicker';
import { TrackMyBooking } from '../components/TrackMyBooking';
import {
  displayLocationName,
  formatDeliveryContactSummary,
  validateAddressField,
  validateDeliveryContactDesignation,
  validateDeliveryContactName,
  validateDeliveryContactPhone,
} from '../lib/quoteValidation';
import { TurnstileWidget, resetTurnstileWidgets } from '../components/TurnstileWidget';
import {
  BookingDocumentsUploader,
  type StagedBookingDocument,
} from '../components/BookingDocumentsUploader';
import {
  BOOKING_TIMING,
  EASE_OUT,
  makeHeadingTruckVariants,
  makeSectionEntranceVariants,
  makeSectionStaggerVariants,
} from '../config/bookingAnimations';
import {
  AnimatedBookingButton,
  BookingAmbientBackdrop,
  BookingCargoControls,
  BookingDateTimePicker,
  BookingSuccessCard,
  BookingTruckCards,
  CARGO_TYPES,
  TIME_SLOTS,
  UAE_TRUCK_OPTIONS,
  type TruckOptionSpec,
} from '../components/BookingMotionParts';

const BOOKING_DRAFT_KEY = 'gmg_booking_draft_v1';

interface BookingDraft {
  customerName?: string;
  companyName?: string;
  email?: string;
  phone?: string;
  containerSize?: string;
  truckType?: string;
  loadingDate?: string;
  timeSlot?: string;
  weightTons?: number;
  cargoType?: string;
  jobNumber?: string;
  deliveryContactName?: string;
  deliveryContactPhone?: string;
  deliveryContactDesignation?: string;
  additionalInstructions?: string;
  route?: RouteSelection;
}

function readBookingDraft(): BookingDraft | null {
  try {
    const raw = window.sessionStorage.getItem(BOOKING_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as BookingDraft) : null;
  } catch {
    return null;
  }
}

export function BookTruckPage() {
  const { user, token } = useAuth();
  const { getWhatsAppUrl } = useSite();
  const reducedMotion = Boolean(useReducedMotion());
  const [initialDraft] = useState<BookingDraft | null>(() =>
    typeof window !== 'undefined' ? readBookingDraft() : null
  );

  // Responsive check to trim travel distances on mobile phones
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  useEffect(() => {
    const onResize = () => setIsCompact(window.innerWidth < 768);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Bilingual English / Arabic RTL toggle (automatically mirrors slide, route, and swap motion)
  const [lang, setLang] = useState<'en' | 'ar'>('en');
  const isRtl = lang === 'ar';

  const [customerName, setCustomerName] = useState(
    () => initialDraft?.customerName || user?.name || ''
  );
  const [companyName, setCompanyName] = useState(
    () => initialDraft?.companyName || user?.companyName || ''
  );
  const [email, setEmail] = useState(() => initialDraft?.email || user?.email || '');
  const [phone, setPhone] = useState(() => initialDraft?.phone || user?.phone || '');
  const [containerSize, setContainerSize] = useState(
    () => initialDraft?.containerSize || '40ft'
  );
  const [truckType, setTruckType] = useState(() =>
    initialDraft?.truckType &&
    UAE_TRUCK_OPTIONS.some((t) => t.truckType === initialDraft.truckType)
      ? initialDraft.truckType
      : '40ft Container Truck'
  );
  const [loadingDate, setLoadingDate] = useState(() => initialDraft?.loadingDate || '');
  const [timeSlot, setTimeSlot] = useState(() => initialDraft?.timeSlot || TIME_SLOTS[1]);
  const [weightTons, setWeightTons] = useState(() => initialDraft?.weightTons ?? 18);
  const [cargoType, setCargoType] = useState<string>(
    () => initialDraft?.cargoType || CARGO_TYPES[0].id
  );
  const [jobNumber, setJobNumber] = useState(
    () => initialDraft?.jobNumber || ''
  );
  const [honeypot, setHoneypot] = useState('');
  const [bookedCounts, setBookedCounts] = useState<Record<string, number>>({});
  const [maxPerSlot, setMaxPerSlot] = useState<number>(MAX_BOOKINGS_PER_SLOT);

  useEffect(() => {
    if (!loadingDate) {
      setBookedCounts({});
      return;
    }
    let cancelled = false;
    fetch(String(resolveApiUrl(`/api/bookings/availability?date=${encodeURIComponent(loadingDate)}`)))
      .then((r) => (r.ok ? r.json() : null))
      .then((payload) => {
        if (cancelled || !payload || typeof payload !== 'object') return;
        setBookedCounts(payload.bookedCounts || {});
        if (typeof payload.maxPerSlot === 'number' && payload.maxPerSlot > 0) {
          setMaxPerSlot(payload.maxPerSlot);
        }
      })
      .catch(() => {
        // Non-fatal: server validates slot capacity on submit
      });
    return () => {
      cancelled = true;
    };
  }, [loadingDate]);
  const [deliveryContactName, setDeliveryContactName] = useState(
    () => initialDraft?.deliveryContactName || ''
  );
  const [deliveryContactPhone, setDeliveryContactPhone] = useState(
    () => initialDraft?.deliveryContactPhone || '+971'
  );
  const [deliveryContactDesignation, setDeliveryContactDesignation] = useState(
    () => initialDraft?.deliveryContactDesignation || ''
  );
  const [additionalInstructions, setAdditionalInstructions] = useState(
    () => initialDraft?.additionalInstructions || ''
  );
  const [documents, setDocuments] = useState<StagedBookingDocument[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [route, setRoute] = useState<RouteSelection>(
    () =>
      initialDraft?.route || {
        pickupLocation: '',
        pickupLat: null,
        pickupLng: null,
        deliveryLocation: '',
        deliveryLat: null,
        deliveryLng: null,
        estimatedDistanceKm: null,
        estimatedDurationMin: null,
        routeSource: 'manual',
      }
  );

  const [submitting, setSubmitting] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedRef, setConfirmedRef] = useState<string | null>(null);
  const [confirmedDocsCount, setConfirmedDocsCount] = useState(0);
  const [cfTurnstileToken, setCfTurnstileToken] = useState('');
  const [pickupTouched, setPickupTouched] = useState(false);
  const [deliveryTouched, setDeliveryTouched] = useState(false);
  const [delContactNameTouched, setDelContactNameTouched] = useState(false);
  const [delContactPhoneTouched, setDelContactPhoneTouched] = useState(false);
  const [delContactDesignationTouched, setDelContactDesignationTouched] = useState(false);

  // Persist booking form draft so a proxy session refresh never loses user input
  useEffect(() => {
    if (confirmedRef) return;
    try {
      const draft: BookingDraft = {
        customerName,
        companyName,
        email,
        phone,
        containerSize,
        truckType,
        loadingDate,
        timeSlot,
        weightTons,
        cargoType,
        jobNumber,
        deliveryContactName,
        deliveryContactPhone,
        deliveryContactDesignation,
        additionalInstructions,
        route,
      };
      window.sessionStorage.setItem(BOOKING_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota / restriction errors
    }
  }, [
    additionalInstructions,
    cargoType,
    companyName,
    confirmedRef,
    containerSize,
    customerName,
    deliveryContactDesignation,
    deliveryContactName,
    deliveryContactPhone,
    email,
    jobNumber,
    loadingDate,
    phone,
    route,
    timeSlot,
    truckType,
    weightTons,
  ]);

  const selectedTruckSpec = useMemo(
    () =>
      UAE_TRUCK_OPTIONS.find((t) => t.truckType === truckType) || UAE_TRUCK_OPTIONS[1],
    [truckType]
  );

  const pickupValidation = useMemo(
    () => validateAddressField(route.pickupLocation, 'pickup', route.deliveryLocation),
    [route.pickupLocation, route.deliveryLocation]
  );
  const deliveryValidation = useMemo(
    () => validateAddressField(route.deliveryLocation, 'delivery', route.pickupLocation),
    [route.deliveryLocation, route.pickupLocation]
  );
  const delContactNameValidation = useMemo(
    () => validateDeliveryContactName(deliveryContactName),
    [deliveryContactName]
  );
  const delContactPhoneValidation = useMemo(
    () => validateDeliveryContactPhone(deliveryContactPhone),
    [deliveryContactPhone]
  );
  const delContactDesignationValidation = useMemo(
    () => validateDeliveryContactDesignation(deliveryContactDesignation),
    [deliveryContactDesignation]
  );

  const selectedCargoObj =
    CARGO_TYPES.find((c) => c.id === cargoType) || CARGO_TYPES[0];
  const cargoLabel = isRtl ? selectedCargoObj.labelAr : selectedCargoObj.labelEn;

  const handleSelectTruckCard = (truck: TruckOptionSpec) => {
    setTruckType(truck.truckType);
    setContainerSize(truck.containerSize);
    if (weightTons > truck.capacityTons) {
      setWeightTons(truck.capacityTons);
    }
  };

  const submitBookingFormWithProgress = async (
    buildFormData: () => FormData,
    hasAttachments: boolean
  ): Promise<any> => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('You appear to be offline. Please check your internet connection and try again.');
    }

    let activeToken = token;
    try {
      if (auth.currentUser && (!activeToken || !activeToken.startsWith('gmg.'))) {
        activeToken = await auth.currentUser.getIdToken();
      }
    } catch {
      // Guest submission or stale Firebase token should not block public booking submission
    }

    const baseHeaders: Record<string, string> = {};
    if (activeToken) {
      baseHeaders.Authorization = `Bearer ${activeToken}`;
    }
    if (cfTurnstileToken) {
      baseHeaders['x-turnstile-token'] = cfTurnstileToken;
    }

    if (!hasAttachments) {
      const { res, data } = await fetchJsonWithRetry('/api/bookings', {
        method: 'POST',
        headers: baseHeaders,
        body: buildFormData(),
      });
      if (!res.ok) {
        throw new Error(data?.error || 'Booking submission failed.');
      }
      return data;
    }

    const targetUrl = String(resolveApiUrl('/api/bookings'));
    const sendViaXhrOnce = () =>
      new Promise<{ retryable: boolean; payload?: any; error?: Error }>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', targetUrl, true);
        xhr.withCredentials = true;
        xhr.timeout = 90000;
        xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
        if (activeToken) {
          xhr.setRequestHeader('Authorization', `Bearer ${activeToken}`);
        }
        if (cfTurnstileToken) {
          xhr.setRequestHeader('x-turnstile-token', cfTurnstileToken);
        }

        setUploadProgress(5);
        xhr.upload.onprogress = (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            const pct = Math.min(99, Math.max(5, Math.round((evt.loaded / evt.total) * 100)));
            setUploadProgress(pct);
          }
        };

        xhr.onload = () => {
          setUploadProgress(100);
          const text = xhr.responseText || '';
          const trimmed = text.trimStart();
          const isHtml =
            trimmed.startsWith('<!doctype') ||
            trimmed.startsWith('<!DOCTYPE') ||
            trimmed.startsWith('<html') ||
            trimmed.startsWith('<HTML');
          const isTransientStatus =
            xhr.status === 502 ||
            xhr.status === 503 ||
            xhr.status === 504 ||
            (isHtml && (xhr.status === 401 || xhr.status === 403 || xhr.status === 404));

          if (isTransientStatus) {
            resolve({
              retryable: true,
              error: new Error(
                xhr.status === 401 || xhr.status === 403
                  ? 'Your preview session expired or was interrupted. Please refresh the page and try again.'
                  : `Server is temporarily unavailable (HTTP ${xhr.status}). Please try again.`
              ),
            });
            return;
          }

          if (isHtml) {
            resolve({
              retryable: false,
              error: new Error(`Server returned an unexpected response (HTTP ${xhr.status}). Please try again.`),
            });
            return;
          }

          let parsed: any = {};
          try {
            parsed = text ? JSON.parse(text) : {};
          } catch {
            resolve({
              retryable: false,
              error: new Error(`Invalid response received from server (HTTP ${xhr.status}).`),
            });
            return;
          }

          if (xhr.status < 200 || xhr.status >= 300) {
            if (
              parsed?.turnstileResetRequired === true ||
              (typeof parsed?.error === 'string' &&
                /bot verification|human verification|security verification|turnstile/i.test(
                  parsed.error
                ))
            ) {
              window.dispatchEvent(new CustomEvent('gmg:turnstile-reset'));
            }
            resolve({
              retryable: false,
              error: new Error(parsed?.error || 'Booking submission failed.'),
            });
            return;
          }

          resolve({ retryable: false, payload: parsed });
        };

        xhr.onerror = () => {
          resolve({
            retryable: true,
            error: new Error('Network error while submitting booking request. Please try again.'),
          });
        };

        xhr.ontimeout = () => {
          resolve({
            retryable: true,
            error: new Error('Upload timed out. Please check your connection and try again.'),
          });
        };

        xhr.send(buildFormData());
      });

    let lastError: Error | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      const result = await sendViaXhrOnce();
      if (result.payload !== undefined) {
        return result.payload;
      }
      lastError = result.error;
      if (!result.retryable) {
        throw lastError || new Error('Booking submission failed.');
      }
      if (attempt < 2) {
        await refreshProxySessionIfNeeded();
        await new Promise((r) => window.setTimeout(r, 650 * (attempt + 1)));
      }
    }

    // Final fallback via fetchJsonWithRetry in case browser XHR upload was blocked by proxy redirect
    try {
      const { res, data } = await fetchJsonWithRetry(
        '/api/bookings',
        {
          method: 'POST',
          headers: baseHeaders,
          body: buildFormData(),
        },
        0
      );
      if (!res.ok) {
        throw new Error(data?.error || 'Booking submission failed.');
      }
      setUploadProgress(100);
      return data;
    } catch (fallbackErr: any) {
      throw fallbackErr instanceof Error
        ? fallbackErr
        : lastError || new Error('Network error while submitting booking request. Please try again.');
    }
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPickupTouched(true);
    setDeliveryTouched(true);
    setDelContactNameTouched(true);
    setDelContactPhoneTouched(true);
    setDelContactDesignationTouched(true);

    if (!pickupValidation.valid) {
      setError(
        isRtl && !pickupValidation.normalized
          ? 'يرجى إدخال موقع التحميل (3 أحرف على الأقل).'
          : pickupValidation.error || 'Please enter a valid pickup location (at least 3 characters).'
      );
      return;
    }
    if (!deliveryValidation.valid) {
      setError(
        isRtl && !deliveryValidation.normalized
          ? 'يرجى إدخال موقع التسليم (3 أحرف على الأقل).'
          : deliveryValidation.error || 'Please enter a valid delivery location (at least 3 characters).'
      );
      return;
    }
    if (!delContactNameValidation.valid) {
      setError(
        isRtl && !delContactNameValidation.normalized
          ? 'يرجى إدخال اسم مسؤول الاستلام في موقع التسليم (حرفان على الأقل).'
          : delContactNameValidation.error || 'Please enter the delivery contact person name.'
      );
      return;
    }
    if (!delContactPhoneValidation.valid) {
      setError(
        isRtl
          ? 'يرجى إدخال رقم هاتف صحيح لمسؤول التسليم (من 7 إلى 15 رقماً).'
          : delContactPhoneValidation.error || 'Please enter a valid delivery contact number (7 to 15 digits).'
      );
      return;
    }
    if (!delContactDesignationValidation.valid) {
      setError(delContactDesignationValidation.error || 'Please check the delivery contact designation.');
      return;
    }
    if (!loadingDate) {
      setError(
        isRtl
          ? 'يرجى اختيار تاريخ التحميل.'
          : 'Please select a loading date from the calendar.'
      );
      return;
    }
    if (isPastDateInDubai(loadingDate)) {
      setError(
        isRtl
          ? 'يرجى اختيار تاريخ اليوم أو تاريخ لاحق (بتوقيت دبي).'
          : 'Please select today or a future date (Asia/Dubai time zone).'
      );
      return;
    }
    if ((bookedCounts[timeSlot] || 0) >= maxPerSlot) {
      setError(
        isRtl
          ? 'هذا الموعد محجوز بالكامل. يرجى اختيار وقت آخر.'
          : `The ${timeSlot} slot on ${loadingDate} is already fully booked. Please select another time slot.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const cargoSummary = `[Dispatch Window: ${timeSlot} | Cargo: ${selectedCargoObj.labelEn} | Weight: ${weightTons}T]`;
      const combinedInstructions = additionalInstructions.trim()
        ? `${additionalInstructions.trim()}\n${cargoSummary}`
        : cargoSummary;

      const buildFormData = () => {
        const formData = new FormData();
        formData.append('customerName', customerName.trim());
        formData.append('companyName', companyName.trim());
        formData.append('email', email.trim());
        formData.append('phone', phone.trim());
        formData.append('pickupLocation', pickupValidation.normalized);
        formData.append('pickupLocationName', pickupValidation.normalized);
        if (route.pickupLat !== null) formData.append('pickupLat', String(route.pickupLat));
        if (route.pickupLng !== null) formData.append('pickupLng', String(route.pickupLng));
        formData.append('deliveryLocation', deliveryValidation.normalized);
        formData.append('deliveryLocationName', deliveryValidation.normalized);
        if (route.deliveryLat !== null) formData.append('deliveryLat', String(route.deliveryLat));
        if (route.deliveryLng !== null) formData.append('deliveryLng', String(route.deliveryLng));
        formData.append('deliveryContactName', delContactNameValidation.normalized);
        formData.append('deliveryContactPhone', delContactPhoneValidation.normalized);
        if (delContactDesignationValidation.normalized) {
          formData.append('deliveryContactDesignation', delContactDesignationValidation.normalized);
        }
        if (route.estimatedDistanceKm !== null) {
          formData.append('estimatedDistanceKm', String(route.estimatedDistanceKm));
        }
        if (route.estimatedDurationMin !== null) {
          formData.append('estimatedDurationMin', String(route.estimatedDurationMin));
        }
        formData.append('containerSize', containerSize);
        formData.append('truckType', truckType);
        formData.append('loadingDate', loadingDate);
        formData.append('loadingTime', timeSlot);
        if (jobNumber.trim()) formData.append('jobNumber', jobNumber.trim());
        formData.append('additionalInstructions', combinedInstructions);
        formData.append('website_hp', honeypot);
        if (cfTurnstileToken) formData.append('cfTurnstileToken', cfTurnstileToken);
        for (const doc of documents) {
          formData.append('documents', doc.file);
        }
        return formData;
      };

      const data = await submitBookingFormWithProgress(buildFormData, documents.length > 0);

      setConfirmedDocsCount(documents.length);
      setJustSubmitted(true);
      try {
        window.sessionStorage.removeItem(BOOKING_DRAFT_KEY);
      } catch {
        // Ignore storage cleanup error
      }
      window.setTimeout(() => {
        setConfirmedRef(data.booking.bookingRef);
        setJustSubmitted(false);
        setUploadProgress(null);
      }, 280);
    } catch (err: any) {
      if (cfTurnstileToken) resetTurnstileWidgets();
      setUploadProgress(null);
      setError(err.message || 'Unable to submit booking request.');
    } finally {
      setSubmitting(false);
    }
  };

  // Modular entrance variants (see src/config/bookingAnimations.ts to tweak timing/easing)
  const staggerParent = makeSectionStaggerVariants(reducedMotion);
  const entranceItem = makeSectionEntranceVariants(reducedMotion, isCompact);
  const headingTruckVariants = makeHeadingTruckVariants(reducedMotion, isRtl, isCompact);

  const whatsappConfirmUrl = getWhatsAppUrl(
    `Hello GMG TRANSPORT LLC, confirming booking request ${confirmedRef || ''} (${displayLocationName(pickupValidation.normalized, route.pickupLocation)} -> ${displayLocationName(deliveryValidation.normalized, route.deliveryLocation)}, ${truckType}, ${loadingDate} ${timeSlot}).`
  );

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="bg-white">
      {/* 1 & 9. Hero Header with Staggered Entrance, Driving Truck Icon & Subtle Ambience */}
      <section className="relative bg-[#10243A] text-white py-14 overflow-hidden">
        <BookingAmbientBackdrop />

        <motion.div
          variants={staggerParent}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <motion.p
              variants={entranceItem}
              className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]"
            >
              {isRtl ? 'حجز الشاحنات عبر الإنترنت' : 'Online Truck Booking'}
            </motion.p>

            {/* English / Arabic RTL Language Toggle */}
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-[#D6A83E]" />
              <span>{isRtl ? 'English' : 'العربية (RTL)'}</span>
            </button>
          </div>

          <motion.div variants={entranceItem} className="flex items-center gap-3">
            <h1 className="font-display font-bold text-3xl sm:text-4xl">
              {isRtl
                ? 'احجز شاحنة حاويات أو تريلا مسطحة'
                : 'Book a Container or Flatbed Truck'}
            </h1>
            <motion.span
              variants={headingTruckVariants}
              className="hidden sm:inline-flex w-10 h-10 rounded-lg bg-[#D6A83E]/15 border border-[#D6A83E]/40 text-[#D6A83E] items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Truck className={`w-5 h-5 ${isRtl ? '-scale-x-100' : ''}`} />
            </motion.span>
          </motion.div>

          <motion.p variants={entranceItem} className="text-slate-300 text-sm sm:text-base max-w-2xl">
            {isRtl
              ? 'أرسل طلب النقل أدناه للحصول على رقم مرجعي فوري عبر جميع إمارات الدولة.'
              : 'Submit your dispatch request below. Requests receive a unique reference number and are reviewed by our operations team prior to truck confirmation.'}
          </motion.p>
        </motion.div>
      </section>

      {/* Main Booking Workspace */}
      <section className="py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <motion.div
            variants={entranceItem}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.1 }}
            transition={{ delay: reducedMotion ? 0 : BOOKING_TIMING.sectionStagger }}
            className="lg:col-span-8"
          >
            <AnimatePresence mode="wait">
              {confirmedRef ? (
                <BookingSuccessCard
                  key="booking-success"
                  bookingRef={confirmedRef}
                  jobNumber={jobNumber}
                  pickupLocation={displayLocationName(
                    pickupValidation.normalized,
                    route.pickupLocation
                  )}
                  deliveryLocation={displayLocationName(
                    deliveryValidation.normalized,
                    route.deliveryLocation
                  )}
                  deliveryContactSummary={formatDeliveryContactSummary(
                    delContactNameValidation.normalized,
                    delContactPhoneValidation.normalized,
                    delContactDesignationValidation.normalized
                  )}
                  loadingDate={loadingDate}
                  timeSlot={timeSlot}
                  truckType={truckType}
                  cargoLabel={cargoLabel}
                  weightTons={weightTons}
                  documentsCount={confirmedDocsCount}
                  whatsappHref={whatsappConfirmUrl}
                  isRtl={isRtl}
                  onReset={() => {
                    setConfirmedRef(null);
                    setConfirmedDocsCount(0);
                    setJobNumber('');
                    setDeliveryContactName('');
                    setDeliveryContactPhone('+971');
                    setDeliveryContactDesignation('');
                    setAdditionalInstructions('');
                    setDocuments([]);
                    setUploadProgress(null);
                    setPickupTouched(false);
                    setDeliveryTouched(false);
                    setDelContactNameTouched(false);
                    setDelContactPhoneTouched(false);
                    setDelContactDesignationTouched(false);
                  }}
                />
              ) : (
                <motion.form
                  key="booking-form"
                  initial={{ opacity: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
                  transition={{ duration: BOOKING_TIMING.fast, ease: EASE_OUT }}
                  onSubmit={handleSubmitBooking}
                  className="border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6 bg-white shadow-xs"
                >
                  {error && (
                    <div
                      role="alert"
                      className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md flex flex-wrap items-center justify-between gap-3"
                    >
                      <span>{error}</span>
                      {(error.toLowerCase().includes('session') ||
                        error.toLowerCase().includes('proxy')) && (
                        <button
                          type="button"
                          onClick={() => window.location.reload()}
                          className="px-3 py-1.5 rounded bg-rose-700 hover:bg-rose-800 text-white font-semibold cursor-pointer whitespace-nowrap"
                        >
                          {isRtl ? 'تحديث الجلسة' : 'Refresh Page (Draft Saved)'}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Contact Details */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                        {isRtl ? 'اسم العميل *' : 'Customer Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder={isRtl ? 'الاسم الكامل' : 'Full name'}
                        className="w-full min-h-[44px] px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:border-[#D6A83E] focus:outline-none transition-shadow"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                        {isRtl ? 'اسم الشركة *' : 'Company Name *'}
                      </label>
                      <input
                        type="text"
                        required
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Company LLC"
                        className="w-full min-h-[44px] px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:border-[#D6A83E] focus:outline-none transition-shadow"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                        {isRtl ? 'البريد الإلكتروني *' : 'Email Address *'}
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="dispatch@company.ae"
                        className="w-full min-h-[44px] px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:border-[#D6A83E] focus:outline-none transition-shadow"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                        {isRtl ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp Number *'}
                      </label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+971 50 ..."
                        className="w-full min-h-[44px] px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:border-[#D6A83E] focus:outline-none transition-shadow"
                      />
                    </div>
                  </div>

                  {/* 2. Animated Location Fields & Route Line */}
                  <MapsRoutePicker
                    value={route}
                    onChange={(updater: React.SetStateAction<RouteSelection>) => {
                      setRoute((prev) => {
                        const next = typeof updater === 'function' ? updater(prev) : updater;
                        if (next.pickupLocation !== prev.pickupLocation && next.pickupLocation.length > 0) {
                          setPickupTouched(true);
                        }
                        if (next.deliveryLocation !== prev.deliveryLocation && next.deliveryLocation.length > 0) {
                          setDeliveryTouched(true);
                        }
                        return next;
                      });
                    }}
                    isRtl={isRtl}
                    pickupError={pickupTouched ? pickupValidation.error : null}
                    deliveryError={deliveryTouched ? deliveryValidation.error : null}
                    pickupValid={pickupValidation.valid}
                    deliveryValid={deliveryValidation.valid}
                    onPickupBlur={() => setPickupTouched(true)}
                    onDeliveryBlur={() => setDeliveryTouched(true)}
                  />

                  {/* Delivery Contact Person Details */}
                  <div className="rounded-lg border border-slate-200 bg-[#F2F5F8] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#10243A] flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-[#D6A83E]" />
                        <span>
                          {isRtl
                            ? 'بيانات مسؤول الاستلام (موقع التسليم)'
                            : 'Delivery Location Contact Person'}
                        </span>
                      </p>
                      <span className="text-[11px] text-slate-500">
                        {isRtl ? 'مطلوب للتنسيق عند البوابة' : 'Required for delivery coordination'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label
                          htmlFor="delivery-contact-name"
                          className="block text-xs font-semibold text-[#10243A] mb-1.5"
                        >
                          {isRtl ? 'اسم مسؤول الاستلام *' : 'Contact Person Name *'}
                        </label>
                        <input
                          id="delivery-contact-name"
                          type="text"
                          required
                          minLength={2}
                          maxLength={120}
                          value={deliveryContactName}
                          aria-invalid={
                            delContactNameTouched && !delContactNameValidation.valid
                              ? true
                              : undefined
                          }
                          onChange={(e) => {
                            setDeliveryContactName(e.target.value);
                            setDelContactNameTouched(true);
                          }}
                          onBlur={() => {
                            setDelContactNameTouched(true);
                            if (deliveryContactName.trim()) {
                              setDeliveryContactName((prev) => prev.trim().replace(/\s+/g, ' '));
                            }
                          }}
                          placeholder={isRtl ? 'الاسم الكامل للمستلم' : 'Receiver full name'}
                          className={`w-full min-h-[44px] px-3 py-2.5 text-sm bg-white border rounded-md focus:ring-2 focus:outline-none transition-shadow ${
                            delContactNameTouched && delContactNameValidation.error
                              ? 'border-rose-500 focus:ring-rose-200'
                              : delContactNameValidation.valid
                              ? 'border-emerald-500 focus:ring-[#D6A83E]'
                              : 'border-slate-300 focus:ring-[#D6A83E] focus:border-[#D6A83E]'
                          }`}
                        />
                        {delContactNameTouched && delContactNameValidation.error && (
                          <p role="alert" className="mt-1 text-xs text-rose-600">
                            {delContactNameValidation.error}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="delivery-contact-phone"
                          className="block text-xs font-semibold text-[#10243A] mb-1.5"
                        >
                          {isRtl ? 'رقم هاتف الاستلام *' : 'Contact Number *'}
                        </label>
                        <input
                          id="delivery-contact-phone"
                          type="tel"
                          inputMode="tel"
                          required
                          value={deliveryContactPhone}
                          aria-invalid={
                            delContactPhoneTouched && !delContactPhoneValidation.valid
                              ? true
                              : undefined
                          }
                          onChange={(e) => {
                            const raw = e.target.value;
                            const cleaned =
                              (raw.trimStart().startsWith('+') ? '+' : '') +
                              raw.replace(/[^\d]/g, '');
                            setDeliveryContactPhone(cleaned);
                            setDelContactPhoneTouched(true);
                          }}
                          onBlur={() => setDelContactPhoneTouched(true)}
                          placeholder="+971501234567"
                          className={`w-full min-h-[44px] px-3 py-2.5 text-sm font-mono bg-white border rounded-md focus:ring-2 focus:outline-none transition-shadow ${
                            delContactPhoneTouched && delContactPhoneValidation.error
                              ? 'border-rose-500 focus:ring-rose-200'
                              : delContactPhoneValidation.valid
                              ? 'border-emerald-500 focus:ring-[#D6A83E]'
                              : 'border-slate-300 focus:ring-[#D6A83E] focus:border-[#D6A83E]'
                          }`}
                        />
                        {delContactPhoneTouched && delContactPhoneValidation.error ? (
                          <p role="alert" className="mt-1 text-xs text-rose-600">
                            {delContactPhoneValidation.error}
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-slate-500">
                            {isRtl
                              ? 'الإمارات (+971) أو دولي، من 7 إلى 15 رقماً'
                              : 'UAE (+971) or international · 7–15 digits'}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="delivery-contact-designation"
                          className="block text-xs font-semibold text-[#10243A] mb-1.5"
                        >
                          {isRtl ? 'المسمى الوظيفي (اختياري)' : 'Designation (Optional)'}
                        </label>
                        <input
                          id="delivery-contact-designation"
                          type="text"
                          maxLength={120}
                          value={deliveryContactDesignation}
                          aria-invalid={
                            delContactDesignationTouched && !delContactDesignationValidation.valid
                              ? true
                              : undefined
                          }
                          onChange={(e) => {
                            setDeliveryContactDesignation(e.target.value);
                            setDelContactDesignationTouched(true);
                          }}
                          onBlur={() => {
                            setDelContactDesignationTouched(true);
                            if (deliveryContactDesignation.trim()) {
                              setDeliveryContactDesignation((prev) =>
                                prev.trim().replace(/\s+/g, ' ')
                              );
                            }
                          }}
                          placeholder={
                            isRtl
                              ? 'مثال: مدير المستودع أو مشرف الموقع'
                              : 'e.g. Warehouse Manager or Site Supervisor'
                          }
                          className={`w-full min-h-[44px] px-3 py-2.5 text-sm bg-white border rounded-md focus:ring-2 focus:outline-none transition-shadow ${
                            delContactDesignationTouched && delContactDesignationValidation.error
                              ? 'border-rose-500 focus:ring-rose-200'
                              : 'border-slate-300 focus:ring-[#D6A83E] focus:border-[#D6A83E]'
                          }`}
                        />
                        {delContactDesignationTouched && delContactDesignationValidation.error && (
                          <p role="alert" className="mt-1 text-xs text-rose-600">
                            {delContactDesignationValidation.error}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 4. Interactive Staggered Truck Selection Cards */}
                  <BookingTruckCards
                    selectedTruckType={truckType}
                    onSelectTruck={handleSelectTruckCard}
                    isRtl={isRtl}
                    isCompact={isCompact}
                  />

                  {/* 3. Date & Time Picker + Container Size */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <BookingDateTimePicker
                      date={loadingDate}
                      timeSlot={timeSlot}
                      onChangeDate={setLoadingDate}
                      onChangeTimeSlot={setTimeSlot}
                      isRtl={isRtl}
                      bookedCounts={bookedCounts}
                      maxPerSlot={maxPerSlot}
                      label={isRtl ? 'تاريخ ووقت التحميل *' : 'Loading Date & Dispatch Window *'}
                    />

                    {/* Hidden honeypot anti-spam field (non-autofillable) */}
                    <div
                      className="pointer-events-none opacity-0 fixed -left-[9999px] top-0 h-0 w-0 overflow-hidden"
                      aria-hidden="true"
                    >
                      <label htmlFor="gmg_hp_check">Leave this field empty</label>
                      <input
                        id="gmg_hp_check"
                        name="website_hp"
                        type="text"
                        tabIndex={-1}
                        autoComplete="new-password"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-form-type="other"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                        {isRtl ? 'حجم الحاوية / المعدات *' : 'Container Size *'}
                      </label>
                      <select
                        value={containerSize}
                        onChange={(e) => setContainerSize(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-[#D6A83E] focus:border-[#D6A83E] focus:outline-none"
                      >
                        <option value="20ft">20ft Container</option>
                        <option value="40ft">40ft Container</option>
                        <option value="N/A (Flatbed)">N/A (Flatbed / Box Cargo)</option>
                      </select>
                    </div>
                  </div>

                  {/* 5. Cargo Details (Weight Slider, Cargo Category Chips) */}
                  <BookingCargoControls
                    weightTons={weightTons}
                    cargoType={cargoType}
                    maxTons={selectedTruckSpec.capacityTons}
                    onChangeWeight={setWeightTons}
                    onChangeCargoType={setCargoType}
                    isRtl={isRtl}
                  />

                  {/* Job / Order Number & Additional Notes */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                        {isRtl ? 'رقم العمل / الطلب (اختياري)' : 'Job / Order Number (Optional)'}
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={jobNumber}
                        onChange={(e) => setJobNumber(e.target.value)}
                        placeholder={isRtl ? 'مثال: JOB-2026-0412' : 'e.g. JOB-2026-0412'}
                        className="w-full min-h-[44px] px-3 py-2.5 text-sm font-mono border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:border-[#D6A83E] focus:outline-none transition-shadow"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                        {isRtl ? 'تعليمات إضافية' : 'Additional Instructions'}
                      </label>
                      <textarea
                        rows={2}
                        value={additionalInstructions}
                        onChange={(e) => setAdditionalInstructions(e.target.value)}
                        placeholder={
                          isRtl
                            ? 'تفاصيل إذن التسليم، تصريح الدخول، رقم مسؤول المستودع...'
                            : 'Delivery Order (DO) timing, gate pass notes, warehouse contact person...'
                        }
                        className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:border-[#D6A83E] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Optional Upload Documents (up to 12 files: PDF, JPG, PNG, DOCX, max 10MB each) */}
                  <BookingDocumentsUploader
                    documents={documents}
                    onChange={setDocuments}
                    submitting={submitting}
                    uploadProgress={uploadProgress}
                    isRtl={isRtl}
                  />

                  <div className="p-3.5 bg-[#F2F5F8] border border-slate-200 rounded-md text-xs text-slate-600">
                    {isRtl ? (
                      <>
                        يتم تسجيل الطلب بحالة <strong>قيد المراجعة</strong> ويتم تأكيد الشاحنة بعد
                        التحقق من التوفر.
                      </>
                    ) : (
                      <>
                        Submission creates a booking request in <strong>Pending Review</strong>{' '}
                        status. Truck dispatch is confirmed by GMG TRANSPORT LLC after fleet
                        availability check.
                      </>
                    )}
                  </div>

                  <TurnstileWidget onToken={setCfTurnstileToken} />

                  {/* 7. Animated Book Now Button */}
                  <AnimatedBookingButton
                    submitting={submitting}
                    justSubmitted={justSubmitted}
                    isRtl={isRtl}
                    label={isRtl ? 'إرسال طلب الحجز الآن' : 'Submit Booking Request'}
                    submittingLabel={isRtl ? 'جاري إرسال الطلب...' : 'Submitting Booking Request...'}
                  />
                </motion.form>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Right column: Public Booking Status Tracker */}
          <aside className="lg:col-span-4 space-y-6">
            <TrackMyBooking compact initialRef={confirmedRef || undefined} />
          </aside>
        </div>
      </section>
    </div>
  );
}
