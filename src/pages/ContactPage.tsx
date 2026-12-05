import React, { useState } from 'react';
import { CheckCircle2, Mail, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { fetchJsonWithRetry } from '../lib/http';
import { UAEHubsMap } from '../components/UAEHubsMap';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { SilkRibbon } from '../components/SilkRibbon';

export function ContactPage() {
  const { content, getWhatsAppUrl } = useSite();
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
          enquiryType: 'Contact Enquiry',
          name,
          companyName,
          email,
          phone,
          message,
          cfTurnstileToken,
        }),
      });
      if (!res.ok) throw new Error(data.error || 'Unable to send message.');
      setSubmitted(true);
    } catch (err: any) {
      setError(err.message);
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
            Contact Us
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl tracking-tight">
            Speak With Our UAE Logistics Desk
          </h1>
          <p className="text-slate-200 text-sm sm:text-base max-w-2xl leading-relaxed">
            Direct dispatch support for container haulage, port pickups, and commercial cargo across
            all seven Emirates.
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

            <UAEHubsMap heightClass="h-[280px]" />
          </div>

          <div className="lg:col-span-7">
            {submitted ? (
              <div className="p-8 border border-emerald-200 bg-emerald-50 rounded-lg space-y-3">
                <div className="flex items-center gap-2 text-emerald-900 font-display font-bold text-xl">
                  <CheckCircle2 className="w-5 h-5" />
                  Enquiry Sent
                </div>
                <p className="text-sm text-emerald-800">
                  Thank you for contacting GMG TRANSPORT LLC. Our operations team has been notified
                  and will reply to {email}.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setMessage('');
                  }}
                  className="px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                >
                  Send Another Message
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="border border-slate-200 rounded-lg p-6 sm:p-8 space-y-5"
              >
                <h2 className="font-display font-bold text-xl text-[#10243A]">Send a Message</h2>
                {error && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
                    {error}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                      Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                      Company
                    </label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                      Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                      Phone *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                    Message *
                  </label>
                  <textarea
                    required
                    rows={5}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="How can our UAE transport operations team assist your business?"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <TurnstileWidget onToken={setCfTurnstileToken} />
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Sending...' : 'Send Message'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
