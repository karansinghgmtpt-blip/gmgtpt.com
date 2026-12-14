import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Info,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Send,
} from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { fetchJsonWithRetry } from '../lib/http';
import { UAEHubsMap } from '../components/UAEHubsMap';
import { TurnstileWidget, resetTurnstileWidgets } from '../components/TurnstileWidget';
import { SilkRibbon } from '../components/SilkRibbon';
import {
  LocationAutocompleteInput,
  type QuickPickShortcut,
} from '../components/LocationAutocompleteInput';
import {
  defaultDimensionsForSize,
  validateQuoteForm,
} from '../lib/quoteValidation';
import { cleanRepeatedSurname } from '../lib/autoReplyGuard';

const PICKUP_PRESETS: QuickPickShortcut[] = [
  { label: 'Jebel Ali Port, Dubai, UAE', lat: 25.0044, lng: 55.0605 },
  { label: 'Dubai Industrial City, Dubai, UAE', lat: 24.8533, lng: 55.0706 },
  { label: 'Al Quoz Industrial Area, Dubai, UAE', lat: 25.1342, lng: 55.2314 },
  { label: 'KIZAD, Abu Dhabi, UAE', lat: 24.7694, lng: 54.6852 },
];

const DESTINATION_PORT_PRESETS: QuickPickShortcut[] = [
  { label: 'Muscat Port, Oman', lat: 23.6267, lng: 58.5698 },
  { label: 'Salalah Port, Oman', lat: 16.9531, lng: 54.0067 },
  { label: 'Sohar Port, Oman', lat: 24.5131, lng: 56.6094 },
  { label: 'Duqm Port, Oman', lat: 19.6712, lng: 57.7058 },
  { label: 'Jebel Ali Port, Dubai, UAE', lat: 25.0044, lng: 55.0605 },
  { label: 'Khalifa Port (KIZAD), Abu Dhabi, UAE', lat: 24.7694, lng: 54.6852 },
];

export function ContactPage() {
  const { content, getWhatsAppUrl } = useSite();
  const [enquiryMode, setEnquiryMode] = useState<'container' | 'general'>('container');
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [pickupLat, setPickupLat] = useState<number | null>(null);
  const [pickupLng, setPickupLng] = useState<number | null>(null);
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [deliveryLat, setDeliveryLat] = useState<number | null>(null);
  const [deliveryLng, setDeliveryLng] = useState<number | null>(null);
  const [pickupTouched, setPickupTouched] = useState(false);
  const [deliveryTouched, setDeliveryTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [containerSize, setContainerSize] = useState<'20ft' | '40ft'>('40ft');
  const [containerCount, setContainerCount] = useState('1');
  const [preferredDate, setPreferredDate] = useState('');
  const [message, setMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [autoReplySent, setAutoReplySent] = useState(false);
  const [submittedSnapshot, setSubmittedSnapshot] = useState<{
    mode: 'container' | 'general';
    name: string;
    companyName: string;
    email: string;
    phone: string;
    pickupLocation: string;
    deliveryLocation: string;
    containerSize: string;
    containerCount: number;
    preferredDate: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cfTurnstileToken, setCfTurnstileToken] = useState('');
  const [turnstileStatus, setTurnstileStatus] = useState({ required: false, errored: false });

  const todayUtc = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const containerValidation = useMemo(
    () =>
      validateQuoteForm({
        name,
        companyName,
        email,
        phone,
        containerSize,
        containerCount,
        preferredDate,
        containerDimensions: defaultDimensionsForSize(containerSize),
        pickupLocation,
        deliveryLocation,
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
      pickupLocation,
      deliveryLocation,
      message,
    ]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    setError(null);

    if (enquiryMode === 'container') {
      if (!containerValidation.isValid) {
        const firstErr =
          containerValidation.errors.name ||
          containerValidation.errors.companyName ||
          containerValidation.errors.email ||
          containerValidation.errors.phone ||
          containerValidation.errors.pickupLocation ||
          containerValidation.errors.deliveryLocation ||
          containerValidation.errors.containerCount ||
          containerValidation.errors.preferredDate ||
          containerValidation.errors.message ||
          'Please check all required enquiry fields.';
        setError(firstErr);
        return;
      }
    } else if (!name.trim() || !email.trim() || !phone.trim() || message.trim().length < 5) {
      setError('Please enter your name, email, phone/WhatsApp number, and message.');
      return;
    }

    if (turnstileStatus.required && (!cfTurnstileToken || turnstileStatus.errored)) {
      setError('Please complete the human verification check before sending your enquiry.');
      return;
    }

    setSubmitting(true);
    try {
      const cleanedName = cleanRepeatedSurname(name) || name.trim();
      const submissionId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `sub-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      const payload =
        enquiryMode === 'container'
          ? {
              enquiryType: 'Quote Request',
              name: cleanedName,
              companyName: companyName.trim(),
              email: email.trim(),
              phone: phone.trim(),
              serviceType: 'Dubai to Oman Cross-Border Container Transport',
              pickupLocation: containerValidation.pickupMeta.normalized,
              pickupLocationName: containerValidation.pickupMeta.normalized,
              pickupLat,
              pickupLng,
              deliveryLocation: containerValidation.deliveryMeta.normalized,
              deliveryLocationName: containerValidation.deliveryMeta.normalized,
              deliveryLat,
              deliveryLng,
              containerSize: `${containerSize} (${defaultDimensionsForSize(containerSize)})`,
              containerCount: containerValidation.countMeta.count,
              preferredDate: containerValidation.dateMeta.normalized,
              containerDimensions: defaultDimensionsForSize(containerSize),
              message: message.trim(),
              submissionId,
              cfTurnstileToken,
            }
          : {
              enquiryType: 'Contact Enquiry',
              name: cleanedName,
              companyName: companyName.trim(),
              email: email.trim(),
              phone: phone.trim(),
              message: message.trim(),
              submissionId,
              cfTurnstileToken,
            };

      const { res, data } = await fetchJsonWithRetry('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(data.error || 'Unable to send enquiry.');
      setAutoReplySent(Boolean(data.autoReplySent));
      setSubmittedSnapshot({
        mode: enquiryMode,
        name: cleanedName,
        companyName: companyName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        pickupLocation: containerValidation.pickupMeta.normalized,
        deliveryLocation: containerValidation.deliveryMeta.normalized,
        containerSize,
        containerCount: containerValidation.countMeta.count,
        preferredDate: containerValidation.dateMeta.normalized,
      });
      setSubmitted(true);
    } catch (err: any) {
      setError(err.message);
      resetTurnstileWidgets();
      setCfTurnstileToken('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white">
      <section className="relative overflow-hidden bg-[#0B1726] text-white py-16 sm:py-20">
        <SilkRibbon variant="hero" className="absolute inset-0 z-0" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#0B1726]/95 via-[#0B1726]/75 to-[#0B1726]/30"
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#F3D48B]">
            Contact & Container Enquiry · Dubai, UAE
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl tracking-tight">
            Speak With Our UAE & Oman Dispatch Desk
          </h1>
          <p className="text-slate-200 text-sm sm:text-base max-w-2xl leading-relaxed">
            Operating 10 trucks and 15 trailers from Dubai, UAE for domestic container haulage and
            cross-border port deliveries to Oman (Muscat, Salalah, Sohar, Duqm). Instant email
            confirmation and reply within 24 hours on working days.
          </p>
        </div>
      </section>

      <div className="relative bg-gradient-to-r from-[#0B1726] via-[#10243A] to-[#0B1726] border-y border-[#D6A83E]/25 overflow-hidden">
        <SilkRibbon variant="divider" className="w-full h-14 sm:h-16" />
      </div>

      <section className="py-12 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 space-y-6">
            <div className="p-6 bg-[#F2F5F8] border border-slate-200 border-t-2 border-t-[#D6A83E] rounded-lg space-y-4">
              <h2 className="font-display font-bold text-xl text-[#10243A]">GMG TRANSPORT LLC</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Dubai-based container trucking company with a fleet of 10 trucks and 15 trailers
                serving all UAE Emirates and Oman destination port yards.
              </p>
              <div className="space-y-3 text-sm text-slate-700">
                <div className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 text-[#D6A83E] shrink-0 mt-1" />
                  <span>{content.office_address}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="w-4 h-4 text-[#D6A83E] shrink-0" />
                  <span className="font-mono text-xs">{content.contact_phone}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#D6A83E] shrink-0" />
                  <span>{content.contact_email}</span>
                </div>
              </div>
              <a
                href={getWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 w-full py-2.5 bg-emerald-700 text-white text-xs font-semibold rounded-md hover:bg-emerald-600 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Chat on WhatsApp
              </a>
            </div>

            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-950 space-y-1.5 leading-relaxed">
              <p className="font-bold flex items-center gap-1.5 text-amber-900">
                <Info className="w-4 h-4 shrink-0" />
                <span>Oman Ports Service Limitation</span>
              </p>
              <p>
                At Oman destination ports (Muscat Port, Salalah Port, Sohar Port, Duqm Port), our
                trucks enter the port yard, ground (drop off) the container, and return to the UAE.
                We do not provide in-port, terminal, or beyond-yard cargo operations.
              </p>
            </div>

            <UAEHubsMap heightClass="h-[280px]" />
          </div>

          <div className="lg:col-span-7">
            {submitted && submittedSnapshot ? (
              <div className="p-6 sm:p-8 border border-emerald-200 bg-emerald-50 rounded-lg space-y-4">
                <div className="flex items-center gap-2 text-emerald-900 font-display font-bold text-xl">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                  <span>Enquiry Received — Thank You, {submittedSnapshot.name}!</span>
                </div>
                <p className="text-sm text-emerald-900 leading-relaxed">
                  {autoReplySent
                    ? `We have sent an automatic confirmation email ("We have received your enquiry – GMG Transport") to ${submittedSnapshot.email} and forwarded a copy to our company dispatch team.`
                    : `Our Dubai dispatch team has received your enquiry and recorded ${submittedSnapshot.email}.`}{' '}
                  We will respond <strong>within 24 hours (working days)</strong>.
                </p>

                {submittedSnapshot.mode === 'container' && (
                  <div className="bg-white border border-emerald-200 rounded-md divide-y divide-slate-100 text-xs">
                    {[
                      ['Name', submittedSnapshot.name],
                      ...(submittedSnapshot.companyName
                        ? [['Company', submittedSnapshot.companyName]]
                        : []),
                      ['Pickup Location', submittedSnapshot.pickupLocation],
                      ['Destination Port', submittedSnapshot.deliveryLocation],
                      [
                        'Container Requirement',
                        `${submittedSnapshot.containerCount} × ${submittedSnapshot.containerSize}`,
                      ],
                      ['Preferred Date', submittedSnapshot.preferredDate],
                    ].map(([label, val]) => (
                      <div key={label} className="px-3.5 py-2 flex justify-between gap-4">
                        <span className="font-semibold text-slate-500">{label}</span>
                        <span className="font-semibold text-[#10243A] text-right">{val}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 leading-relaxed">
                  <strong>Oman Ports Note:</strong> For Oman ports, our service covers delivery of
                  the container to the port yard and return to the UAE only, not in-port or terminal
                  handling.
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setAutoReplySent(false);
                    setSubmittedSnapshot(null);
                    setSubmitAttempted(false);
                    setPickupTouched(false);
                    setDeliveryTouched(false);
                    setMessage('');
                    setPreferredDate('');
                    setCfTurnstileToken('');
                    resetTurnstileWidgets();
                  }}
                  className="px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                >
                  Submit Another Enquiry
                </button>
              </div>
            ) : (
              <form
                noValidate
                onSubmit={handleSubmit}
                className="border border-slate-200 rounded-lg p-6 sm:p-8 space-y-5 bg-white"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <h2 className="font-display font-bold text-xl text-[#10243A]">
                      Send an Enquiry
                    </h2>
                    <p className="text-xs text-slate-500">
                      Instant confirmation email sent to you · Reply within 24 hours (working days)
                    </p>
                  </div>
                  <div className="inline-flex rounded-md border border-slate-300 bg-[#F2F5F8] p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setEnquiryMode('container');
                        setError(null);
                      }}
                      className={`px-3 py-1.5 rounded cursor-pointer transition-colors ${
                        enquiryMode === 'container'
                          ? 'bg-[#10243A] text-white'
                          : 'text-slate-600 hover:text-[#10243A]'
                      }`}
                    >
                      Container Enquiry
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEnquiryMode('general');
                        setError(null);
                      }}
                      className={`px-3 py-1.5 rounded cursor-pointer transition-colors ${
                        enquiryMode === 'general'
                          ? 'bg-[#10243A] text-white'
                          : 'text-slate-600 hover:text-[#10243A]'
                      }`}
                    >
                      Quick Message
                    </button>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="block text-xs font-semibold text-[#10243A] mb-1.5"
                    >
                      Name *
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-company"
                      className="block text-xs font-semibold text-[#10243A] mb-1.5"
                    >
                      Company Name
                    </label>
                    <input
                      id="contact-company"
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Company LLC"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-email"
                      className="block text-xs font-semibold text-[#10243A] mb-1.5"
                    >
                      Email *
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="contact-phone"
                      className="block text-xs font-semibold text-[#10243A] mb-1.5"
                    >
                      Phone / WhatsApp *
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+971 50 123 4567"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                    />
                  </div>
                </div>

                {enquiryMode === 'container' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <LocationAutocompleteInput
                        id="contact-pickup"
                        label="Pickup Location *"
                        value={pickupLocation}
                        placeholder="Enter pickup location"
                        error={
                          submitAttempted || pickupTouched
                            ? containerValidation.errors.pickupLocation
                            : null
                        }
                        isValid={containerValidation.pickupMeta.valid}
                        quickPicks={PICKUP_PRESETS}
                        onBlur={() => setPickupTouched(true)}
                        onChange={(txt, lat, lng) => {
                          setPickupLocation(txt);
                          setPickupLat(lat);
                          setPickupLng(lng);
                          if (txt.length > 0) setPickupTouched(true);
                        }}
                      />

                      <LocationAutocompleteInput
                        id="contact-destination"
                        label="Destination Port / Delivery Location *"
                        value={deliveryLocation}
                        placeholder="Enter delivery location"
                        error={
                          submitAttempted || deliveryTouched
                            ? containerValidation.errors.deliveryLocation
                            : null
                        }
                        isValid={containerValidation.deliveryMeta.valid}
                        quickPicks={DESTINATION_PORT_PRESETS}
                        onBlur={() => setDeliveryTouched(true)}
                        onChange={(txt, lat, lng) => {
                          setDeliveryLocation(txt);
                          setDeliveryLat(lat);
                          setDeliveryLng(lng);
                          if (txt.length > 0) setDeliveryTouched(true);
                        }}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label
                          htmlFor="contact-size"
                          className="block text-xs font-semibold text-[#10243A] mb-1.5"
                        >
                          Container Size *
                        </label>
                        <select
                          id="contact-size"
                          value={containerSize}
                          onChange={(e) => setContainerSize(e.target.value as '20ft' | '40ft')}
                          className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                        >
                          <option value="20ft">20ft Container</option>
                          <option value="40ft">40ft Container</option>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="contact-count"
                          className="block text-xs font-semibold text-[#10243A] mb-1.5"
                        >
                          Number of Containers *
                        </label>
                        <div className="relative">
                          <Package className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                          <input
                            id="contact-count"
                            type="number"
                            min={1}
                            max={50}
                            step={1}
                            required
                            value={containerCount}
                            onChange={(e) => setContainerCount(e.target.value)}
                            className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="contact-date"
                          className="block text-xs font-semibold text-[#10243A] mb-1.5"
                        >
                          Preferred Date *
                        </label>
                        <div className="relative">
                          <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                          <input
                            id="contact-date"
                            type="date"
                            min={todayUtc}
                            required
                            value={preferredDate}
                            onChange={(e) => setPreferredDate(e.target.value)}
                            className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-semibold text-[#10243A] mb-1.5"
                  >
                    Message *
                  </label>
                  <textarea
                    id="contact-message"
                    required
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={
                      enquiryMode === 'container'
                        ? 'Share cargo weight, container commodity, border/gate timing, or special notes...'
                        : 'How can our Dubai transport operations team assist your business?'
                    }
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                  />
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
                  {submitting
                    ? 'Sending Enquiry...'
                    : enquiryMode === 'container'
                    ? 'Submit Enquiry'
                    : 'Send Message'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
