import React, { useCallback, useEffect, useState } from 'react';
import { Download, KeyRound, LogOut, Plus, Truck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { safeParseJson } from '../lib/http';
import { downloadInvoicePdf, downloadQuotationPdf } from '../lib/pdf';
import { ForbiddenPage } from './ForbiddenPage';
import { SecurityCredentialsPanel } from '../components/SecurityCredentialsPanel';
import { CustomerDocumentCenter } from '../components/CustomerDocumentCenter';
import type { BookingRecord, InvoiceRecord, QuotationRecord, TripRecord } from '../types';

export function CustomerDashboard({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, loading: authLoading, logout, apiFetch, updateUserState } = useAuth();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [documentsCount, setDocumentsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<
    'bookings' | 'trips' | 'quotations' | 'invoices' | 'documents' | 'profile' | 'security'
  >('bookings');

  // Profile form state
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileCompany, setProfileCompany] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, profRes, docsRes] = await Promise.all([
        apiFetch('/api/customer/dashboard'),
        apiFetch('/api/customer/profile'),
        apiFetch('/api/customer/documents'),
      ]);
      if (dashRes.ok) {
        const data = await safeParseJson(dashRes);
        setBookings(data.bookings || []);
        setQuotations(data.quotations || []);
        setInvoices(data.invoices || []);
        setTrips(data.trips || []);
      }
      if (profRes.ok) {
        const pData = await safeParseJson(profRes);
        const p = pData.profile;
        if (p) {
          setProfileName(p.name || '');
          setProfilePhone(p.phone || '');
          setProfileCompany(p.companyName || '');
        }
      }
      if (docsRes.ok) {
        const dData = await safeParseJson(docsRes);
        setDocumentsCount(Array.isArray(dData.documents) ? dData.documents.length : 0);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      onNavigate('/customer/login');
      return;
    }
    if (user.role !== 'customer') return;
    setProfileName(user.name || '');
    setProfilePhone(user.phone || '');
    setProfileCompany(user.companyName || '');
    void loadData();
  }, [authLoading, user, loadData, onNavigate]);

  const respondQuote = async (id: number, status: 'Accepted' | 'Rejected') => {
    await apiFetch(`/api/customer/quotations/${id}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    await loadData();
  };

  const viewAuthorizedFile = async (folder: 'bookings' | 'pod', filename: string) => {
    const res = await apiFetch(`/api/uploads/${folder}/${encodeURIComponent(filename)}`);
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

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileMessage(null);
    setProfileSaving(true);
    try {
      const res = await apiFetch('/api/customer/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profileName,
          phone: profilePhone,
          companyName: profileCompany,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to update profile.');
      if (data.user) updateUserState(data.user);
      setProfileMessage(data.message || 'Profile updated successfully.');
    } catch (err: any) {
      setProfileError(err.message);
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwMessage(null);
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    setPwSaving(true);
    try {
      const res = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to change password.');
      setPwMessage(data.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPwError(err.message);
    } finally {
      setPwSaving(false);
    }
  };

  if (authLoading) {
    return (
      <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)] flex items-center justify-center text-sm text-slate-600">
        Verifying customer session...
      </div>
    );
  }
  if (!user) return null;
  if (user.role !== 'customer') {
    return <ForbiddenPage requiredRole="customer" onNavigate={onNavigate} />;
  }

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
            <p className="text-xs text-slate-500 mt-0.5">
              {user.email}
              {user.companyName ? ` · ${user.companyName}` : ''}
              {user.phone ? ` · ${user.phone}` : ''}
            </p>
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
              onClick={async () => {
                await logout();
                onNavigate('/customer/login');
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
            { id: 'documents', label: `Document Center (${documentsCount})` },
            { id: 'profile', label: 'My Profile' },
            { id: 'security', label: 'Change Password' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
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
                  <p className="text-sm text-slate-500">
                    No dispatched trips linked to your bookings yet.
                  </p>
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
                          Container: {t.containerSize}{' '}
                          {t.containerNumber ? `(${t.containerNumber})` : ''} · Scheduled:{' '}
                          {t.scheduledDate}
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
                          Total: AED {q.totalAmountAed.toFixed(2)} (incl. VAT AED{' '}
                          {q.vatAmountAed.toFixed(2)})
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
                          Total: AED {inv.totalAmountAed.toFixed(2)} · Paid: AED{' '}
                          {inv.paidAmountAed.toFixed(2)} · Due: {inv.dueDate}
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

            {tab === 'documents' && (
              <CustomerDocumentCenter
                bookings={bookings}
                trips={trips}
                invoices={invoices}
                onDownloadAuthorizedFile={viewAuthorizedFile}
                onCountChange={setDocumentsCount}
              />
            )}

            {tab === 'profile' && (
              <form onSubmit={handleSaveProfile} className="p-6 max-w-xl space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                  <User className="w-4 h-4 text-[#D6A83E]" />
                  <h2 className="font-display font-bold text-base text-[#10243A]">
                    My Customer Profile
                  </h2>
                </div>

                {profileMessage && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md">
                    {profileMessage}
                  </div>
                )}
                {profileError && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
                    {profileError}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1">
                    Email Address (Read-only)
                  </label>
                  <input
                    type="email"
                    disabled
                    value={user.email}
                    className="w-full px-3 py-2 text-sm border border-slate-200 bg-slate-50 text-slate-500 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1">
                    Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1">
                    Company Name
                  </label>
                  <input
                    type="text"
                    value={profileCompany}
                    onChange={(e) => setProfileCompany(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                >
                  {profileSaving ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </form>
            )}

            {tab === 'security' && (
              <div className="p-6 space-y-6">
                <form onSubmit={handleChangePassword} className="max-w-xl space-y-4">
                  <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                    <KeyRound className="w-4 h-4 text-[#D6A83E]" />
                    <h2 className="font-display font-bold text-base text-[#10243A]">
                      Change Account Password
                    </h2>
                  </div>

                  {pwMessage && (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md">
                      {pwMessage}
                    </div>
                  )}
                  {pwError && (
                    <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
                      {pwError}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1">
                      Current Password
                    </label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password (leave blank if Google-only account)"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1">
                      New Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 8 chars, uppercase, lowercase, number"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#10243A] mb-1">
                      Confirm New Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={pwSaving}
                    className="px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                  >
                    {pwSaving ? 'Updating...' : 'Update Password'}
                  </button>
                </form>

                <div className="border-t border-slate-200 pt-6 max-w-2xl">
                  <SecurityCredentialsPanel showTotp={false} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
