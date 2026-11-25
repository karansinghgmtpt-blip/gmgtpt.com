import React, { useCallback, useEffect, useState } from 'react';
import { Download, LogOut, Plus, Truck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { downloadInvoicePdf, downloadQuotationPdf } from '../lib/pdf';
import type { BookingRecord, InvoiceRecord, QuotationRecord, TripRecord } from '../types';

export function CustomerDashboard({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, token, logout, apiFetch } = useAuth();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'bookings' | 'trips' | 'quotations' | 'invoices'>('bookings');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/customer/dashboard');
      if (res.ok) {
        const data = await res.json();
        setBookings(data.bookings || []);
        setQuotations(data.quotations || []);
        setInvoices(data.invoices || []);
        setTrips(data.trips || []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (!user) {
      onNavigate('/login');
      return;
    }
    void loadData();
  }, [user, loadData, onNavigate]);

  const respondQuote = async (id: number, status: 'Accepted' | 'Rejected') => {
    await apiFetch(`/api/customer/quotations/${id}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    await loadData();
  };

  const viewAuthorizedFile = async (folder: 'bookings' | 'pod', filename: string) => {
    const res = await fetch(`/api/uploads/${folder}/${encodeURIComponent(filename)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  if (!user) return null;

  return (
    <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)] py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              Customer Portal
            </p>
            <h1 className="font-display font-bold text-2xl text-[#10243A]">
              Welcome, {user.name}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">{user.email}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/book')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Booking Request
            </button>
            <button
              type="button"
              onClick={() => {
                void logout();
                onNavigate('/');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-xs font-semibold text-slate-700 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        <div className="inline-flex flex-wrap gap-1 p-1 bg-white border border-slate-200 rounded-lg">
          {[
            { id: 'bookings', label: `Bookings (${bookings.length})` },
            { id: 'trips', label: `Active & Past Trips (${trips.length})` },
            { id: 'quotations', label: `Quotations (${quotations.length})` },
            { id: 'invoices', label: `Invoices (${invoices.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                tab === t.id ? 'bg-[#10243A] text-white' : 'text-slate-600 hover:text-[#10243A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-sm text-slate-500">
            Loading your logistics records...
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            {tab === 'bookings' && (
              <div className="overflow-x-auto">
                {bookings.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <Truck className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm text-slate-600">No truck booking requests found yet.</p>
                    <button
                      type="button"
                      onClick={() => onNavigate('/book')}
                      className="px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                    >
                      Book Your First Truck
                    </button>
                  </div>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F2F5F8] text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Reference</th>
                        <th className="py-3 px-4 font-semibold">Route</th>
                        <th className="py-3 px-4 font-semibold">Equipment</th>
                        <th className="py-3 px-4 font-semibold">Loading Date</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold">Doc</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {bookings.map((b) => (
                        <tr key={b.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono font-semibold text-[#10243A]">
                            {b.bookingRef}
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {b.pickupLocation} → {b.deliveryLocation}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {b.containerSize} · {b.truckType}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums">{b.loadingDate}</td>
                          <td className="py-3 px-4 font-semibold text-[#10243A]">{b.status}</td>
                          <td className="py-3 px-4">
                            {b.documentPath ? (
                              <button
                                type="button"
                                onClick={() => void viewAuthorizedFile('bookings', b.documentPath!)}
                                className="text-[#10243A] underline cursor-pointer"
                              >
                                Download
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {tab === 'trips' && (
              <div className="p-6 space-y-4">
                {trips.length === 0 ? (
                  <p className="text-sm text-slate-500">No dispatched trips linked to your bookings yet.</p>
                ) : (
                  trips.map((t) => (
                    <div
                      key={t.id}
                      className="p-4 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 text-xs">
                        <p className="font-mono font-bold text-[#10243A]">
                          {t.tripRef} · {t.status}
                        </p>
                        <p className="text-slate-700">
                          {t.pickupLocation} → {t.deliveryLocation}
                        </p>
                        <p className="text-slate-500">
                          Container: {t.containerSize} {t.containerNumber ? `(${t.containerNumber})` : ''} · Scheduled: {t.scheduledDate}
                        </p>
                        {t.podNotes && <p className="text-emerald-700">POD Note: {t.podNotes}</p>}
                      </div>
                      {t.podPhotoPath && (
                        <button
                          type="button"
                          onClick={() => void viewAuthorizedFile('pod', t.podPhotoPath!)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-[#10243A] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          POD Photo
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'quotations' && (
              <div className="p-6 space-y-4">
                {quotations.length === 0 ? (
                  <p className="text-sm text-slate-500">No quotations issued yet.</p>
                ) : (
                  quotations.map((q) => (
                    <div
                      key={q.id}
                      className="p-4 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 text-xs">
                        <p className="font-mono font-bold text-[#10243A]">
                          {q.quoteNumber} · {q.status}
                        </p>
                        <p className="text-slate-700">{q.serviceDescription}</p>
                        <p className="text-slate-500">
                          {q.pickupLocation} → {q.deliveryLocation}
                        </p>
                        <p className="font-mono font-semibold text-[#10243A] tabular-nums">
                          Total: AED {q.totalAmountAed.toFixed(2)} (incl. VAT AED {q.vatAmountAed.toFixed(2)})
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => downloadQuotationPdf(q)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-[#10243A] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          PDF
                        </button>
                        {q.status === 'Sent' && (
                          <>
                            <button
                              type="button"
                              onClick={() => void respondQuote(q.id, 'Accepted')}
                              className="px-3 py-1.5 bg-emerald-700 text-white rounded text-xs font-semibold cursor-pointer"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => void respondQuote(q.id, 'Rejected')}
                              className="px-3 py-1.5 bg-rose-700 text-white rounded text-xs font-semibold cursor-pointer"
                            >
                              Decline
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {tab === 'invoices' && (
              <div className="p-6 space-y-4">
                {invoices.length === 0 ? (
                  <p className="text-sm text-slate-500">No invoices available yet.</p>
                ) : (
                  invoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-4 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 text-xs">
                        <p className="font-mono font-bold text-[#10243A]">
                          {inv.invoiceNumber} · {inv.status}
                        </p>
                        <p className="text-slate-700">{inv.serviceDescription}</p>
                        <p className="font-mono tabular-nums text-[#10243A]">
                          Total: AED {inv.totalAmountAed.toFixed(2)} · Paid: AED {inv.paidAmountAed.toFixed(2)} · Due: {inv.dueDate}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadInvoicePdf(inv)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-[#10243A] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download PDF
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
