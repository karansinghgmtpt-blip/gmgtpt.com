import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  Mail,
  Send,
} from 'lucide-react';
import {
  DRIVER_EMAIL_LANGUAGES,
  buildBookingAssignmentEmail,
  buildBookingConfirmedFollowUpEmail,
  buildMailtoHref,
  sanitizeDispatcherName,
  type DriverBookingEmailInput,
  type DriverEmailLanguage,
  type PaymentMode,
} from '../lib/driverBookingEmails';
import { safeParseJson } from '../lib/http';

export interface DriverBookingEmailsCardProps {
  /** Current draft values to seed or sync on demand */
  seed: Partial<DriverBookingEmailInput>;
  /** Controlled active tab ('assignment' = Email 1, 'confirmed' = Email 2) */
  activeTab: 'assignment' | 'confirmed';
  onTabChange: (tab: 'assignment' | 'confirmed') => void;
  /** External preload payload triggered when clicking "Follow-up Email" on a dispatched trip row */
  preloadPayload?: { version: number; data: Partial<DriverBookingEmailInput> } | null;
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
  flash: (msg: string) => void;
  setError: (msg: string | null) => void;
}

const EMPTY_FORM: DriverBookingEmailInput = {
  bookingId: '',
  driverName: '',
  driverEmail: '',
  customerName: '',
  customerPhone: '',
  passengers: '',
  luggage: '',
  date: '',
  pickupTime: '',
  pickupLocation: '',
  pickupMapsUrl: '',
  dropoffLocation: '',
  dropoffMapsUrl: '',
  stops: '',
  flightInfo: '',
  vehicleType: '',
  serviceType: 'Transfer',
  duration: '',
  paymentMode: 'paid_online',
  cashAmountAed: '',
  driverPayment: '',
  specialRequests: '',
  driverNotes: '',
  dispatcherName: 'GMG Transport LLC',
  companyName: 'GMG Transport LLC',
  dispatcherPhone: '+971 50 272 8715',
  dispatcherEmail: 'gmgtpt2022@gmail.com',
  language: 'English',
};

export function DriverBookingEmailsCard({
  seed,
  activeTab,
  onTabChange,
  preloadPayload,
  apiFetch,
  flash,
  setError,
}: DriverBookingEmailsCardProps) {
  const [form, setForm] = useState<DriverBookingEmailInput>(() => ({
    ...EMPTY_FORM,
    ...seed,
    dispatcherName: sanitizeDispatcherName(seed.dispatcherName, 'GMG Transport LLC'),
  }));
  const [lastPreloadVersion, setLastPreloadVersion] = useState<number>(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (preloadPayload && preloadPayload.version !== lastPreloadVersion) {
    setLastPreloadVersion(preloadPayload.version);
    setForm((prev) => ({
      ...EMPTY_FORM,
      companyName: prev.companyName || EMPTY_FORM.companyName,
      dispatcherPhone: prev.dispatcherPhone || EMPTY_FORM.dispatcherPhone,
      dispatcherEmail: prev.dispatcherEmail || EMPTY_FORM.dispatcherEmail,
      language: prev.language || 'English',
      ...preloadPayload.data,
      dispatcherName: sanitizeDispatcherName(
        preloadPayload.data.dispatcherName ?? prev.dispatcherName,
        'GMG Transport LLC'
      ),
    }));
    setSendFeedback(null);
  }

  const email1 = useMemo(() => buildBookingAssignmentEmail(form), [form]);
  const email2 = useMemo(() => buildBookingConfirmedFollowUpEmail(form), [form]);
  const activeEmail = activeTab === 'assignment' ? email1 : email2;

  const mailtoHref = useMemo(
    () =>
      buildMailtoHref({
        to: form.driverEmail,
        subject: activeEmail.subject,
        body: activeEmail.text,
      }),
    [form.driverEmail, activeEmail.subject, activeEmail.text]
  );

  const updateField = <K extends keyof DriverBookingEmailInput>(
    key: K,
    value: DriverBookingEmailInput[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleLoadFromDispatchForm = () => {
    setForm((prev) => ({
      ...prev,
      bookingId: seed.bookingId ?? prev.bookingId,
      driverName: seed.driverName ?? prev.driverName,
      driverEmail: seed.driverEmail ?? prev.driverEmail,
      customerName: seed.customerName ?? prev.customerName,
      customerPhone: seed.customerPhone ?? prev.customerPhone,
      date: seed.date ?? prev.date,
      pickupTime: seed.pickupTime ?? prev.pickupTime,
      pickupLocation: seed.pickupLocation ?? prev.pickupLocation,
      dropoffLocation: seed.dropoffLocation ?? prev.dropoffLocation,
      vehicleType: seed.vehicleType ?? prev.vehicleType,
      dispatcherName: sanitizeDispatcherName(seed.dispatcherName ?? prev.dispatcherName, 'GMG Transport LLC'),
      dispatcherPhone: seed.dispatcherPhone || prev.dispatcherPhone,
    }));
    flash('Loaded current booking & driver details into the email composer.');
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setError('Unable to copy to clipboard.');
    }
  };

  const handleSendServerEmail = async () => {
    const to = (form.driverEmail || '').trim();
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      setError('Enter a valid driver email address before sending.');
      return;
    }
    setError(null);
    setSendFeedback(null);
    setSending(true);
    try {
      const res = await apiFetch('/api/admin/dispatch/send-driver-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          template: activeTab,
          to,
          booking: form,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        const msg = data?.error || 'Could not send email.';
        setSendFeedback({ ok: false, text: msg });
        setError(msg);
        return;
      }
      if (data?.sent) {
        const label = activeTab === 'assignment' ? 'Booking Assignment' : 'Confirmation Reminder';
        setSendFeedback({ ok: true, text: `${label} email sent to ${to}.` });
        flash(`${label} email sent to ${to}.`);
      } else {
        const failureReason =
          data?.reason ||
          'Email transport is not configured on the server. Set RESEND_API_KEY and EMAIL_FROM in Render Environment settings.';
        setSendFeedback({
          ok: false,
          text: `${failureReason} You can still use "Copy Subject & Body" or "Open in Mail App" below.`,
        });
        setError(failureReason);
      }
    } catch (err: any) {
      const msg = err?.message || 'Failed to send driver email.';
      setSendFeedback({
        ok: false,
        text: `${msg} You can still use "Copy Subject & Body" or "Open in Mail App" below.`,
      });
      setError(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      id="driver-booking-emails"
      className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h3 className="font-display font-bold text-base text-[#10243A] flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#D6A83E]" />
            Driver Booking Assignment &amp; Follow-Up Emails
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Generate, copy, or send both UAE dispatch emails (blank fields are skipped
            automatically; date, pickup time, pickup location, and cash to collect are highlighted).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadFromDispatchForm}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#D6A83E]" />
            Load from Dispatch Form
          </button>

          <select
            value={form.language || 'English'}
            onChange={(e) => updateField('language', e.target.value as DriverEmailLanguage)}
            aria-label="Email language"
            className="px-3 py-1.5 border border-slate-300 rounded text-xs bg-white font-semibold text-[#10243A]"
          >
            {DRIVER_EMAIL_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Email Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            onTabChange('assignment');
            setSendFeedback(null);
          }}
          className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'assignment'
              ? 'bg-[#10243A] text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Email 1: Booking Assignment (Send Now)
        </button>
        <button
          type="button"
          onClick={() => {
            onTabChange('confirmed');
            setSendFeedback(null);
          }}
          className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'confirmed'
              ? 'bg-[#10243A] text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Email 2: Reminder After Confirmation
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Form Inputs */}
        <div className="xl:col-span-6 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Booking ID</label>
              <input
                type="text"
                value={form.bookingId}
                onChange={(e) => updateField('bookingId', e.target.value)}
                placeholder="e.g. GMG-2026-104"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Driver Name</label>
              <input
                type="text"
                value={form.driverName}
                onChange={(e) => updateField('driverName', e.target.value)}
                placeholder="Driver full name"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Driver Email</label>
              <input
                type="email"
                value={form.driverEmail || ''}
                onChange={(e) => updateField('driverEmail', e.target.value)}
                placeholder="driver@email.com"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Date *</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => updateField('date', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Pickup Time *</label>
              <input
                type="text"
                value={form.pickupTime}
                onChange={(e) => updateField('pickupTime', e.target.value)}
                placeholder="e.g. 09:30 AM"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Pickup Location</label>
              <input
                type="text"
                value={form.pickupLocation}
                onChange={(e) => updateField('pickupLocation', e.target.value)}
                placeholder="e.g. Jebel Ali Port / DXB T3"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">
                Pickup Google Maps Link
              </label>
              <input
                type="url"
                value={form.pickupMapsUrl || ''}
                onChange={(e) => updateField('pickupMapsUrl', e.target.value)}
                placeholder="https://maps.google.com/..."
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Drop-off Location</label>
              <input
                type="text"
                value={form.dropoffLocation || ''}
                onChange={(e) => updateField('dropoffLocation', e.target.value)}
                placeholder="e.g. Business Bay, Dubai"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">
                Drop-off Google Maps Link
              </label>
              <input
                type="url"
                value={form.dropoffMapsUrl || ''}
                onChange={(e) => updateField('dropoffMapsUrl', e.target.value)}
                placeholder="https://maps.google.com/..."
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Customer Name</label>
              <input
                type="text"
                value={form.customerName || ''}
                onChange={(e) => updateField('customerName', e.target.value)}
                placeholder="Customer name"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">
                Customer Phone / WhatsApp
              </label>
              <input
                type="text"
                value={form.customerPhone || ''}
                onChange={(e) => updateField('customerPhone', e.target.value)}
                placeholder="+971 5x xxx xxxx"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Passengers</label>
              <input
                type="text"
                value={form.passengers || ''}
                onChange={(e) => updateField('passengers', e.target.value)}
                placeholder="e.g. 3"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Luggage</label>
              <input
                type="text"
                value={form.luggage || ''}
                onChange={(e) => updateField('luggage', e.target.value)}
                placeholder="e.g. 2 large"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Service Type</label>
              <select
                value={form.serviceType || 'Transfer'}
                onChange={(e) => updateField('serviceType', e.target.value)}
                className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
              >
                <option value="Transfer">Transfer</option>
                <option value="Hourly">Hourly</option>
                <option value="Full Day">Full Day</option>
                <option value="Tour">Tour</option>
                <option value="Container Delivery">Container Delivery</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Duration</label>
              <input
                type="text"
                value={form.duration || ''}
                onChange={(e) => updateField('duration', e.target.value)}
                placeholder="If hourly"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Stops / Extra Pickups</label>
              <input
                type="text"
                value={form.stops || ''}
                onChange={(e) => updateField('stops', e.target.value)}
                placeholder="Optional"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Flight / Terminal</label>
              <input
                type="text"
                value={form.flightInfo || ''}
                onChange={(e) => updateField('flightInfo', e.target.value)}
                placeholder="e.g. EK204 / T3"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Vehicle Assigned</label>
              <input
                type="text"
                value={form.vehicleType || ''}
                onChange={(e) => updateField('vehicleType', e.target.value)}
                placeholder="e.g. Yukon / 40ft Truck"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Payment</label>
              <select
                value={form.paymentMode || 'paid_online'}
                onChange={(e) => updateField('paymentMode', e.target.value as PaymentMode)}
                className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
              >
                <option value="paid_online">Paid online</option>
                <option value="cash_on_delivery">Cash on delivery</option>
                <option value="custom">Leave blank / Custom</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">
                Cash to Collect (AED)
              </label>
              <input
                type="text"
                value={form.cashAmountAed || ''}
                onChange={(e) => updateField('cashAmountAed', e.target.value)}
                placeholder="e.g. 350"
                disabled={form.paymentMode !== 'cash_on_delivery'}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">
                Driver Payment / Comm.
              </label>
              <input
                type="text"
                value={form.driverPayment || ''}
                onChange={(e) => updateField('driverPayment', e.target.value)}
                placeholder="e.g. AED 180"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Special Requests</label>
              <input
                type="text"
                value={form.specialRequests || ''}
                onChange={(e) => updateField('specialRequests', e.target.value)}
                placeholder="Child seat, name board, wheelchair..."
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">Notes for Driver</label>
              <input
                type="text"
                value={form.driverNotes || ''}
                onChange={(e) => updateField('driverNotes', e.target.value)}
                placeholder="Any extra instructions"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-slate-200">
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">
                Your Name (Dispatcher)
              </label>
              <input
                type="text"
                value={form.dispatcherName || ''}
                onChange={(e) => updateField('dispatcherName', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
              />
            </div>
            <div>
              <label className="block font-semibold text-[#10243A] mb-1">
                Emergency / Dispatch Phone
              </label>
              <input
                type="text"
                value={form.dispatcherPhone || ''}
                onChange={(e) => updateField('dispatcherPhone', e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
              />
            </div>
          </div>
        </div>

        {/* Live Preview & Actions */}
        <div className="xl:col-span-6 flex flex-col gap-3">
          <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-3 text-xs space-y-1">
            <p>
              <strong>To:</strong> {form.driverEmail || '—'}
            </p>
            <p>
              <strong>Subject:</strong> {activeEmail.subject}
            </p>
          </div>

          <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 bg-[#F8FAFC] border border-slate-200 rounded-md p-3.5 flex-1 min-h-[280px] max-h-[420px] overflow-y-auto leading-relaxed">
            {activeEmail.text}
          </pre>

          {sendFeedback && (
            <div
              className={`p-2.5 rounded-md text-xs border flex items-start gap-2 ${
                sendFeedback.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {sendFeedback.ok && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
              <span>{sendFeedback.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleSendServerEmail()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#10243A] text-white rounded text-xs font-semibold hover:bg-[#193555] disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#D6A83E]" />
              {sending
                ? 'Sending...'
                : activeTab === 'assignment'
                ? 'Send Assignment Email'
                : 'Send Follow-Up Email'}
            </button>

            <button
              type="button"
              onClick={() =>
                void handleCopy(
                  activeTab,
                  `Subject: ${activeEmail.subject}\n\n${activeEmail.text}`
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              {copiedKey === activeTab ? 'Copied' : 'Copy Subject & Body'}
            </button>

            <a
              href={mailtoHref}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#D6A83E] bg-[#FEF9EC] text-[#10243A] rounded text-xs font-semibold hover:bg-[#FDEFC7]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open in Mail App
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
