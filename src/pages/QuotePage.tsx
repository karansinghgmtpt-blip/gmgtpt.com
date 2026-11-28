import React, { useState } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { fetchJsonWithRetry } from '../lib/http';
import { MapsRoutePicker, type RouteSelection } from '../components/MapsRoutePicker';
import { TurnstileWidget } from '../components/TurnstileWidget';

export function QuotePage({ initialService = '' }: { initialService?: string }) {
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [serviceType, setServiceType] = useState(
    initialService || '40ft Container Transportation'
  );
  const [containerSize, setContainerSize] = useState('40ft');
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
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [cfTurnstileToken, setCfTurnstileToken] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const { res, data } = await fetchJsonWithRetry('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enquiryType: 'Quote Request',
          name,
          companyName,
          email,
          phone,
          serviceType,
          pickupLocation: route.pickupLocation,
          deliveryLocation: route.deliveryLocation,
          containerSize,
          message:
            message +
            (route.estimatedDistanceKm
              ? `\n[Google Maps Route Distance: ${route.estimatedDistanceKm} km]`
              : ''),
          cfTurnstileToken,
        }),
      });
      if (!res.ok) throw new Error(data.error || 'Failed to submit quote request.');
      setSubmitted(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white">
      <section className="bg-[#10243A] text-white py-14">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
            Request a Quote
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl">
            UAE Container & Freight Rate Quotation
          </h1>
          <p className="text-slate-300 text-sm sm:text-base max-w-2xl">
            Share your pickup, delivery, and container requirements. Our operations team prepares
            AED quotations with applicable UAE VAT details.
          </p>
        </div>
      </section>

      <section className="py-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          {submitted ? (
            <div className="p-8 border border-emerald-200 bg-emerald-50 rounded-lg space-y-3">
              <div className="flex items-center gap-2 text-emerald-800 font-display font-bold text-xl">
                <CheckCircle2 className="w-6 h-6" />
                Quotation Request Received
              </div>
              <p className="text-sm text-emerald-900">
                Thank you, {name}. Your quotation request has been logged for our dispatch and
                pricing desk. We will respond to {email} shortly.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setMessage('');
                }}
                className="px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                Submit Another Quote Request
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6 bg-white"
            >
              {error && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                    Company Name
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Company LLC"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="logistics@company.ae"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                    Phone / WhatsApp Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+971 50 ..."
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                    Service Required *
                  </label>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                  >
                    {[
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
                  <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                    Container / Equipment Size *
                  </label>
                  <select
                    value={containerSize}
                    onChange={(e) => setContainerSize(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                  >
                    <option value="20ft">20ft Container</option>
                    <option value="40ft">40ft Container</option>
                    <option value="Flatbed">Flatbed / Open Cargo</option>
                  </select>
                </div>
              </div>

              <MapsRoutePicker value={route} onChange={setRoute} />

              <div>
                <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                  Cargo Weight, Volume & Schedule Notes *
                </label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe cargo weight, number of trips, port/gate requirements, and target dates..."
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                />
              </div>

              <TurnstileWidget onToken={setCfTurnstileToken} />

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] disabled:opacity-60 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Submitting Request...' : 'Submit Quote Request'}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
