import React, { useState } from 'react';
import { CheckCircle2, FileUp, Truck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { safeParseJson } from '../lib/http';
import { MapsRoutePicker, type RouteSelection } from '../components/MapsRoutePicker';
import { TrackMyBooking } from '../components/TrackMyBooking';

export function BookTruckPage() {
  const { user, apiFetch } = useAuth();
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [companyName, setCompanyName] = useState(user?.companyName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [containerSize, setContainerSize] = useState('40ft');
  const [truckType, setTruckType] = useState('40ft Container Truck');
  const [loadingDate, setLoadingDate] = useState('');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [documentFile, setDocumentFile] = useState<File | null>(null);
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
  const [confirmedRef, setConfirmedRef] = useState<string | null>(null);

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!route.pickupLocation || !route.deliveryLocation) {
      setError('Please enter both pickup and delivery locations.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('customerName', customerName);
      formData.append('companyName', companyName);
      formData.append('email', email);
      formData.append('phone', phone);
      formData.append('pickupLocation', route.pickupLocation);
      if (route.pickupLat !== null) formData.append('pickupLat', String(route.pickupLat));
      if (route.pickupLng !== null) formData.append('pickupLng', String(route.pickupLng));
      formData.append('deliveryLocation', route.deliveryLocation);
      if (route.deliveryLat !== null) formData.append('deliveryLat', String(route.deliveryLat));
      if (route.deliveryLng !== null) formData.append('deliveryLng', String(route.deliveryLng));
      if (route.estimatedDistanceKm !== null) {
        formData.append('estimatedDistanceKm', String(route.estimatedDistanceKm));
      }
      if (route.estimatedDurationMin !== null) {
        formData.append('estimatedDurationMin', String(route.estimatedDurationMin));
      }
      formData.append('containerSize', containerSize);
      formData.append('truckType', truckType);
      formData.append('loadingDate', loadingDate);
      formData.append('additionalInstructions', additionalInstructions);
      if (documentFile) formData.append('document', documentFile);

      const res = await apiFetch('/api/bookings', {
        method: 'POST',
        body: formData,
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Booking submission failed.');
      setConfirmedRef(data.booking.bookingRef);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white">
      <section className="bg-[#10243A] text-white py-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
            Online Truck Booking
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl">
            Book a Container or Flatbed Truck
          </h1>
          <p className="text-slate-300 text-sm sm:text-base max-w-2xl">
            Submit your dispatch request below. Requests receive a unique reference number and are
            reviewed by our operations team prior to truck confirmation.
          </p>
        </div>
      </section>

      <section className="py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8">
            {confirmedRef ? (
              <div className="p-8 border border-emerald-200 bg-emerald-50 rounded-lg space-y-4">
                <div className="flex items-center gap-2.5 text-emerald-900 font-display font-bold text-2xl">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700" />
                  Booking Request Submitted
                </div>
                <p className="text-sm text-emerald-900">
                  Your unique booking reference is{' '}
                  <span className="font-mono font-bold bg-white px-2 py-0.5 rounded border border-emerald-300">
                    {confirmedRef}
                  </span>
                </p>
                <p className="text-sm text-emerald-800 leading-relaxed">
                  <strong>Status: Pending Review.</strong> Please note that submitting this form logs
                  your transport request and notifies GMG TRANSPORT LLC dispatch. It is not a
                  confirmed truck allocation until reviewed and approved by our operations desk.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmedRef(null);
                    setAdditionalInstructions('');
                    setDocumentFile(null);
                  }}
                  className="px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                >
                  Submit Another Booking Request
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmitBooking}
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
                      Customer Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Full name"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                      Company Name *
                    </label>
                    <input
                      type="text"
                      required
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
                      placeholder="dispatch@company.ae"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                      Phone Number *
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
                </div>

                <MapsRoutePicker value={route} onChange={setRoute} />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                      Container Size *
                    </label>
                    <select
                      value={containerSize}
                      onChange={(e) => setContainerSize(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                    >
                      <option value="20ft">20ft Container</option>
                      <option value="40ft">40ft Container</option>
                      <option value="N/A (Flatbed)">N/A (Flatbed Cargo)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                      Truck Type *
                    </label>
                    <select
                      value={truckType}
                      onChange={(e) => setTruckType(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                    >
                      <option value="40ft Container Truck">40ft Container Truck</option>
                      <option value="20ft Container Truck">20ft Container Truck</option>
                      <option value="Flatbed Trailer">Flatbed Trailer</option>
                      <option value="Empty Container Chassis">Empty Container Chassis</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                      Loading Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={loadingDate}
                      onChange={(e) => setLoadingDate(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                    Additional Instructions
                  </label>
                  <textarea
                    rows={3}
                    value={additionalInstructions}
                    onChange={(e) => setAdditionalInstructions(e.target.value)}
                    placeholder="Delivery Order (DO) timing, gate pass notes, warehouse contact person, cargo weight..."
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:ring-2 focus:ring-[#D6A83E] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
                    Upload Documents (Delivery Order, Gate Pass, Packing List — PDF/JPG/PNG, max 10MB)
                  </label>
                  <label className="flex items-center gap-3 px-4 py-3 border border-dashed border-slate-300 rounded-md bg-[#F2F5F8] cursor-pointer hover:border-[#10243A]">
                    <FileUp className="w-4 h-4 text-[#10243A]" />
                    <span className="text-xs text-slate-700">
                      {documentFile ? documentFile.name : 'Choose file to attach (optional)'}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => setDocumentFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="p-3.5 bg-[#F2F5F8] border border-slate-200 rounded-md text-xs text-slate-600">
                  Submission creates a booking request in <strong>Pending Review</strong> status.
                  Truck dispatch is confirmed by GMG TRANSPORT LLC after fleet availability check.
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] disabled:opacity-60 cursor-pointer"
                >
                  <Truck className="w-4 h-4 text-[#D6A83E]" />
                  {submitting ? 'Submitting Booking Request...' : 'Submit Booking Request'}
                </button>
              </form>
            )}
          </div>

          {/* Right column: Public Booking Status Tracker */}
          <aside className="lg:col-span-4 space-y-6">
            <TrackMyBooking compact initialRef={confirmedRef || undefined} />
          </aside>
        </div>
      </section>
    </div>
  );
}
