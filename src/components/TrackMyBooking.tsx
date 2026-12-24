import React, { useEffect, useState } from 'react';
import { ArrowRight, Bell, Check, CheckCircle2, Clock, Mail, MapPin, Search, Truck } from 'lucide-react';
import { fetchJsonWithRetry } from '../lib/http';
import { displayLocationName } from '../lib/quoteValidation';

interface TrackBookingPayload {
  booking: {
    bookingRef: string;
    pickupLocation: string;
    pickupLocationName?: string | null;
    deliveryLocation: string;
    deliveryLocationName?: string | null;
    containerSize: string;
    truckType: string;
    loadingDate: string;
    status: string;
    createdAt: string;
  };
  trip: {
    tripRef: string;
    status: string;
    scheduledDate: string;
    containerNumber: string | null;
    updatedAt: string;
    deliveredAt: string | null;
  } | null;
  smtpConfigured?: boolean;
}

const TRIP_STEPS = [
  'Assigned',
  'Reached Pickup',
  'Loaded',
  'In Transit',
  'Delivered',
] as const;

function getBookingStatusNote(status: string): string {
  switch ((status || '').toLowerCase()) {
    case 'pending':
    case 'pending review':
      return 'Request received by GMG TRANSPORT LLC dispatch. Awaiting fleet allocation and booking confirmation.';
    case 'quoted':
      return 'Rate quotation issued for this transport request. Awaiting customer approval and confirmation.';
    case 'accepted':
    case 'confirmed':
      return 'Booking accepted and confirmed by dispatch. Truck and driver assignment will appear below once scheduled.';
    case 'dispatched':
      return 'Truck and driver have been dispatched. Live trip milestones are shown below.';
    case 'completed':
      return 'Transport completed and delivery confirmed.';
    case 'rejected':
      return 'This booking request was declined by dispatch.';
    case 'cancelled':
      return 'This booking request has been cancelled.';
    default:
      return 'Booking status is currently updated by GMG TRANSPORT LLC operations.';
  }
}

export function TrackMyBooking({
  compact = false,
  initialRef = '',
  autoLookup = false,
  onNavigate,
}: {
  compact?: boolean;
  initialRef?: string;
  autoLookup?: boolean;
  onNavigate?: (path: string) => void;
}) {
  const [bookingRef, setBookingRef] = useState(initialRef);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrackBookingPayload | null>(null);

  const [alertsOptIn, setAlertsOptIn] = useState(false);
  const [alertEmail, setAlertEmail] = useState('');
  const [alertSubmitting, setAlertSubmitting] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [alertSuccess, setAlertSuccess] = useState<string | null>(null);

  const lookupReference = async (refToCheck: string) => {
    const normalized = refToCheck.trim().toUpperCase();
    if (!normalized) {
      setError('Please enter your booking reference number.');
      return;
    }
    setError(null);
    setResult(null);
    setAlertError(null);
    setAlertSuccess(null);
    setAlertsOptIn(false);
    setLoading(true);
    try {
      const { res, data } = await fetchJsonWithRetry(
        `/api/bookings/track?ref=${encodeURIComponent(normalized)}`
      );
      if (!res.ok) {
        throw new Error(data.error || 'Booking reference not found.');
      }
      setResult(data as TrackBookingPayload);
    } catch (err: any) {
      setError(err.message || 'Unable to check booking status right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialRef) {
      setBookingRef(initialRef);
      if (autoLookup) {
        void lookupReference(initialRef);
      }
    }
  }, [initialRef, autoLookup]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void lookupReference(bookingRef);
  };

  const handleSubscribeAlerts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!result) return;
    setAlertError(null);
    setAlertSuccess(null);
    setAlertSubmitting(true);
    try {
      const { res, data } = await fetchJsonWithRetry('/api/bookings/track/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingRef: result.booking.bookingRef,
          email: alertEmail.trim(),
        }),
      });
      if (!res.ok) {
        throw new Error(data.error || 'Unable to enable email updates.');
      }
      setAlertSuccess(
        data.message || 'Automatic email status updates enabled for this booking.'
      );
    } catch (err: any) {
      setAlertError(err.message || 'Unable to enable email updates right now.');
    } finally {
      setAlertSubmitting(false);
    }
  };

  const activeTripIndex = result?.trip
    ? TRIP_STEPS.indexOf(result.trip.status as (typeof TRIP_STEPS)[number])
    : -1;

  return (
    <div
      className={`border border-slate-200 rounded-lg bg-[#F2F5F8] ${
        compact ? 'p-6 space-y-5' : 'p-6 sm:p-8 lg:p-10 space-y-6'
      }`}
    >
      <div
        className={
          compact
            ? 'flex flex-col gap-4 min-w-0'
            : 'flex flex-col lg:flex-row lg:items-end justify-between gap-6'
        }
      >
        <div className={compact ? 'space-y-1.5 min-w-0' : 'space-y-1.5 max-w-xl'}>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#10243A]/70">
            <Search className="w-3.5 h-3.5 text-[#D6A83E] shrink-0" />
            <span>Shipment & Dispatch Lookup</span>
          </div>
          <h2
            className={`font-display font-bold text-[#10243A] tracking-tight ${
              compact ? 'text-xl' : 'text-2xl sm:text-3xl'
            }`}
          >
            Track My Booking
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Enter your GMG booking reference number to view your booking review status and live
            trip milestones without signing in.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className={
            compact
              ? 'flex flex-col gap-2.5 w-full min-w-0'
              : 'flex flex-col sm:flex-row gap-2.5 w-full lg:w-auto lg:min-w-[440px]'
          }
        >
          <label htmlFor={compact ? 'track-ref-compact' : 'track-ref-main'} className="sr-only">
            Booking Reference Number
          </label>
          <input
            id={compact ? 'track-ref-compact' : 'track-ref-main'}
            type="text"
            required
            value={bookingRef}
            onChange={(e) => setBookingRef(e.target.value.toUpperCase())}
            placeholder="e.g. GMG-BK-2026-1234"
            className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 text-sm font-mono tabular-nums uppercase border border-slate-300 rounded-md bg-white text-[#10243A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#D6A83E]"
          />
          <button
            type="submit"
            disabled={loading}
            className={`min-h-[44px] px-5 py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center justify-center gap-2 ${
              compact ? 'w-full' : ''
            }`}
          >
            <Search className="w-4 h-4 text-[#D6A83E]" />
            {loading ? 'Checking...' : 'Track Booking'}
          </button>
        </form>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 bg-white border border-rose-200 rounded-md text-sm text-rose-800"
        >
          {error}
        </div>
      )}

      {result && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          {/* Booking Header Metadata (unboxed typography, zero-pill) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <p className="text-xs text-slate-500">Booking Reference</p>
              <p className="font-mono font-bold text-lg text-[#10243A] tabular-nums">
                {result.booking.bookingRef}
              </p>
            </div>
            <div className="sm:text-right">
              <p className="text-xs text-slate-500">Current Booking Status</p>
              <p className="font-display font-bold text-base text-[#10243A]">
                {result.booking.status}
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            {getBookingStatusNote(result.booking.status)}
          </p>

          {/* Route & Equipment Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1 text-sm">
            <div>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#D6A83E]" />
                Route Corridor
              </p>
              <p className="font-medium text-[#10243A] mt-1">
                {displayLocationName(
                  result.booking.pickupLocationName,
                  result.booking.pickupLocation
                )}
                <span className="text-slate-400 mx-1.5">→</span>
                {displayLocationName(
                  result.booking.deliveryLocationName,
                  result.booking.deliveryLocation
                )}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#D6A83E]" />
                Container & Truck Type
              </p>
              <p className="font-medium text-[#10243A] mt-1">
                {result.booking.containerSize} · {result.booking.truckType}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#D6A83E]" />
                Requested Loading Date
              </p>
              <p className="font-medium text-[#10243A] mt-1 font-mono tabular-nums">
                {result.booking.loadingDate}
              </p>
            </div>
          </div>

          {/* Live Trip Milestone Stepper */}
          <div className="pt-5 border-t border-slate-200 space-y-4">
            {result.trip ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Assigned Trip:{' '}
                    <strong className="font-mono text-[#10243A] tabular-nums">
                      {result.trip.tripRef}
                    </strong>
                    {result.trip.containerNumber ? (
                      <>
                        {' '}
                        · Container{' '}
                        <strong className="font-mono text-[#10243A]">
                          {result.trip.containerNumber}
                        </strong>
                      </>
                    ) : null}
                  </span>
                  <span className="tabular-nums">
                    Updated {new Date(result.trip.updatedAt).toLocaleString()}
                  </span>
                </div>

                <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  {TRIP_STEPS.map((step, idx) => {
                    const isCompleted = activeTripIndex > idx;
                    const isCurrent = activeTripIndex === idx;
                    return (
                      <li
                        key={step}
                        className={`p-3 rounded-md border transition-colors ${
                          isCurrent
                            ? 'bg-[#10243A] text-white border-[#10243A]'
                            : isCompleted
                            ? 'bg-[#F2F5F8] text-[#10243A] border-slate-300'
                            : 'bg-white text-slate-400 border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1">
                          <span>0{idx + 1}</span>
                          {isCompleted && <Check className="w-3.5 h-3.5 text-[#D6A83E]" />}
                        </div>
                        <p className="text-xs font-semibold leading-snug">{step}</p>
                        <p
                          className={`text-[11px] mt-0.5 ${
                            isCurrent
                              ? 'text-[#D6A83E]'
                              : isCompleted
                              ? 'text-slate-600'
                              : 'text-slate-400'
                          }`}
                        >
                          {isCurrent ? 'Current stage' : isCompleted ? 'Completed' : 'Upcoming'}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              </>
            ) : (
              <div className="text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span>
                  No active truck trip has been dispatched for this reference yet. Once confirmed and
                  assigned, all 5 delivery milestones will update here automatically.
                </span>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('/contact')}
                    className="inline-flex items-center gap-1 font-semibold text-[#10243A] hover:text-[#D6A83E] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Contact Dispatch
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Automatic Email Status Updates Opt-In */}
          <div className="pt-5 border-t border-slate-200 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alertsOptIn}
                onChange={(e) => {
                  setAlertsOptIn(e.target.checked);
                  setAlertError(null);
                }}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#10243A] focus:ring-[#D6A83E] cursor-pointer"
              />
              <span className="space-y-0.5">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-[#10243A]">
                  <Bell className="w-3.5 h-3.5 text-[#D6A83E]" />
                  Receive automatic email status updates
                </span>
                <span className="block text-xs text-slate-600 leading-relaxed">
                  Get notified automatically when dispatch confirms your booking, assigns a truck,
                  or reaches pickup, loading, in-transit, and delivery milestones.
                </span>
              </span>
            </label>

            {alertsOptIn && (
              <div className="pt-1 space-y-3">
                {alertSuccess ? (
                  <div className="p-3.5 bg-[#F2F5F8] border border-slate-200 rounded-md flex items-start gap-2.5 text-xs text-[#10243A]">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-semibold">{alertSuccess}</p>
                      <p className="text-slate-600">
                        You can unsubscribe anytime using the link in any status email.
                      </p>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubscribeAlerts}
                    className={`flex flex-col ${
                      compact ? 'gap-2.5' : 'sm:flex-row sm:items-center gap-2.5'
                    }`}
                  >
                    <div className="relative flex-1">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3.5 pointer-events-none" />
                      <input
                        type="email"
                        required
                        value={alertEmail}
                        onChange={(e) => setAlertEmail(e.target.value)}
                        placeholder="Enter email for automatic updates"
                        className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-[#10243A] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#D6A83E]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={alertSubmitting}
                      className="min-h-[44px] px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {alertSubmitting ? 'Enabling...' : 'Enable Email Updates'}
                    </button>
                  </form>
                )}

                {alertError && (
                  <p role="alert" className="text-xs text-rose-700">
                    {alertError}
                  </p>
                )}

                {!result.smtpConfigured && !alertSuccess && (
                  <p className="text-[11px] text-slate-500">
                    Note: Outgoing SMTP mail credentials are not yet configured in server settings;
                    your alert preference will be stored and sent once SMTP is enabled.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
