import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  Download,
  KeyRound,
  LogOut,
  MapPin,
  Plus,
  Truck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { resolveApiUrl, safeParseJson } from '../lib/http';
import { downloadInvoicePdf, downloadQuotationPdf } from '../lib/pdf';
import { displayLocationName, formatDeliveryContactSummary } from '../lib/quoteValidation';
import {
  isPushNotificationSupported,
  registerCustomerPushToken,
  subscribeForegroundPush,
} from '../lib/pushNotifications';
import { ForbiddenPage } from './ForbiddenPage';
import { SecurityCredentialsPanel } from '../components/SecurityCredentialsPanel';
import { CustomerDocumentCenter } from '../components/CustomerDocumentCenter';
import type {
  BookingRecord,
  InvoiceRecord,
  NotificationRecord,
  QuotationRecord,
  TripRecord,
} from '../types';

export function CustomerDashboard({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, token, loading: authLoading, logout, apiFetch, setSession, updateUserState } =
    useAuth();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [notificationsList, setNotificationsList] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [toastNotification, setToastNotification] = useState<NotificationRecord | null>(null);
  const [pushStatusMsg, setPushStatusMsg] = useState<string | null>(null);
  const [pushRegistering, setPushRegistering] = useState(false);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [documentsCount, setDocumentsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<
    'bookings' | 'notifications' | 'trips' | 'quotations' | 'invoices' | 'documents' | 'profile' | 'security'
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
      const [dashRes, profRes, docsRes, notifRes] = await Promise.all([
        apiFetch('/api/customer/dashboard'),
        apiFetch('/api/customer/profile'),
        apiFetch('/api/customer/documents'),
        apiFetch('/api/notifications'),
      ]);
      let loadedBookings: BookingRecord[] = [];
      if (dashRes.ok) {
        const data = await safeParseJson(dashRes);
        loadedBookings = data.bookings || [];
        setBookings(loadedBookings);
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
      if (notifRes.ok) {
        const nData = await safeParseJson(notifRes);
        const rows: NotificationRecord[] = Array.isArray(nData.notifications)
          ? nData.notifications
          : [];
        setNotificationsList(rows);
        setUnreadCount(typeof nData.unreadCount === 'number' ? nData.unreadCount : rows.filter((n) => !n.isRead).length);
      }

      // Open booking details automatically if navigated from a push notification (?bookingId=...)
      try {
        const params = new URLSearchParams(window.location.search);
        const deepBookingId = Number(params.get('bookingId'));
        if (Number.isInteger(deepBookingId) && deepBookingId > 0) {
          const match = loadedBookings.find((b) => b.id === deepBookingId);
          if (match) {
            setSelectedBooking(match);
          }
        }
      } catch {
        // Ignore invalid query strings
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

  // Live SSE & FCM foreground listeners for real-time booking updates
  useEffect(() => {
    if (authLoading || !user || user.role !== 'customer') return;

    let es: EventSource | null = null;
    try {
      es = new EventSource(String(resolveApiUrl('/api/notifications/stream')), {
        withCredentials: true,
      });
      es.addEventListener('notification', (evt: MessageEvent) => {
        try {
          const incoming = JSON.parse(evt.data) as NotificationRecord;
          setNotificationsList((prev) => {
            if (prev.some((n) => n.id === incoming.id)) return prev;
            return [incoming, ...prev];
          });
          setUnreadCount((c) => c + 1);
          setToastNotification(incoming);
          void loadData();
        } catch {
          // Ignore malformed SSE payload
        }
      });
    } catch {
      // Fallback to manual/tab reload if EventSource blocked
    }

    let unsubFcm = () => {};
    void subscribeForegroundPush((payload) => {
      const title = payload.notification?.title || payload.data?.title || 'Booking Accepted';
      const body = payload.notification?.body || payload.data?.body || 'Your booking status was updated.';
      const bId = payload.data?.booking_id ? Number(payload.data.booking_id) : null;
      setToastNotification({
        id: Date.now(),
        userId: user.id,
        title,
        body,
        bookingId: Number.isFinite(bId) ? bId : null,
        bookingRef: payload.data?.booking_ref || null,
        type: payload.data?.type || 'booking_accepted',
        isRead: false,
        createdAt: new Date().toISOString(),
      });
      void loadData();
    }).then((unsub) => {
      unsubFcm = unsub;
    });

    return () => {
      es?.close();
      unsubFcm();
    };
  }, [authLoading, user, loadData]);

  const markNotificationRead = async (notif: NotificationRecord) => {
    if (!notif.isRead) {
      setNotificationsList((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      void apiFetch(`/api/notifications/${notif.id}/read`, { method: 'PATCH' });
    }
    if (notif.bookingId) {
      const match = bookings.find((b) => b.id === notif.bookingId) || null;
      if (match) {
        setSelectedBooking(match);
      } else {
        setTab('bookings');
      }
    }
  };

  const markAllNotificationsRead = async () => {
    setNotificationsList((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
  };

  const handleEnablePushNotifications = async () => {
    setPushRegistering(true);
    setPushStatusMsg(null);
    try {
      const result = await registerCustomerPushToken(apiFetch, { requestPermission: true });
      if (result.registered) {
        setPushStatusMsg('Push notifications enabled for this device.');
      } else if (result.permission === 'denied') {
        setPushStatusMsg('Browser notifications are blocked. Enable them in your browser site settings.');
      } else if (result.reason === 'vapid_key_missing') {
        setPushStatusMsg('Browser notification permission granted. Live portal alerts are active.');
      } else {
        setPushStatusMsg('Notifications could not be registered on this browser. In-app notifications remain active.');
      }
    } finally {
      setPushRegistering(false);
    }
  };

  const handleCancelBooking = async (booking: BookingRecord) => {
    setCancellingId(booking.id);
    try {
      const res = await apiFetch(`/api/customer/bookings/${booking.id}/cancel`, {
        method: 'POST',
      });
      if (res.ok) {
        setSelectedBooking(null);
        await loadData();
      }
    } finally {
      setCancellingId(null);
    }
  };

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
      if (user) {
        const updatedUser = { ...user, hasPassword: true };
        if (data.token && token?.startsWith('gmg.')) {
          setSession(data.token, updatedUser);
        } else {
          updateUserState(updatedUser);
        }
      }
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
              onClick={() => setTab('notifications')}
              className="relative inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 text-xs font-semibold text-[#10243A] rounded-md hover:bg-slate-50 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-[#D6A83E]" />
              Notifications
              {unreadCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 bg-[#10243A] text-white text-[10px] font-bold rounded">
                  {unreadCount}
                </span>
              )}
            </button>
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

        {toastNotification && (
          <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <BellRing className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-bold text-emerald-950">{toastNotification.title}</p>
                <p className="text-xs text-emerald-900 mt-0.5">{toastNotification.body}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {toastNotification.bookingId && (
                <button
                  type="button"
                  onClick={() => {
                    const current = toastNotification;
                    setToastNotification(null);
                    void markNotificationRead(current);
                  }}
                  className="px-3 py-1.5 bg-emerald-700 text-white text-xs font-semibold rounded cursor-pointer"
                >
                  Open Booking
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToastNotification(null)}
                className="p-1 text-emerald-800 hover:text-emerald-950 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="inline-flex flex-wrap gap-1 p-1 bg-white border border-slate-200 rounded-lg">
          {[
            { id: 'bookings', label: `Bookings (${bookings.length})` },
            {
              id: 'notifications',
              label: unreadCount > 0 ? `Notifications (${unreadCount} new)` : `Notifications (${notificationsList.length})`,
            },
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
                        <th className="py-3 px-4 font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {bookings.map((b) => {
                        const statusLower = (b.status || '').toLowerCase();
                        const statusStyle =
                          statusLower === 'accepted' || statusLower === 'confirmed' || statusLower === 'completed'
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                            : statusLower === 'rejected' || statusLower === 'cancelled'
                            ? 'text-rose-700 bg-rose-50 border-rose-200'
                            : 'text-[#10243A] bg-slate-100 border-slate-200';
                        return (
                          <tr key={b.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 font-mono font-semibold text-[#10243A]">
                              <button
                                type="button"
                                onClick={() => setSelectedBooking(b)}
                                className="hover:underline text-left cursor-pointer"
                              >
                                {b.bookingRef}
                              </button>
                            </td>
                            <td className="py-3 px-4 text-slate-700">
                              {displayLocationName(b.pickupLocationName, b.pickupLocation)} →{' '}
                              {displayLocationName(b.deliveryLocationName, b.deliveryLocation)}
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {b.containerSize} · {b.truckType}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums">
                              {b.loadingDate}
                              {b.loadingTime ? ` · ${b.loadingTime}` : ''}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`inline-block px-2 py-0.5 border rounded text-[11px] font-semibold capitalize ${statusStyle}`}>
                                {b.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 space-x-2 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedBooking(b)}
                                className="px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-[#10243A] hover:bg-slate-100 cursor-pointer"
                              >
                                Details
                              </button>
                              {(() => {
                                const docsCount =
                                  b.documents && b.documents.length > 0
                                    ? b.documents.length
                                    : b.documentPath
                                    ? 1
                                    : 0;
                                if (docsCount === 0) return null;
                                const firstPath =
                                  b.documents?.[0]?.storedFilename || b.documentPath!;
                                return (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (docsCount > 1) {
                                        setSelectedBooking(b);
                                      } else {
                                        void viewAuthorizedFile('bookings', firstPath);
                                      }
                                    }}
                                    className="text-[#10243A] underline cursor-pointer"
                                  >
                                    {docsCount > 1 ? `Docs (${docsCount})` : 'Doc'}
                                  </button>
                                );
                              })()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {tab === 'notifications' && (
              <div className="p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#10243A]">
                      Booking Notifications
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Tap any booking notification to open full booking details.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {isPushNotificationSupported() && Notification.permission !== 'granted' && (
                      <button
                        type="button"
                        disabled={pushRegistering}
                        onClick={() => void handleEnablePushNotifications()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#10243A] text-white text-xs font-semibold rounded hover:bg-[#193555] disabled:opacity-50 cursor-pointer"
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        {pushRegistering ? 'Enabling...' : 'Enable Push Alerts'}
                      </button>
                    )}
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllNotificationsRead()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 text-xs font-semibold text-[#10243A] rounded hover:bg-slate-50 cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                </div>

                {pushStatusMsg && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700">
                    {pushStatusMsg}
                  </div>
                )}

                {notificationsList.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <Bell className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm text-slate-600">No notifications yet.</p>
                    <p className="text-xs text-slate-500">
                      You will receive an automatic alert here when dispatch accepts or updates your booking.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                    {notificationsList.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => void markNotificationRead(n)}
                        className={`w-full text-left p-4 flex items-start justify-between gap-4 transition-colors cursor-pointer ${
                          n.isRead ? 'bg-white hover:bg-slate-50' : 'bg-[#F8FAFC] hover:bg-slate-100'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            {!n.isRead && (
                              <span className="inline-block w-2 h-2 rounded-full bg-[#D6A83E]" aria-hidden="true" />
                            )}
                            <p className="text-xs font-bold text-[#10243A]">{n.title}</p>
                            {n.bookingRef && (
                              <span className="text-[11px] font-mono text-slate-500">
                                #{n.bookingRef}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed">{n.body}</p>
                          <p className="text-[11px] text-slate-400">
                            {new Date(n.createdAt).toLocaleString()}
                          </p>
                        </div>
                        {n.bookingId && (
                          <span className="shrink-0 text-[11px] font-semibold text-[#10243A] underline">
                            View Booking
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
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
                          {displayLocationName(t.pickupLocationName, t.pickupLocation)} →{' '}
                          {displayLocationName(t.deliveryLocationName, t.deliveryLocation)}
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
                          {displayLocationName(q.pickupLocationName, q.pickupLocation)} →{' '}
                          {displayLocationName(q.deliveryLocationName, q.deliveryLocation)}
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

      {/* Booking Details Modal (opened directly from Booking row or Notification tap) */}
      {selectedBooking && (
        <div
          className="fixed inset-0 z-50 bg-[#07111E]/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="booking-detail-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-[#10243A] text-white flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#D6A83E] font-semibold">
                  Booking Details
                </p>
                <h2 id="booking-detail-title" className="font-mono font-bold text-base">
                  #{selectedBooking.bookingRef}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close booking details"
                onClick={() => setSelectedBooking(null)}
                className="p-1.5 rounded hover:bg-white/10 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-[#F2F5F8] p-3.5 rounded-lg border border-slate-200">
                <div>
                  <p className="text-slate-500">Status</p>
                  <p className="font-bold text-[#10243A] capitalize mt-0.5">{selectedBooking.status}</p>
                </div>
                <div>
                  <p className="text-slate-500">Service Provider</p>
                  <p className="font-semibold text-[#10243A] mt-0.5">
                    {selectedBooking.providerName || 'GMG TRANSPORT LLC'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Scheduled Date &amp; Time</p>
                  <p className="font-mono font-semibold text-[#10243A] mt-0.5">
                    {selectedBooking.loadingDate}
                    {selectedBooking.loadingTime ? ` · ${selectedBooking.loadingTime}` : ''}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Equipment</p>
                  <p className="font-semibold text-[#10243A] mt-0.5">
                    {selectedBooking.containerSize} · {selectedBooking.truckType}
                  </p>
                </div>
              </div>

              <div className="space-y-2 border border-slate-200 rounded-lg p-3.5">
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#D6A83E] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-slate-500">Pickup Location</p>
                    <p className="font-semibold text-[#10243A]">
                      {displayLocationName(
                        selectedBooking.pickupLocationName,
                        selectedBooking.pickupLocation
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-emerald-700 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-slate-500">Delivery Location</p>
                    <p className="font-semibold text-[#10243A]">
                      {displayLocationName(
                        selectedBooking.deliveryLocationName,
                        selectedBooking.deliveryLocation
                      )}
                    </p>
                    {(selectedBooking.deliveryContactName || selectedBooking.deliveryContactPhone) && (
                      <p className="text-[11px] text-slate-600 mt-1">
                        Contact:{' '}
                        <span className="font-medium text-[#10243A]">
                          {formatDeliveryContactSummary(
                            selectedBooking.deliveryContactName,
                            selectedBooking.deliveryContactPhone,
                            selectedBooking.deliveryContactDesignation
                          )}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {selectedBooking.acceptedAt && (
                <p className="text-emerald-700 font-semibold">
                  Accepted on {new Date(selectedBooking.acceptedAt).toLocaleString()}
                </p>
              )}
              {selectedBooking.rejectionReason && (
                <p className="text-rose-700">Reason: {selectedBooking.rejectionReason}</p>
              )}
              {selectedBooking.additionalInstructions && (
                <div>
                  <p className="text-slate-500 mb-1">Dispatch Notes &amp; Cargo Details</p>
                  <p className="p-3 bg-slate-50 border border-slate-200 rounded text-slate-700 whitespace-pre-line">
                    {selectedBooking.additionalInstructions}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                <div className="flex flex-wrap items-center gap-2">
                  {(selectedBooking.documents && selectedBooking.documents.length > 0
                    ? selectedBooking.documents
                    : selectedBooking.documentPath
                    ? [
                        {
                          id: -selectedBooking.id,
                          bookingId: selectedBooking.id,
                          originalName: selectedBooking.documentName || 'Attachment',
                          storedFilename: selectedBooking.documentPath,
                          mimeType: 'application/octet-stream',
                          sizeBytes: 0,
                          createdAt: selectedBooking.createdAt,
                        },
                      ]
                    : []
                  ).map((doc) => (
                    <button
                      key={`${doc.id}-${doc.storedFilename}`}
                      type="button"
                      onClick={() => void viewAuthorizedFile('bookings', doc.storedFilename)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {doc.originalName}
                    </button>
                  ))}
                  {['pending', 'pending review', 'accepted', 'quoted'].includes(
                    (selectedBooking.status || '').toLowerCase()
                  ) && (
                    <button
                      type="button"
                      disabled={cancellingId === selectedBooking.id}
                      onClick={() => void handleCancelBooking(selectedBooking)}
                      className="px-3 py-1.5 border border-rose-300 text-rose-700 rounded font-semibold hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                    >
                      {cancellingId === selectedBooking.id ? 'Cancelling...' : 'Cancel Booking'}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  className="px-4 py-1.5 bg-[#10243A] text-white font-semibold rounded hover:bg-[#193555] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
