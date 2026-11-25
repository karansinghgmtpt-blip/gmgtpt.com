import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  BookOpen,
  Building2,
  ClipboardList,
  CreditCard,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Plus,
  Receipt,
  Settings,
  Shield,
  Trash2,
  Truck,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSite } from '../context/SiteContext';
import { downloadInvoicePdf, downloadQuotationPdf } from '../lib/pdf';
import type {
  AuditLogRecord,
  BookingRecord,
  DriverRecord,
  EnquiryRecord,
  ExpenseRecord,
  FleetUnit,
  InvoiceRecord,
  PaymentRecord,
  QuotationRecord,
  TripRecord,
} from '../types';

type AdminModule =
  | 'overview'
  | 'customers'
  | 'bookings'
  | 'quotations'
  | 'fleet'
  | 'drivers'
  | 'trips'
  | 'invoices'
  | 'payments'
  | 'expenses'
  | 'reports'
  | 'content'
  | 'users'
  | 'settings';

const MODULES: Array<{ id: AdminModule; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: '1. Overview', icon: LayoutDashboard },
  { id: 'customers', label: '2. Customers', icon: Users },
  { id: 'bookings', label: '3. Bookings', icon: ClipboardList },
  { id: 'quotations', label: '4. Quotations', icon: FileText },
  { id: 'fleet', label: '5. Fleet Management', icon: Truck },
  { id: 'drivers', label: '6. Driver Management', icon: UserCog },
  { id: 'trips', label: '7. Trip Management', icon: Building2 },
  { id: 'invoices', label: '8. Invoice Management', icon: Receipt },
  { id: 'payments', label: '9. Payment Tracking', icon: CreditCard },
  { id: 'expenses', label: '10. Expenses', icon: Wallet },
  { id: 'reports', label: '11. Reports & Enquiries', icon: BarChart3 },
  { id: 'content', label: '12. Website Content', icon: BookOpen },
  { id: 'users', label: '13. User Management', icon: Shield },
  { id: 'settings', label: '14. Settings', icon: Settings },
];

export function AdminDashboard({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, token, logout, apiFetch } = useAuth();
  const { refreshSite } = useSite();
  const [active, setActive] = useState<AdminModule>('overview');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // State across modules
  const [stats, setStats] = useState<any>({});
  const [financialSeries, setFinancialSeries] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [bookingsList, setBookingsList] = useState<BookingRecord[]>([]);
  const [quotationsList, setQuotationsList] = useState<QuotationRecord[]>([]);
  const [fleetList, setFleetList] = useState<FleetUnit[]>([]);
  const [driversList, setDriversList] = useState<DriverRecord[]>([]);
  const [tripsList, setTripsList] = useState<TripRecord[]>([]);
  const [invoicesList, setInvoicesList] = useState<InvoiceRecord[]>([]);
  const [paymentsList, setPaymentsList] = useState<PaymentRecord[]>([]);
  const [expensesList, setExpensesList] = useState<ExpenseRecord[]>([]);
  const [enquiriesList, setEnquiriesList] = useState<EnquiryRecord[]>([]);
  const [contentRows, setContentRows] = useState<Array<{ key: string; title: string; value: string }>>([]);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [settingsRows, setSettingsRows] = useState<Array<{ key: string; value: string }>>([]);
  const [auditList, setAuditList] = useState<AuditLogRecord[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);

  // Forms
  const [newFleet, setNewFleet] = useState({
    unitCode: '',
    title: '',
    truckType: '40ft Container Truck',
    containerCapacity: '40ft / 20ft',
    status: 'Available',
    notes: '',
  });
  const [newDriver, setNewDriver] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    assignedTruckId: '',
    notes: '',
  });
  const [newTrip, setNewTrip] = useState({
    bookingId: '',
    driverId: '',
    fleetId: '',
    customerName: '',
    pickupLocation: '',
    deliveryLocation: '',
    containerSize: '40ft',
    containerNumber: '',
    scheduledDate: new Date().toISOString().slice(0, 10),
  });
  const [newQuote, setNewQuote] = useState({
    bookingId: '',
    customerName: '',
    companyName: '',
    customerEmail: '',
    customerPhone: '',
    pickupLocation: '',
    deliveryLocation: '',
    serviceDescription: '40ft Container Transportation',
    baseChargeAed: '',
    additionalChargesAed: '0',
    vatApplicable: true,
    validUntil: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    notes: '',
  });
  const [newPayment, setNewPayment] = useState({
    invoiceId: '',
    amountAed: '',
    paymentMethod: 'Bank Transfer',
    referenceNo: '',
    paymentDate: new Date().toISOString().slice(0, 10),
  });
  const [newExpense, setNewExpense] = useState({
    category: 'Fuel',
    description: '',
    amountAed: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    fleetId: '',
  });

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        ovRes,
        cuRes,
        bkRes,
        qtRes,
        flRes,
        drRes,
        trRes,
        inRes,
        exRes,
        enqRes,
        cntRes,
        usrRes,
        setRes,
        audRes,
      ] = await Promise.all([
        apiFetch('/api/admin/overview'),
        apiFetch('/api/admin/customers'),
        apiFetch('/api/admin/bookings'),
        apiFetch('/api/admin/quotations'),
        apiFetch('/api/admin/fleet'),
        apiFetch('/api/admin/drivers'),
        apiFetch('/api/admin/trips'),
        apiFetch('/api/admin/invoices'),
        apiFetch('/api/admin/expenses'),
        apiFetch('/api/admin/enquiries'),
        apiFetch('/api/admin/content'),
        apiFetch('/api/admin/users'),
        apiFetch('/api/admin/settings'),
        apiFetch('/api/admin/audit-logs'),
      ]);

      if (ovRes.ok) {
        const d = await ovRes.json();
        setStats(d.stats || {});
        setFinancialSeries(d.financialSeries || []);
      }
      if (cuRes.ok) setCustomers((await cuRes.json()).customers || []);
      if (bkRes.ok) setBookingsList((await bkRes.json()).bookings || []);
      if (qtRes.ok) setQuotationsList((await qtRes.json()).quotations || []);
      if (flRes.ok) setFleetList((await flRes.json()).fleet || []);
      if (drRes.ok) setDriversList((await drRes.json()).drivers || []);
      if (trRes.ok) setTripsList((await trRes.json()).trips || []);
      if (inRes.ok) {
        const d = await inRes.json();
        setInvoicesList(d.invoices || []);
        setPaymentsList(d.payments || []);
      }
      if (exRes.ok) setExpensesList((await exRes.json()).expenses || []);
      if (enqRes.ok) setEnquiriesList((await enqRes.json()).enquiries || []);
      if (cntRes.ok) setContentRows((await cntRes.json()).content || []);
      if (usrRes.ok) setUsersList((await usrRes.json()).users || []);
      if (setRes.ok) {
        const d = await setRes.json();
        setSettingsRows(d.settings || []);
        setSmtpConfigured(Boolean(d.smtpConfigured));
      }
      if (audRes.ok) setAuditList((await audRes.json()).logs || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (!user || user.role !== 'admin') {
      onNavigate('/login');
      return;
    }
    void loadAll();
  }, [user, loadAll, onNavigate]);

  const trnSetting =
    settingsRows.find((s) => s.key === 'trn_number')?.value || 'Configure TRN in Settings';
  const vatRateSetting = Number(
    settingsRows.find((s) => s.key === 'vat_rate_percent')?.value || '5'
  );

  const downloadFileAuth = async (url: string, filename: string) => {
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (res.ok) {
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(objUrl);
    }
  };

  const exportCsv = () => {
    const headers = ['Invoice Number', 'Company', 'Subtotal AED', 'VAT AED', 'Total AED', 'Paid AED', 'Status', 'Due Date'];
    const lines = [
      headers.join(','),
      ...invoicesList.map((i) =>
        [
          i.invoiceNumber,
          `"${i.companyName.replace(/"/g, '""')}"`,
          i.subtotalAed,
          i.vatAmountAed,
          i.totalAmountAed,
          i.paidAmountAed,
          i.status,
          i.dueDate,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gmg-invoices-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!user || user.role !== 'admin') return null;

  return (
    <div className="min-h-screen bg-[#F2F5F8] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-64 bg-[#10243A] text-slate-300 shrink-0 flex flex-col">
        <div className="p-5 border-b border-slate-800">
          <p className="font-display font-bold text-white text-base">GMG ADMIN CONSOLE</p>
          <p className="text-[11px] text-[#D6A83E] mt-0.5 truncate">{user.email}</p>
        </div>

        <nav className="p-3 space-y-1 flex-1 overflow-y-auto">
          {MODULES.map((m) => {
            const Icon = m.icon;
            const isActive = active === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setActive(m.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-md transition-colors text-left cursor-pointer ${
                  isActive
                    ? 'bg-[#D6A83E] text-[#10243A] font-semibold'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{m.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="w-full py-2 px-3 text-xs font-medium text-slate-200 bg-white/10 rounded hover:bg-white/15 cursor-pointer"
          >
            View Public Website
          </button>
          <button
            type="button"
            onClick={() => {
              void logout();
              onNavigate('/');
            }}
            className="w-full py-2 px-3 text-xs font-medium text-rose-200 hover:bg-rose-950/40 rounded inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-8 space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-500">GMG TRANSPORT LLC / Admin Dashboard</p>
            <h1 className="font-display font-bold text-xl text-[#10243A]">
              {MODULES.find((m) => m.id === active)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadAll()}
              className="px-3.5 py-2 border border-slate-300 rounded-md text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
            >
              Refresh Data
            </button>
          </div>
        </div>

        {notice && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium rounded-md">
            {notice}
          </div>
        )}
        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-900 text-xs font-medium rounded-md">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-lg p-10 text-sm text-slate-500">
            Loading operations console...
          </div>
        ) : (
          <>
            {/* 1. OVERVIEW */}
            {active === 'overview' && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'Total Bookings', value: stats.totalBookings ?? 0 },
                    { label: 'Pending Bookings', value: stats.pendingBookings ?? 0 },
                    { label: 'Active Trips', value: stats.activeTrips ?? 0 },
                    { label: 'Completed Trips', value: stats.completedTrips ?? 0 },
                    { label: 'Total Customers', value: stats.totalCustomers ?? 0 },
                    {
                      label: 'Monthly Revenue (AED)',
                      value: `AED ${(stats.monthlyRevenue ?? 0).toFixed(2)}`,
                    },
                    {
                      label: 'Outstanding Payments',
                      value: `AED ${(stats.outstandingPayments ?? 0).toFixed(2)}`,
                    },
                    {
                      label: 'Fleet Availability',
                      value: `${stats.availableFleet ?? 0} / ${stats.totalFleet ?? 9}`,
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="bg-white border border-slate-200 rounded-lg p-4 space-y-1"
                    >
                      <p className="text-xs text-slate-500">{kpi.label}</p>
                      <p className="font-display font-bold text-xl text-[#10243A] tabular-nums">
                        {kpi.value}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5">
                    <h2 className="font-display font-bold text-base text-[#10243A] mb-4">
                      Monthly Revenue vs Expenses (AED)
                    </h2>
                    {financialSeries.length === 0 ? (
                      <p className="text-xs text-slate-500 py-14 text-center">
                        Financial chart will populate once invoices or expenses are recorded.
                      </p>
                    ) : (
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={financialSeries}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                            <YAxis tick={{ fontSize: 11 }} />
                            <Tooltip />
                            <Bar dataKey="revenue" name="Revenue (AED)" fill="#10243A" />
                            <Bar dataKey="expenses" name="Expenses (AED)" fill="#D6A83E" />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5">
                    <h2 className="font-display font-bold text-base text-[#10243A] mb-3">
                      Recent Audit Trail
                    </h2>
                    <div className="space-y-2.5 max-h-64 overflow-y-auto text-xs">
                      {auditList.length === 0 ? (
                        <p className="text-slate-500">No audit events recorded yet.</p>
                      ) : (
                        auditList.slice(0, 8).map((log) => (
                          <div key={log.id} className="pb-2 border-b border-slate-100">
                            <p className="font-mono font-semibold text-[#10243A]">
                              {log.action} · {log.entityId || log.entityType}
                            </p>
                            <p className="text-slate-500">
                              {log.actorEmail} ({log.actorRole})
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. CUSTOMERS */}
            {active === 'customers' && (
              <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Company</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Phone</th>
                      <th className="py-3 px-4 text-right">Bookings</th>
                      <th className="py-3 px-4 text-right">Total Billed (AED)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {customers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          No registered customer accounts yet.
                        </td>
                      </tr>
                    ) : (
                      customers.map((c) => (
                        <tr key={c.id}>
                          <td className="py-3 px-4 font-semibold text-[#10243A]">{c.name}</td>
                          <td className="py-3 px-4">{c.companyName || '—'}</td>
                          <td className="py-3 px-4">{c.email}</td>
                          <td className="py-3 px-4 font-mono">{c.phone || '—'}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {c.bookingCount}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {Number(c.totalBilledAed || 0).toFixed(2)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* 3. BOOKINGS */}
            {active === 'bookings' && (
              <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-3 px-4">Ref</th>
                      <th className="py-3 px-4">Customer</th>
                      <th className="py-3 px-4">Route & Distance</th>
                      <th className="py-3 px-4">Equipment / Date</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {bookingsList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          No booking requests submitted yet.
                        </td>
                      </tr>
                    ) : (
                      bookingsList.map((b) => (
                        <tr key={b.id} className="align-top">
                          <td className="py-3 px-4 font-mono font-semibold text-[#10243A]">
                            {b.bookingRef}
                            {b.documentPath && (
                              <button
                                type="button"
                                onClick={() =>
                                  void downloadFileAuth(
                                    `/api/uploads/bookings/${encodeURIComponent(b.documentPath!)}`,
                                    b.documentName || b.documentPath!
                                  )
                                }
                                className="block mt-1 text-[11px] text-blue-700 underline cursor-pointer"
                              >
                                Doc: {b.documentName || 'File'}
                              </button>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#10243A]">{b.companyName}</p>
                            <p className="text-slate-600">
                              {b.customerName} · {b.phone}
                            </p>
                            <p className="text-slate-500">{b.email}</p>
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <p>
                              <strong>From:</strong> {b.pickupLocation}
                            </p>
                            <p>
                              <strong>To:</strong> {b.deliveryLocation}
                            </p>
                            {b.estimatedDistanceKm && (
                              <p className="text-[11px] font-mono text-slate-500 mt-1">
                                ~{b.estimatedDistanceKm} km ({b.estimatedDurationMin} min)
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <p>{b.containerSize}</p>
                            <p className="text-slate-500">{b.truckType}</p>
                            <p className="font-mono mt-1">{b.loadingDate}</p>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={b.status}
                              onChange={async (e) => {
                                await apiFetch(`/api/admin/bookings/${b.id}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ status: e.target.value }),
                                });
                                flash(`Booking ${b.bookingRef} updated.`);
                                await loadAll();
                              }}
                              className="px-2 py-1 border border-slate-300 rounded bg-white text-xs font-semibold"
                            >
                              {[
                                'Pending Review',
                                'Quoted',
                                'Confirmed',
                                'Dispatched',
                                'Completed',
                                'Cancelled',
                              ].map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4 space-y-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setNewQuote((q) => ({
                                  ...q,
                                  bookingId: String(b.id),
                                  customerName: b.customerName,
                                  companyName: b.companyName,
                                  customerEmail: b.email,
                                  customerPhone: b.phone,
                                  pickupLocation: b.pickupLocation,
                                  deliveryLocation: b.deliveryLocation,
                                  serviceDescription: `${b.containerSize} · ${b.truckType}`,
                                }));
                                setActive('quotations');
                              }}
                              className="block w-full px-2.5 py-1 bg-[#F2F5F8] border border-slate-300 rounded text-[11px] font-semibold text-[#10243A] cursor-pointer"
                            >
                              Create Quote
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setNewTrip((t) => ({
                                  ...t,
                                  bookingId: String(b.id),
                                  customerName: b.companyName,
                                  pickupLocation: b.pickupLocation,
                                  deliveryLocation: b.deliveryLocation,
                                  containerSize: b.containerSize,
                                  scheduledDate: b.loadingDate,
                                }));
                                setActive('trips');
                              }}
                              className="block w-full px-2.5 py-1 bg-[#10243A] text-white rounded text-[11px] font-semibold cursor-pointer"
                            >
                              Assign Trip
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* 4. QUOTATIONS */}
            {active === 'quotations' && (
              <div className="space-y-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await apiFetch('/api/admin/quotations', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        ...newQuote,
                        bookingId: newQuote.bookingId ? Number(newQuote.bookingId) : null,
                        baseChargeAed: Number(newQuote.baseChargeAed),
                        additionalChargesAed: Number(newQuote.additionalChargesAed || 0),
                      }),
                    });
                    if (res.ok) {
                      flash('Quotation created with UAE VAT settings.');
                      setNewQuote({
                        bookingId: '',
                        customerName: '',
                        companyName: '',
                        customerEmail: '',
                        customerPhone: '',
                        pickupLocation: '',
                        deliveryLocation: '',
                        serviceDescription: '40ft Container Transportation',
                        baseChargeAed: '',
                        additionalChargesAed: '0',
                        vatApplicable: true,
                        validUntil: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
                        notes: '',
                      });
                      await loadAll();
                    }
                  }}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
                >
                  <h2 className="font-display font-bold text-base text-[#10243A]">
                    Create New Quotation (VAT Rate: {vatRateSetting}%)
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <input
                      type="text"
                      required
                      placeholder="Customer Name *"
                      value={newQuote.customerName}
                      onChange={(e) => setNewQuote({ ...newQuote, customerName: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Company Name *"
                      value={newQuote.companyName}
                      onChange={(e) => setNewQuote({ ...newQuote, companyName: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Customer Email *"
                      value={newQuote.customerEmail}
                      onChange={(e) => setNewQuote({ ...newQuote, customerEmail: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Pickup Location *"
                      value={newQuote.pickupLocation}
                      onChange={(e) => setNewQuote({ ...newQuote, pickupLocation: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Delivery Location *"
                      value={newQuote.deliveryLocation}
                      onChange={(e) =>
                        setNewQuote({ ...newQuote, deliveryLocation: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Service Description *"
                      value={newQuote.serviceDescription}
                      onChange={(e) =>
                        setNewQuote({ ...newQuote, serviceDescription: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="Transport Charge (AED) *"
                      value={newQuote.baseChargeAed}
                      onChange={(e) => setNewQuote({ ...newQuote, baseChargeAed: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md font-mono"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Additional Charges (AED)"
                      value={newQuote.additionalChargesAed}
                      onChange={(e) =>
                        setNewQuote({ ...newQuote, additionalChargesAed: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md font-mono"
                    />
                    <input
                      type="date"
                      required
                      value={newQuote.validUntil}
                      onChange={(e) => setNewQuote({ ...newQuote, validUntil: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={newQuote.vatApplicable}
                        onChange={(e) =>
                          setNewQuote({ ...newQuote, vatApplicable: e.target.checked })
                        }
                      />
                      Apply UAE {vatRateSetting}% VAT
                    </label>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Generate Quotation
                    </button>
                  </div>
                </form>

                <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">Quote #</th>
                        <th className="py-3 px-4">Client</th>
                        <th className="py-3 px-4">Route</th>
                        <th className="py-3 px-4 text-right">Total (AED)</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {quotationsList.map((q) => (
                        <tr key={q.id}>
                          <td className="py-3 px-4 font-mono font-semibold text-[#10243A]">
                            {q.quoteNumber}
                          </td>
                          <td className="py-3 px-4">
                            {q.companyName} ({q.customerName})
                          </td>
                          <td className="py-3 px-4">
                            {q.pickupLocation} → {q.deliveryLocation}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                            {q.totalAmountAed.toFixed(2)}
                          </td>
                          <td className="py-3 px-4">{q.status}</td>
                          <td className="py-3 px-4 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => downloadQuotationPdf(q, trnSetting)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              PDF
                            </button>
                            {q.status !== 'Invoiced' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await apiFetch(
                                    `/api/admin/quotations/${q.id}/convert-invoice`,
                                    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }
                                  );
                                  if (res.ok) {
                                    flash('Converted quotation to Tax Invoice.');
                                    await loadAll();
                                  }
                                }}
                                className="px-2.5 py-1 bg-[#10243A] text-white rounded text-[11px] font-semibold cursor-pointer"
                              >
                                Convert to Invoice
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 5. FLEET MANAGEMENT */}
            {active === 'fleet' && (
              <div className="space-y-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await apiFetch('/api/admin/fleet', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(newFleet),
                    });
                    if (res.ok) {
                      flash('Fleet unit added.');
                      setNewFleet({
                        unitCode: '',
                        title: '',
                        truckType: '40ft Container Truck',
                        containerCapacity: '40ft / 20ft',
                        status: 'Available',
                        notes: '',
                      });
                      await loadAll();
                      await refreshSite();
                    }
                  }}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
                >
                  <h2 className="font-display font-bold text-base text-[#10243A]">
                    Add Fleet Vehicle Record
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <input
                      type="text"
                      required
                      placeholder="Unit Code (e.g. GMG-UNIT-10)"
                      value={newFleet.unitCode}
                      onChange={(e) => setNewFleet({ ...newFleet, unitCode: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md font-mono"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Vehicle Title"
                      value={newFleet.title}
                      onChange={(e) => setNewFleet({ ...newFleet, title: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <select
                      value={newFleet.truckType}
                      onChange={(e) => setNewFleet({ ...newFleet, truckType: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="40ft Container Truck">40ft Container Truck</option>
                      <option value="20ft Container Truck">20ft Container Truck</option>
                      <option value="Flatbed Trailer">Flatbed Trailer</option>
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="Capacity (e.g. 20ft / 40ft)"
                      value={newFleet.containerCapacity}
                      onChange={(e) =>
                        setNewFleet({ ...newFleet, containerCapacity: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      placeholder="Operational Notes"
                      value={newFleet.notes}
                      onChange={(e) => setNewFleet({ ...newFleet, notes: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md md:col-span-2"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Truck
                  </button>
                </form>

                <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">Unit</th>
                        <th className="py-3 px-4">Title</th>
                        <th className="py-3 px-4">Type / Capacity</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {fleetList.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 px-4 font-mono font-semibold text-[#10243A]">
                            {u.unitCode}
                          </td>
                          <td className="py-3 px-4">{u.title}</td>
                          <td className="py-3 px-4">
                            {u.truckType} · {u.containerCapacity}
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={u.status}
                              onChange={async (e) => {
                                await apiFetch(`/api/admin/fleet/${u.id}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ ...u, status: e.target.value }),
                                });
                                flash(`Updated ${u.unitCode} availability.`);
                                await loadAll();
                                await refreshSite();
                              }}
                              className="px-2 py-1 border border-slate-300 rounded bg-white text-xs font-semibold"
                            >
                              <option value="Available">Available</option>
                              <option value="On Trip">On Trip</option>
                              <option value="Maintenance">Maintenance</option>
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await apiFetch(`/api/admin/fleet/${u.id}`, {
                                  method: 'DELETE',
                                });
                                if (res.ok) {
                                  flash(`Removed ${u.unitCode}.`);
                                  await loadAll();
                                  await refreshSite();
                                }
                              }}
                              className="text-rose-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 6. DRIVER MANAGEMENT */}
            {active === 'drivers' && (
              <div className="space-y-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await apiFetch('/api/admin/drivers', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        ...newDriver,
                        assignedTruckId: newDriver.assignedTruckId
                          ? Number(newDriver.assignedTruckId)
                          : null,
                      }),
                    });
                    const data = await res.json();
                    if (!res.ok) {
                      setError(data.error || 'Failed to add driver.');
                      return;
                    }
                    flash('Driver created with Driver Portal login credentials.');
                    setNewDriver({
                      fullName: '',
                      phone: '',
                      email: '',
                      password: '',
                      assignedTruckId: '',
                      notes: '',
                    });
                    await loadAll();
                  }}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
                >
                  <h2 className="font-display font-bold text-base text-[#10243A]">
                    Add Driver & Portal Credentials
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <input
                      type="text"
                      required
                      placeholder="Driver Full Name *"
                      value={newDriver.fullName}
                      onChange={(e) => setNewDriver({ ...newDriver, fullName: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="Phone Number *"
                      value={newDriver.phone}
                      onChange={(e) => setNewDriver({ ...newDriver, phone: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Driver Login Email *"
                      value={newDriver.email}
                      onChange={(e) => setNewDriver({ ...newDriver, email: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="password"
                      required
                      minLength={8}
                      placeholder="Portal Password (min 8 chars) *"
                      value={newDriver.password}
                      onChange={(e) => setNewDriver({ ...newDriver, password: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <select
                      value={newDriver.assignedTruckId}
                      onChange={(e) =>
                        setNewDriver({ ...newDriver, assignedTruckId: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">Assigned Truck (Optional)</option>
                      {fleetList.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.unitCode} ({f.truckType})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Notes"
                      value={newDriver.notes}
                      onChange={(e) => setNewDriver({ ...newDriver, notes: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Register Driver
                  </button>
                </form>

                <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">Driver</th>
                        <th className="py-3 px-4">Email</th>
                        <th className="py-3 px-4">Phone</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {driversList.map((d) => (
                        <tr key={d.id}>
                          <td className="py-3 px-4 font-semibold text-[#10243A]">{d.fullName}</td>
                          <td className="py-3 px-4">{d.email}</td>
                          <td className="py-3 px-4 font-mono">{d.phone}</td>
                          <td className="py-3 px-4">{d.status}</td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await apiFetch(`/api/admin/drivers/${d.id}`, {
                                  method: 'DELETE',
                                });
                                if (res.ok) {
                                  flash('Driver deactivated/removed.');
                                  await loadAll();
                                }
                              }}
                              className="text-rose-700 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 7. TRIP MANAGEMENT */}
            {active === 'trips' && (
              <div className="space-y-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await apiFetch('/api/admin/trips', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        ...newTrip,
                        bookingId: newTrip.bookingId ? Number(newTrip.bookingId) : null,
                        driverId: Number(newTrip.driverId),
                        fleetId: newTrip.fleetId ? Number(newTrip.fleetId) : null,
                      }),
                    });
                    const data = await res.json();
                    if (!res.ok) {
                      setError(data.error || 'Failed to assign trip.');
                      return;
                    }
                    flash(`Trip ${data.trip.tripRef} dispatched & driver notified.`);
                    await loadAll();
                  }}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
                >
                  <h2 className="font-display font-bold text-base text-[#10243A]">
                    Dispatch & Assign Trip
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <select
                      required
                      value={newTrip.driverId}
                      onChange={(e) => setNewTrip({ ...newTrip, driverId: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">Select Driver *</option>
                      {driversList.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.fullName} ({d.status})
                        </option>
                      ))}
                    </select>
                    <select
                      value={newTrip.fleetId}
                      onChange={(e) => setNewTrip({ ...newTrip, fleetId: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">Select Truck Unit</option>
                      {fleetList.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.unitCode} — {f.truckType} ({f.status})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="Customer / Company *"
                      value={newTrip.customerName}
                      onChange={(e) => setNewTrip({ ...newTrip, customerName: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Pickup Location *"
                      value={newTrip.pickupLocation}
                      onChange={(e) => setNewTrip({ ...newTrip, pickupLocation: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Delivery Location *"
                      value={newTrip.deliveryLocation}
                      onChange={(e) =>
                        setNewTrip({ ...newTrip, deliveryLocation: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      placeholder="Container No. (Optional)"
                      value={newTrip.containerNumber}
                      onChange={(e) =>
                        setNewTrip({ ...newTrip, containerNumber: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md font-mono"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Container Size (20ft/40ft)"
                      value={newTrip.containerSize}
                      onChange={(e) => setNewTrip({ ...newTrip, containerSize: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="date"
                      required
                      value={newTrip.scheduledDate}
                      onChange={(e) => setNewTrip({ ...newTrip, scheduledDate: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Dispatch Trip
                  </button>
                </form>

                <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">Trip #</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Route</th>
                        <th className="py-3 px-4">Date / Container</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">POD</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {tripsList.map((t) => (
                        <tr key={t.id}>
                          <td className="py-3 px-4 font-mono font-semibold text-[#10243A]">
                            {t.tripRef}
                          </td>
                          <td className="py-3 px-4">{t.customerName}</td>
                          <td className="py-3 px-4">
                            {t.pickupLocation} → {t.deliveryLocation}
                          </td>
                          <td className="py-3 px-4 font-mono">
                            {t.scheduledDate} · {t.containerSize}
                          </td>
                          <td className="py-3 px-4 font-semibold text-[#10243A]">{t.status}</td>
                          <td className="py-3 px-4">
                            {t.podPhotoPath ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void downloadFileAuth(
                                    `/api/uploads/pod/${encodeURIComponent(t.podPhotoPath!)}`,
                                    t.podPhotoPath!
                                  )
                                }
                                className="text-emerald-700 underline cursor-pointer"
                              >
                                View POD
                              </button>
                            ) : (
                              'Pending'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 8. INVOICE MANAGEMENT */}
            {active === 'invoices' && (
              <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-3 px-4">Invoice #</th>
                      <th className="py-3 px-4">Client</th>
                      <th className="py-3 px-4 text-right">Total (AED)</th>
                      <th className="py-3 px-4 text-right">Paid (AED)</th>
                      <th className="py-3 px-4">Due Date</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {invoicesList.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-3 px-4 font-mono font-semibold text-[#10243A]">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-3 px-4">
                          {inv.companyName} ({inv.customerName})
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                          {inv.totalAmountAed.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {inv.paidAmountAed.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 font-mono">{inv.dueDate}</td>
                        <td className="py-3 px-4 font-semibold">{inv.status}</td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => downloadInvoicePdf(inv, trnSetting)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* 9. PAYMENT TRACKING */}
            {active === 'payments' && (
              <div className="space-y-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await apiFetch(
                      `/api/admin/invoices/${newPayment.invoiceId}/payments`,
                      {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          amountAed: Number(newPayment.amountAed),
                          paymentMethod: newPayment.paymentMethod,
                          referenceNo: newPayment.referenceNo,
                          paymentDate: newPayment.paymentDate,
                        }),
                      }
                    );
                    if (res.ok) {
                      flash('Payment recorded and invoice balance updated.');
                      setNewPayment({
                        invoiceId: '',
                        amountAed: '',
                        paymentMethod: 'Bank Transfer',
                        referenceNo: '',
                        paymentDate: new Date().toISOString().slice(0, 10),
                      });
                      await loadAll();
                    }
                  }}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
                >
                  <h2 className="font-display font-bold text-base text-[#10243A]">
                    Record Customer Payment
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
                    <select
                      required
                      value={newPayment.invoiceId}
                      onChange={(e) => setNewPayment({ ...newPayment, invoiceId: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md bg-white md:col-span-2"
                    >
                      <option value="">Select Unpaid / Partial Invoice *</option>
                      {invoicesList
                        .filter((i) => i.status !== 'Paid')
                        .map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.invoiceNumber} — {i.companyName} (Bal: AED{' '}
                            {(i.totalAmountAed - i.paidAmountAed).toFixed(2)})
                          </option>
                        ))}
                    </select>
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="Amount (AED) *"
                      value={newPayment.amountAed}
                      onChange={(e) => setNewPayment({ ...newPayment, amountAed: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md font-mono"
                    />
                    <select
                      value={newPayment.paymentMethod}
                      onChange={(e) =>
                        setNewPayment({ ...newPayment, paymentMethod: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="Bank Transfer">Bank Transfer</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Ref / Cheque #"
                      value={newPayment.referenceNo}
                      onChange={(e) =>
                        setNewPayment({ ...newPayment, referenceNo: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Record Payment
                  </button>
                </form>

                <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Invoice ID</th>
                        <th className="py-3 px-4">Method</th>
                        <th className="py-3 px-4">Reference</th>
                        <th className="py-3 px-4 text-right">Amount (AED)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {paymentsList.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 px-4 font-mono">{p.paymentDate}</td>
                          <td className="py-3 px-4 font-mono">INV #{p.invoiceId}</td>
                          <td className="py-3 px-4">{p.paymentMethod}</td>
                          <td className="py-3 px-4 font-mono">{p.referenceNo || '—'}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                            {p.amountAed.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 10. EXPENSES */}
            {active === 'expenses' && (
              <div className="space-y-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await apiFetch('/api/admin/expenses', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        ...newExpense,
                        amountAed: Number(newExpense.amountAed),
                        fleetId: newExpense.fleetId ? Number(newExpense.fleetId) : null,
                      }),
                    });
                    if (res.ok) {
                      flash('Expense recorded.');
                      setNewExpense({
                        category: 'Fuel',
                        description: '',
                        amountAed: '',
                        expenseDate: new Date().toISOString().slice(0, 10),
                        fleetId: '',
                      });
                      await loadAll();
                    }
                  }}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
                >
                  <h2 className="font-display font-bold text-base text-[#10243A]">
                    Log Fleet & Operational Expense
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                    <select
                      value={newExpense.category}
                      onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md bg-white"
                    >
                      {[
                        'Fuel',
                        'Toll (Salik)',
                        'Maintenance',
                        'Driver Allowance',
                        'Port Gate Pass',
                        'Insurance',
                        'Other',
                      ].map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="Description *"
                      value={newExpense.description}
                      onChange={(e) =>
                        setNewExpense({ ...newExpense, description: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md md:col-span-2"
                    />
                    <input
                      type="number"
                      step="0.01"
                      required
                      placeholder="Amount (AED) *"
                      value={newExpense.amountAed}
                      onChange={(e) => setNewExpense({ ...newExpense, amountAed: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Save Expense
                  </button>
                </form>

                <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Description</th>
                        <th className="py-3 px-4 text-right">Amount (AED)</th>
                        <th className="py-3 px-4">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {expensesList.map((ex) => (
                        <tr key={ex.id}>
                          <td className="py-3 px-4 font-mono">{ex.expenseDate}</td>
                          <td className="py-3 px-4 font-semibold">{ex.category}</td>
                          <td className="py-3 px-4">{ex.description}</td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {ex.amountAed.toFixed(2)}
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/admin/expenses/${ex.id}`, {
                                  method: 'DELETE',
                                });
                                await loadAll();
                              }}
                              className="text-rose-700 hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 11. REPORTS & ENQUIRIES */}
            {active === 'reports' && (
              <div className="space-y-6">
                <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#10243A]">
                      Financial Exports & Database Backup
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Net Collected Revenue: AED {(stats.totalRevenue ?? 0).toFixed(2)} · Total
                      Expenses: AED {(stats.totalExpenses ?? 0).toFixed(2)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={exportCsv}
                      className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 rounded-md text-xs font-semibold text-[#10243A] cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      Export Invoices CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void downloadFileAuth(
                          '/api/admin/backup',
                          `gmg-transport-backup-${new Date().toISOString().slice(0, 10)}.json`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10243A] text-white rounded-md text-xs font-semibold cursor-pointer"
                    >
                      <DatabaseBackup className="w-4 h-4 text-[#D6A83E]" />
                      Download Full DB Backup (JSON)
                    </button>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                  <div className="p-4 border-b border-slate-200">
                    <h3 className="font-display font-bold text-sm text-[#10243A]">
                      Quote & Contact Enquiries ({enquiriesList.length})
                    </h3>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Contact</th>
                        <th className="py-3 px-4">Details</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {enquiriesList.map((enq) => (
                        <tr key={enq.id}>
                          <td className="py-3 px-4 font-semibold">{enq.enquiryType}</td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#10243A]">{enq.name}</p>
                            <p>{enq.email} · {enq.phone}</p>
                          </td>
                          <td className="py-3 px-4 max-w-md">
                            {enq.serviceType && <p className="font-semibold">{enq.serviceType}</p>}
                            <p className="text-slate-600">{enq.message}</p>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={enq.status}
                              onChange={async (e) => {
                                await apiFetch(`/api/admin/enquiries/${enq.id}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ status: e.target.value }),
                                });
                                await loadAll();
                              }}
                              className="px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                            >
                              {['New', 'Reviewed', 'Quoted', 'Closed'].map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 12. WEBSITE CONTENT MANAGEMENT */}
            {active === 'content' && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await apiFetch('/api/admin/content', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ items: contentRows }),
                  });
                  if (res.ok) {
                    flash('Website copy updated.');
                    await refreshSite();
                  }
                }}
                className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
              >
                <h2 className="font-display font-bold text-base text-[#10243A]">
                  Edit Public Website Content
                </h2>
                <div className="space-y-4">
                  {contentRows.map((row, idx) => (
                    <div key={row.key}>
                      <label className="block text-xs font-semibold text-[#10243A] mb-1">
                        {row.title}
                      </label>
                      <textarea
                        rows={row.value.length > 90 ? 3 : 1}
                        value={row.value}
                        onChange={(e) => {
                          const next = [...contentRows];
                          next[idx] = { ...row, value: e.target.value };
                          setContentRows(next);
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                      />
                    </div>
                  ))}
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                >
                  Save Website Content
                </button>
              </form>
            )}

            {/* 13. USER MANAGEMENT */}
            {active === 'users' && (
              <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-3 px-4">Name</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Active</th>
                      <th className="py-3 px-4">Admin Email OTP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {usersList.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 px-4 font-semibold text-[#10243A]">{u.name}</td>
                        <td className="py-3 px-4">{u.email}</td>
                        <td className="py-3 px-4">
                          <select
                            value={u.role}
                            onChange={async (e) => {
                              await apiFetch(`/api/admin/users/${u.id}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  role: e.target.value,
                                  isActive: u.isActive,
                                  otpEnabled: u.otpEnabled,
                                }),
                              });
                              flash(`Updated role for ${u.email}.`);
                              await loadAll();
                            }}
                            className="px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                          >
                            <option value="customer">customer</option>
                            <option value="driver">driver</option>
                            <option value="admin">admin</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={u.isActive}
                            onChange={async (e) => {
                              await apiFetch(`/api/admin/users/${u.id}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  role: u.role,
                                  isActive: e.target.checked,
                                  otpEnabled: u.otpEnabled,
                                }),
                              });
                              await loadAll();
                            }}
                          />
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="checkbox"
                            checked={u.otpEnabled}
                            onChange={async (e) => {
                              await apiFetch(`/api/admin/users/${u.id}`, {
                                method: 'PATCH',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  role: u.role,
                                  isActive: u.isActive,
                                  otpEnabled: e.target.checked,
                                }),
                              });
                              await loadAll();
                            }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* 14. SETTINGS */}
            {active === 'settings' && (
              <div className="space-y-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await apiFetch('/api/admin/settings', {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ items: settingsRows }),
                    });
                    if (res.ok) {
                      flash('Company VAT, accounting & notification settings saved.');
                      await refreshSite();
                    }
                  }}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
                >
                  <h2 className="font-display font-bold text-base text-[#10243A]">
                    VAT, Accounting & Dispatch Settings
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {settingsRows.map((row, idx) => (
                      <div key={row.key}>
                        <label className="block text-xs font-semibold text-[#10243A] mb-1">
                          {row.key.replace(/_/g, ' ').toUpperCase()}
                        </label>
                        <input
                          type="text"
                          value={row.value}
                          onChange={(e) => {
                            const next = [...settingsRows];
                            next[idx] = { ...row, value: e.target.value };
                            setSettingsRows(next);
                          }}
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
                        />
                      </div>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer"
                  >
                    Save Settings
                  </button>
                </form>

                <div className="bg-white border border-slate-200 rounded-lg p-6 text-xs space-y-2">
                  <h3 className="font-display font-bold text-sm text-[#10243A]">
                    Email & Security Integration Status
                  </h3>
                  <p className="text-slate-600">
                    <strong>SMTP Email Delivery & Admin OTP:</strong>{' '}
                    {smtpConfigured
                      ? 'Configured via server environment secrets.'
                      : 'Not yet configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, and SMTP_FROM in server secrets to enable live email alerts and Admin Email OTP codes.'}
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
