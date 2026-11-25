import React from 'react';
import { ArrowRight } from 'lucide-react';
import { TrackMyBooking } from '../components/TrackMyBooking';

export function TrackBookingPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const params = new URLSearchParams(window.location.search);
  const initialRef = params.get('ref') || '';

  return (
    <div className="bg-white">
      <section className="bg-[#10243A] text-white py-14">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
            Live Shipment Tracking
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl">
            Track Your GMG Transport Booking
          </h1>
          <p className="text-slate-300 text-sm sm:text-base max-w-2xl">
            Check booking review status and assigned driver milestones across Jebel Ali, Dubai, Abu
            Dhabi, KIZAD, and all UAE corridors using your booking reference.
          </p>
        </div>
      </section>

      <section className="py-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <TrackMyBooking initialRef={initialRef} autoLookup={Boolean(initialRef)} onNavigate={onNavigate} />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-slate-200 text-sm">
            <div className="space-y-1.5">
              <h3 className="font-display font-semibold text-[#10243A]">
                01. Request & Dispatch Review
              </h3>
              <p className="text-slate-600 text-xs leading-relaxed">
                Submitted truck requests begin in Pending Review until our operations team verifies
                fleet availability and confirms your slot.
              </p>
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display font-semibold text-[#10243A]">
                02. Driver & Container Milestones
              </h3>
              <p className="text-slate-600 text-xs leading-relaxed">
                Once dispatched, milestones update sequentially from Assigned through Reached
                Pickup, Loaded, In Transit, and Delivered.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="font-display font-semibold text-[#10243A]">
                03. Documents & Invoices
              </h3>
              <p className="text-slate-600 text-xs leading-relaxed">
                Registered customers can sign in to download attached Delivery Orders, Proof of
                Delivery photos, and VAT invoices.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/login')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#10243A] hover:text-[#D6A83E] cursor-pointer"
              >
                Open Customer Portal
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
