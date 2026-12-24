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
  AlertTriangle,
  Ban,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  DatabaseBackup,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Truck,
  Upload,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Clock } from 'lucide-react';
import { formatIdleDurationLabel, useAuth } from '../context/AuthContext';
import { useSite } from '../context/SiteContext';
import { safeParseJson } from '../lib/http';
import { downloadInvoicePdf, downloadQuotationPdf } from '../lib/pdf';
import { SecurityCredentialsPanel } from '../components/SecurityCredentialsPanel';
import { SensitiveReauthModal } from '../components/SensitiveReauthModal';
import { GmailWorkspace } from '../components/GmailWorkspace';
import { LetterAssemblyLoader } from '../components/LetterAssemblyLoader';
import { GoogleIntegrationPanel } from '../components/GoogleIntegrationPanel';
import {
  PermanentGmailAutoReplyPanel,
  type AutoReplyStatusResponse,
} from '../components/PermanentGmailAutoReplyPanel';
import { FormsWorkspace } from '../components/FormsWorkspace';
import { DocsWorkspace } from '../components/DocsWorkspace';
import {
  fetchResolvedGoogleClientConfig,
  MISSING_CLIENT_ID_BANNER,
  type ResolvedGoogleClientConfig,
} from '../lib/googleWorkspaceAuth';
import { FirestoreErrorBoundary } from '../components/FirestoreErrorBoundary';
import { AdminDispatchPanel, type NewTripDraft } from '../components/AdminDispatchPanel';
import { DriverAvatar, clearDriverAvatarCache } from '../components/DriverAvatar';
import { DriverPhotoUploader } from '../components/DriverPhotoUploader';
import { LocationAutocompleteInput } from '../components/LocationAutocompleteInput';
import {
  displayLocationName,
  formatDeliveryContactSummary,
  validateAddressField,
} from '../lib/quoteValidation';
import { ForbiddenPage } from './ForbiddenPage';
import type {
  AuditLogRecord,
  BookingRecord,
  DirectoryUserRecord,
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
  | 'settings'
  | 'gmail'
  | 'forms'
  | 'docs';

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
  { id: 'gmail', label: '15. Dispatch Gmail', icon: Mail },
  { id: 'forms', label: '16. Google Forms', icon: FileSpreadsheet },
  { id: 'docs', label: '17. Google Docs', icon: FileText },
];

export function AdminDashboard({ onNavigate }: { onNavigate: (path: string) => void }) {
  const {
    user,
    token,
    loading: authLoading,
    logout,
    signOutAllDevices,
    apiFetch,
    setSession,
    updateUserState,
    updateSessionPolicy,
    idleTimeoutSeconds,
    persistentSession,
  } = useAuth();
  const { refreshSite } = useSite();
  const [active, setActive] = useState<AdminModule>(() => {
    try {
      const requested = new URLSearchParams(window.location.search).get('tab') as AdminModule | null;
      if (requested && MODULES.some((m) => m.id === requested)) {
        return requested;
      }
    } catch {
      // Ignore query parse failures
    }
    return 'overview';
  });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reauthOpen, setReauthOpen] = useState(false);
  const reauthResolverRef = React.useRef<((token: string | null) => void) | null>(null);
  const [confirmSignOutAll, setConfirmSignOutAll] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);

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
  const [smtpIssue, setSmtpIssue] = useState<string | null>(null);
  const [smtpDiagnostics, setSmtpDiagnostics] = useState<{
    smtpConfigured: boolean;
    smtpIssue: string | null;
    failureCategory: string;
    logs: Array<{
      id: string;
      timestamp: string;
      flow: string;
      recipient: string;
      sent: boolean;
      category: string;
      smtpCode?: string;
      responseCode?: number;
      durationMs: number;
      summary: string;
    }>;
  } | null>(null);
  const [smtpProbing, setSmtpProbing] = useState(false);
  const [securityStatus, setSecurityStatus] = useState<any | null>(null);
  const [backupVerifyResult, setBackupVerifyResult] = useState<any | null>(null);
  const [backupVerifying, setBackupVerifying] = useState(false);
  const [supabaseSyncing, setSupabaseSyncing] = useState(false);
  const [supabaseSyncResult, setSupabaseSyncResult] = useState<{
    configured: boolean;
    synced: Record<string, number>;
    error?: string;
  } | null>(null);
  const [autoReplyStatus, setAutoReplyStatus] = useState<AutoReplyStatusResponse | null>(null);
  const [googleClientConfig, setGoogleClientConfig] =
    useState<ResolvedGoogleClientConfig | null>(null);

  // Directory governance state
  const [directoryCounts, setDirectoryCounts] = useState({
    totalCustomers: 0,
    totalDrivers: 0,
    pendingDrivers: 0,
    blockedUsers: 0,
  });
  const [dirCustomers, setDirCustomers] = useState<DirectoryUserRecord[]>([]);
  const [dirDrivers, setDirDrivers] = useState<DirectoryUserRecord[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'pending' | 'blocked'>('all');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | 'customer' | 'driver' | 'admin'>('all');
  const [selectedUserDetail, setSelectedUserDetail] = useState<any | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<number | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<number | null>(null);
  const [bookingActionId, setBookingActionId] = useState<number | null>(null);

  // Admin password change
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [pwSubmitting, setPwSubmitting] = useState(false);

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
    licenseNumber: '',
    vehicleType: '40ft Container Truck',
    vehicleNumber: '',
    assignedTruckId: '',
    notes: '',
  });
  const [newDriverPhotoFile, setNewDriverPhotoFile] = useState<File | null>(null);
  const [newDriverSubmitting, setNewDriverSubmitting] = useState(false);
  const [newDriverPhotoError, setNewDriverPhotoError] = useState<string | null>(null);
  const [modalDriverPhotoUploading, setModalDriverPhotoUploading] = useState(false);
  const [modalDriverPhotoError, setModalDriverPhotoError] = useState<string | null>(null);
  const [newTrip, setNewTrip] = useState<NewTripDraft>({
    bookingId: '',
    tripRef: '',
    driverId: '',
    fleetId: '',
    customerName: '',
    pickupLocation: '',
    pickupContact: '',
    deliveryLocation: '',
    dropoffContact: '',
    cargoDescription: '',
    containerSize: '40ft',
    containerNumber: '',
    vehicleRequired: '',
    vehiclePlate: '',
    scheduledDate: new Date().toISOString().slice(0, 10),
    scheduledTime: '09:00',
    messageLanguage: 'English',
    ccEmail: '',
    dispatcherName: '',
    dispatcherPhone: '+971 50 272 8715',
    bookingDocumentIds: [],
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
    setError(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const requestAdminReauthToken = useCallback((): Promise<string | null> => {
    return new Promise((resolve) => {
      reauthResolverRef.current = resolve;
      setReauthOpen(true);
    });
  }, []);

  const sensitiveApiFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const res = await apiFetch(input, init);
      if (res.status !== 428) {
        return res;
      }
      const data = await safeParseJson(res.clone());
      if (!data?.requireReauth) {
        return res;
      }
      const reauthToken = await requestAdminReauthToken();
      if (!reauthToken) {
        return res;
      }
      const retryHeaders = new Headers(init.headers || {});
      retryHeaders.set('X-Admin-Reauth', reauthToken);
      return apiFetch(input, { ...init, headers: retryHeaders });
    },
    [apiFetch, requestAdminReauthToken]
  );

  const handleAcceptBooking = async (b: BookingRecord) => {
    if (bookingActionId === b.id) return;
    setError(null);
    setBookingActionId(b.id);
    try {
      const res = await apiFetch(`/api/admin/bookings/${b.id}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerName: 'GMG TRANSPORT LLC' }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        setError(data?.error || 'Unable to accept booking.');
        await loadAll();
        return;
      }
      flash(`Booking ${b.bookingRef} accepted. Customer notification dispatched.`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to accept booking.');
    } finally {
      setBookingActionId(null);
    }
  };

  const handleRejectBooking = async (b: BookingRecord) => {
    if (bookingActionId === b.id) return;
    setError(null);
    setBookingActionId(b.id);
    try {
      const res = await apiFetch(`/api/admin/bookings/${b.id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        setError(data?.error || 'Unable to reject booking.');
        await loadAll();
        return;
      }
      flash(`Booking ${b.bookingRef} declined and customer notified.`);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to reject booking.');
    } finally {
      setBookingActionId(null);
    }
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
        dirRes,
        setRes,
        audRes,
        secRes,
        smtpRes,
        autoReplyRes,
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
        apiFetch('/api/admin/directory'),
        apiFetch('/api/admin/settings'),
        apiFetch('/api/admin/audit-logs'),
        apiFetch('/api/admin/security-status'),
        apiFetch('/api/admin/smtp-diagnostics'),
        apiFetch('/api/admin/auto-reply/status'),
      ]);

      if (ovRes.ok) {
        const d = await safeParseJson(ovRes);
        setStats(d.stats || {});
        setFinancialSeries(d.financialSeries || []);
      }
      if (cuRes.ok) setCustomers((await safeParseJson(cuRes)).customers || []);
      if (bkRes.ok) setBookingsList((await safeParseJson(bkRes)).bookings || []);
      if (qtRes.ok) setQuotationsList((await safeParseJson(qtRes)).quotations || []);
      if (flRes.ok) setFleetList((await safeParseJson(flRes)).fleet || []);
      if (drRes.ok) setDriversList((await safeParseJson(drRes)).drivers || []);
      if (trRes.ok) setTripsList((await safeParseJson(trRes)).trips || []);
      if (inRes.ok) {
        const d = await safeParseJson(inRes);
        setInvoicesList(d.invoices || []);
        setPaymentsList(d.payments || []);
      }
      if (exRes.ok) setExpensesList((await safeParseJson(exRes)).expenses || []);
      if (enqRes.ok) setEnquiriesList((await safeParseJson(enqRes)).enquiries || []);
      if (cntRes.ok) setContentRows((await safeParseJson(cntRes)).content || []);
      if (usrRes.ok) setUsersList((await safeParseJson(usrRes)).users || []);
      if (dirRes.ok) {
        const d = await safeParseJson(dirRes);
        setDirectoryCounts(
          d.counts || {
            totalCustomers: 0,
            totalDrivers: 0,
            pendingDrivers: 0,
            blockedUsers: 0,
          }
        );
        setDirCustomers(d.customers || []);
        setDirDrivers(d.drivers || []);
      }
      if (setRes.ok) {
        const d = await safeParseJson(setRes);
        setSettingsRows(d.settings || []);
        setSmtpConfigured(Boolean(d.smtpConfigured));
        setSmtpIssue(d.smtpIssue || null);
      }
      if (audRes.ok) setAuditList((await safeParseJson(audRes)).logs || []);
      if (secRes.ok) setSecurityStatus(await safeParseJson(secRes));
      if (smtpRes.ok) setSmtpDiagnostics(await safeParseJson(smtpRes));
      if (autoReplyRes.ok) setAutoReplyStatus(await safeParseJson(autoReplyRes));
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  const refreshGoogleClientConfig = useCallback(() => {
    void fetchResolvedGoogleClientConfig(true)
      .then((cfg) => setGoogleClientConfig(cfg))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      onNavigate('/admin/login');
      return;
    }
    if (!user.isOwner) return;
    void loadAll();
    refreshGoogleClientConfig();
  }, [authLoading, user, loadAll, onNavigate, refreshGoogleClientConfig]);

  const handleUserStatusAction = async (
    userId: number,
    action: 'approve' | 'reject' | 'block' | 'unblock'
  ) => {
    setActionLoadingId(userId);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        setError(data.error || 'Failed to update user status.');
        return;
      }
      const labelMap = {
        approve: 'approved',
        reject: 'rejected & blocked',
        block: 'blocked',
        unblock: 'unblocked',
      };
      flash(`User account ${labelMap[action]}.`);
      if (selectedUserDetail?.id === userId) {
        setSelectedUserDetail((prev: any) => (prev ? { ...prev, status: data.user.status, isActive: data.user.isActive } : null));
      }
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to update user status.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDeleteUser = async (userId: number) => {
    setActionLoadingId(userId);
    setError(null);
    try {
      const res = await sensitiveApiFetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        setError(data.error || 'Failed to delete user.');
        return;
      }
      setConfirmDeleteUserId(null);
      if (selectedUserDetail?.id === userId) {
        setSelectedUserDetail(null);
      }
      flash('User account deleted.');
      await loadAll();
    } catch (err: any) {
      setError(err.message || 'Failed to delete user.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const openUserDetail = async (userId: number) => {
    setDetailLoading(true);
    setModalDriverPhotoError(null);
    setError(null);
    try {
      const res = await apiFetch(`/api/admin/users/${userId}`);
      const data = await safeParseJson(res);
      if (!res.ok) {
        setError(data.error || 'Unable to load user details.');
        return;
      }
      setSelectedUserDetail(data.user);
    } catch (err: any) {
      setError(err.message || 'Unable to load user details.');
    } finally {
      setDetailLoading(false);
    }
  };

  const uploadAdminDriverPhoto = async (driverId: number, file: File): Promise<string> => {
    const formData = new FormData();
    formData.append('photo', file);
    const res = await apiFetch(`/api/admin/drivers/${driverId}/photo`, {
      method: 'POST',
      body: formData,
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      throw new Error(data?.error || 'Failed to upload driver photo.');
    }
    return data.photoUrl as string;
  };

  const handleModalDriverPhotoUpload = async (driverId: number, file: File) => {
    setModalDriverPhotoUploading(true);
    setModalDriverPhotoError(null);
    try {
      const previousUrl = selectedUserDetail?.driver?.photoUrl || null;
      const nextPhotoUrl = await uploadAdminDriverPhoto(driverId, file);
      if (previousUrl) clearDriverAvatarCache(previousUrl);
      setSelectedUserDetail((prev: any) =>
        prev
          ? {
              ...prev,
              driver: prev.driver ? { ...prev.driver, photoUrl: nextPhotoUrl } : prev.driver,
            }
          : prev
      );
      flash('Driver photo updated.');
      await loadAll();
    } catch (err: any) {
      setModalDriverPhotoError(err?.message || 'Failed to upload driver photo.');
      throw err;
    } finally {
      setModalDriverPhotoUploading(false);
    }
  };

  const handleModalDriverPhotoRemove = async (driverId: number) => {
    setModalDriverPhotoUploading(true);
    setModalDriverPhotoError(null);
    try {
      const previousUrl = selectedUserDetail?.driver?.photoUrl || null;
      const res = await apiFetch(`/api/admin/drivers/${driverId}/photo`, {
        method: 'DELETE',
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to remove driver photo.');
      }
      if (previousUrl) clearDriverAvatarCache(previousUrl);
      setSelectedUserDetail((prev: any) =>
        prev
          ? {
              ...prev,
              driver: prev.driver ? { ...prev.driver, photoUrl: null } : prev.driver,
            }
          : prev
      );
      flash('Driver photo removed.');
      await loadAll();
    } catch (err: any) {
      setModalDriverPhotoError(err?.message || 'Failed to remove driver photo.');
      throw err;
    } finally {
      setModalDriverPhotoUploading(false);
    }
  };

  const trnSetting =
    settingsRows.find((s) => s.key === 'trn_number')?.value || '104022334700003';
  const vatRateSetting = Number(
    settingsRows.find((s) => s.key === 'vat_rate_percent')?.value || '5'
  );

  const downloadFileAuth = async (url: string, filename: string) => {
    const res = await apiFetch(url);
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

  const csvCell = (val: unknown) => {
    const raw = String(val ?? '');
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const exportCsv = () => {
    const headers = ['Invoice Number', 'Company', 'Subtotal AED', 'VAT AED', 'Total AED', 'Paid AED', 'Status', 'Due Date'];
    const lines = [
      headers.join(','),
      ...invoicesList.map((i) =>
        [
          csvCell(i.invoiceNumber),
          csvCell(i.companyName),
          i.subtotalAed,
          i.vatAmountAed,
          i.totalAmountAed,
          i.paidAmountAed,
          csvCell(i.status),
          csvCell(i.dueDate),
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gmg-invoices-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBackupFileVerify = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupVerifying(true);
    setBackupVerifyResult(null);
    setError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await apiFetch('/api/admin/backup/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = await safeParseJson(res);
      setBackupVerifyResult(data);
    } catch {
      setBackupVerifyResult({
        valid: false,
        error: 'Selected file is not valid JSON or could not be verified.',
      });
    } finally {
      setBackupVerifying(false);
    }
  };

  const handleSupabasePortalSync = async () => {
    setSupabaseSyncing(true);
    setSupabaseSyncResult(null);
    setError(null);
    try {
      const res = await apiFetch('/api/admin/supabase/sync', {
        method: 'POST',
      });
      const data = await safeParseJson<{
        configured?: boolean;
        synced?: Record<string, number>;
        error?: string;
      }>(res);
      if (!res.ok) {
        setSupabaseSyncResult({
          configured: false,
          synced: {},
          error: data.error || 'Failed to sync portal data to Supabase.',
        });
      } else {
        setSupabaseSyncResult({
          configured: Boolean(data.configured),
          synced: data.synced || {},
        });
      }
    } catch {
      setSupabaseSyncResult({
        configured: false,
        synced: {},
        error: 'Network error while syncing portal data to Supabase.',
      });
    } finally {
      setSupabaseSyncing(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F2F5F8] flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-lg px-8 py-7">
          <LetterAssemblyLoader size="md" theme="light" label="Verifying administrator session..." />
        </div>
      </div>
    );
  }

  if (!user) return null;

  if (!user.isOwner) {
    return <ForbiddenPage requiredRole="admin" onNavigate={onNavigate} />;
  }

  const statusBadgeClass = (st?: string) => {
    if (st === 'active') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (st === 'pending') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-rose-50 text-rose-800 border-rose-200';
  };

  const filterRecord = (item: {
    name?: string;
    email?: string;
    phone?: string | null;
    companyName?: string | null;
    licenseNumber?: string | null;
    vehicleNumber?: string | null;
    vehicleType?: string | null;
    status?: string;
    role?: string;
  }) => {
    if (userStatusFilter !== 'all' && item.status !== userStatusFilter) return false;
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return [
      item.name || '',
      item.email || '',
      item.phone || '',
      item.companyName || '',
      item.licenseNumber || '',
      item.vehicleNumber || '',
      item.vehicleType || '',
    ]
      .join(' ')
      .toLowerCase()
      .includes(q);
  };

  const filteredCustomers = (dirCustomers.length > 0 ? dirCustomers : customers).filter(filterRecord);
  const filteredDrivers = dirDrivers.filter(filterRecord);

  // Merge enriched directory info with admin accounts for Module 13
  const dirById = new Map<number, DirectoryUserRecord>(
    [...dirCustomers, ...dirDrivers].map((d) => [d.id, d])
  );
  const filteredAllUsers = usersList
    .map((u) => {
      const enriched = dirById.get(u.id);
      return {
        ...u,
        status: u.status || (u.isActive ? 'active' : 'blocked'),
        licenseNumber: enriched?.licenseNumber || null,
        vehicleType: enriched?.vehicleType || null,
        vehicleNumber: enriched?.vehicleNumber || null,
        companyName: enriched?.companyName ?? u.companyName ?? null,
      };
    })
    .filter((u) => {
      if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
      return filterRecord(u);
    });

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

        {googleClientConfig && !googleClientConfig.isValid && (
          <div className="p-3.5 bg-amber-50 border border-amber-300 text-amber-950 text-xs rounded-md flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{MISSING_CLIENT_ID_BANNER}</span>
            </div>
            <button
              type="button"
              onClick={() => setActive('settings')}
              className="px-3 py-1.5 bg-[#10243A] text-white text-[11px] font-semibold rounded hover:bg-[#193555] cursor-pointer"
            >
              Open Settings (14)
            </button>
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-lg p-12 flex items-center justify-center">
            <LetterAssemblyLoader size="md" theme="light" label="Loading operations console..." />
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
              <div className="space-y-5">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Total Customers</p>
                    <p className="font-display font-bold text-xl text-[#10243A] tabular-nums">
                      {directoryCounts.totalCustomers}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Total Drivers</p>
                    <p className="font-display font-bold text-xl text-[#10243A] tabular-nums">
                      {directoryCounts.totalDrivers}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Pending Drivers</p>
                    <p className="font-display font-bold text-xl text-amber-700 tabular-nums">
                      {directoryCounts.pendingDrivers}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Blocked Accounts</p>
                    <p className="font-display font-bold text-xl text-rose-700 tabular-nums">
                      {directoryCounts.blockedUsers}
                    </p>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search customers by name, company, email, or phone..."
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-md text-xs"
                    />
                  </div>
                  <select
                    value={userStatusFilter}
                    onChange={(e) => setUserStatusFilter(e.target.value as any)}
                    className="px-3 py-2 border border-slate-300 rounded-md text-xs bg-white"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Company</th>
                        <th className="py-3 px-4">Contact</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Bookings</th>
                        <th className="py-3 px-4 text-right">Billed (AED)</th>
                        <th className="py-3 px-4">Governance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredCustomers.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-500">
                            No matching customer accounts found.
                          </td>
                        </tr>
                      ) : (
                        filteredCustomers.map((c: any) => {
                          const st = c.status || 'active';
                          return (
                            <tr key={c.id}>
                              <td className="py-3 px-4 font-semibold text-[#10243A]">{c.name}</td>
                              <td className="py-3 px-4">{c.companyName || '—'}</td>
                              <td className="py-3 px-4">
                                <p>{c.email}</p>
                                <p className="font-mono text-[11px] text-slate-500">{c.phone || '—'}</p>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-block px-2 py-0.5 border rounded text-[11px] font-semibold capitalize ${statusBadgeClass(
                                    st
                                  )}`}
                                >
                                  {st}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {c.bookingCount ?? 0}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums">
                                {Number(c.totalBilledAed || 0).toFixed(2)}
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void openUserDetail(c.id)}
                                    className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" />
                                    Details
                                  </button>
                                  {st === 'blocked' ? (
                                    <button
                                      type="button"
                                      disabled={actionLoadingId === c.id}
                                      onClick={() => void handleUserStatusAction(c.id, 'unblock')}
                                      className="inline-flex items-center gap-1 px-2 py-1 border border-emerald-300 text-emerald-800 rounded text-[11px] font-semibold hover:bg-emerald-50 cursor-pointer"
                                    >
                                      Unblock
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={actionLoadingId === c.id}
                                      onClick={() => void handleUserStatusAction(c.id, 'block')}
                                      className="inline-flex items-center gap-1 px-2 py-1 border border-amber-300 text-amber-800 rounded text-[11px] font-semibold hover:bg-amber-50 cursor-pointer"
                                    >
                                      Block
                                    </button>
                                  )}
                                  {confirmDeleteUserId === c.id ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={actionLoadingId === c.id}
                                        onClick={() => void handleDeleteUser(c.id)}
                                        className="px-2 py-1 bg-rose-700 text-white rounded text-[11px] font-semibold cursor-pointer"
                                      >
                                        Confirm
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteUserId(null)}
                                        className="px-2 py-1 border border-slate-300 rounded text-[11px] cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserId(c.id)}
                                      className="text-rose-700 hover:underline text-[11px] font-semibold cursor-pointer"
                                    >
                                      Delete
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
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
                      <th className="py-3 px-4">Documents</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {bookingsList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500">
                          No booking requests submitted yet.
                        </td>
                      </tr>
                    ) : (
                      bookingsList.map((b) => {
                        const attachedDocs =
                          b.documents && b.documents.length > 0
                            ? b.documents
                            : b.documentPath
                            ? [
                                {
                                  id: -b.id,
                                  bookingId: b.id,
                                  originalName: b.documentName || b.documentPath,
                                  storedFilename: b.documentPath,
                                  mimeType: 'application/octet-stream',
                                  sizeBytes: 0,
                                  createdAt: b.createdAt,
                                },
                              ]
                            : [];

                        return (
                        <tr key={b.id} className="align-top">
                          <td className="py-3 px-4 font-mono font-semibold text-[#10243A]">
                            <p>{b.bookingRef}</p>
                            {b.jobNumber && (
                              <span className="inline-block mt-1 px-1.5 py-0.5 bg-amber-50 border border-amber-200 text-amber-900 rounded text-[10px]">
                                Job: {b.jobNumber}
                              </span>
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
                              <strong>From:</strong> {displayLocationName(b.pickupLocationName, b.pickupLocation)}
                            </p>
                            <p>
                              <strong>To:</strong> {displayLocationName(b.deliveryLocationName, b.deliveryLocation)}
                            </p>
                            {(b.deliveryContactName || b.deliveryContactPhone) && (
                              <p className="text-[11px] text-slate-600 mt-1">
                                <strong>Delivery Contact:</strong>{' '}
                                {formatDeliveryContactSummary(
                                  b.deliveryContactName,
                                  b.deliveryContactPhone,
                                  b.deliveryContactDesignation
                                )}
                              </p>
                            )}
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
                            {b.loadingTime && (
                              <p className="text-[11px] text-slate-500 font-mono">{b.loadingTime}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 max-w-[220px]">
                            {attachedDocs.length === 0 ? (
                              <span className="text-slate-400">No documents attached</span>
                            ) : (
                              <div className="space-y-1">
                                {attachedDocs.map((doc) => {
                                  const sizeLabel =
                                    doc.sizeBytes > 0
                                      ? doc.sizeBytes < 1024 * 1024
                                        ? `${Math.max(1, Math.round(doc.sizeBytes / 1024))} KB`
                                        : `${(doc.sizeBytes / (1024 * 1024)).toFixed(2)} MB`
                                      : null;
                                  return (
                                    <button
                                      key={`${doc.id}-${doc.storedFilename}`}
                                      type="button"
                                      onClick={() =>
                                        void downloadFileAuth(
                                          `/api/uploads/bookings/${encodeURIComponent(doc.storedFilename)}`,
                                          doc.originalName
                                        )
                                      }
                                      className="flex items-center gap-1.5 text-left text-[11px] text-blue-700 hover:text-blue-900 underline cursor-pointer max-w-full"
                                      title={`Download ${doc.originalName}`}
                                    >
                                      <Download className="w-3 h-3 shrink-0" />
                                      <span className="truncate">{doc.originalName}</span>
                                      {sizeLabel && (
                                        <span className="text-slate-500 no-underline shrink-0 tabular-nums">
                                          ({sizeLabel})
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 space-y-2">
                            <select
                              value={b.status}
                              disabled={bookingActionId === b.id}
                              onChange={async (e) => {
                                setError(null);
                                const res = await apiFetch(`/api/admin/bookings/${b.id}`, {
                                  method: 'PATCH',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ status: e.target.value }),
                                });
                                const data = await safeParseJson(res);
                                if (!res.ok) {
                                  setError(data?.error || 'Failed to update booking status.');
                                  await loadAll();
                                  return;
                                }
                                flash(`Booking ${b.bookingRef} updated.`);
                                await loadAll();
                              }}
                              className="px-2 py-1 border border-slate-300 rounded bg-white text-xs font-semibold"
                            >
                              {[
                                'pending',
                                'Pending Review',
                                'accepted',
                                'rejected',
                                'Quoted',
                                'Confirmed',
                                'Dispatched',
                                'Completed',
                                'cancelled',
                                'Cancelled',
                              ].map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                            {b.status.toLowerCase() === 'accepted' && (
                              <p className="text-[11px] font-semibold text-emerald-700">
                                Accepted{b.acceptedAt ? ` · ${new Date(b.acceptedAt).toLocaleDateString()}` : ''}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4 space-y-1.5">
                            {['pending', 'pending review'].includes((b.status || '').toLowerCase()) && (
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  disabled={bookingActionId === b.id}
                                  onClick={() => void handleAcceptBooking(b)}
                                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-emerald-700 text-white rounded text-[11px] font-semibold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  {bookingActionId === b.id ? 'Saving...' : 'Accept'}
                                </button>
                                <button
                                  type="button"
                                  disabled={bookingActionId === b.id}
                                  onClick={() => void handleRejectBooking(b)}
                                  className="px-2.5 py-1.5 bg-white border border-rose-300 text-rose-700 rounded text-[11px] font-semibold hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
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
                                  pickupLocation: displayLocationName(b.pickupLocationName, b.pickupLocation),
                                  deliveryLocation: displayLocationName(b.deliveryLocationName, b.deliveryLocation),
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
                                  tripRef: b.jobNumber || '',
                                  customerName: b.companyName,
                                  pickupLocation: displayLocationName(b.pickupLocationName, b.pickupLocation),
                                  pickupContact: `${b.customerName} (${b.phone})`,
                                  deliveryLocation: displayLocationName(b.deliveryLocationName, b.deliveryLocation),
                                  dropoffContact: formatDeliveryContactSummary(
                                    b.deliveryContactName,
                                    b.deliveryContactPhone,
                                    b.deliveryContactDesignation
                                  ),
                                  containerSize: b.containerSize,
                                  vehicleRequired: b.truckType || '',
                                  scheduledDate: b.loadingDate,
                                  scheduledTime: b.loadingTime || '09:00',
                                  bookingDocumentIds: (b.documents || []).map((d) => d.id),
                                }));
                                setActive('trips');
                              }}
                              className="block w-full px-2.5 py-1 bg-[#10243A] text-white rounded text-[11px] font-semibold cursor-pointer"
                            >
                              Assign Trip
                            </button>
                          </td>
                        </tr>
                        );
                      })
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
                    setError(null);
                    const pCheck = validateAddressField(
                      newQuote.pickupLocation,
                      'pickup',
                      newQuote.deliveryLocation
                    );
                    const dCheck = validateAddressField(
                      newQuote.deliveryLocation,
                      'delivery',
                      newQuote.pickupLocation
                    );
                    if (!pCheck.valid) {
                      setError(pCheck.error || 'Please enter a valid pickup location.');
                      return;
                    }
                    if (!dCheck.valid) {
                      setError(dCheck.error || 'Please enter a valid delivery location.');
                      return;
                    }
                    const res = await apiFetch('/api/admin/quotations', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        ...newQuote,
                        pickupLocation: pCheck.normalized,
                        pickupLocationName: pCheck.normalized,
                        deliveryLocation: dCheck.normalized,
                        deliveryLocationName: dCheck.normalized,
                        bookingId: newQuote.bookingId ? Number(newQuote.bookingId) : null,
                        baseChargeAed: Number(newQuote.baseChargeAed),
                        additionalChargesAed: Number(newQuote.additionalChargesAed || 0),
                      }),
                    });
                    const data = await safeParseJson(res);
                    if (!res.ok) {
                      setError(data?.error || 'Failed to create quotation.');
                      return;
                    }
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
                    <LocationAutocompleteInput
                      value={newQuote.pickupLocation}
                      placeholder="Enter pickup location"
                      onChange={(txt) => setNewQuote({ ...newQuote, pickupLocation: txt })}
                      inputClassName="text-xs min-h-[38px]"
                    />
                    <LocationAutocompleteInput
                      value={newQuote.deliveryLocation}
                      placeholder="Enter delivery location"
                      onChange={(txt) => setNewQuote({ ...newQuote, deliveryLocation: txt })}
                      inputClassName="text-xs min-h-[38px]"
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
                            {displayLocationName(q.pickupLocationName, q.pickupLocation)} →{' '}
                            {displayLocationName(q.deliveryLocationName, q.deliveryLocation)}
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
                                const res = await sensitiveApiFetch(`/api/admin/fleet/${u.id}`, {
                                  method: 'DELETE',
                                });
                                if (res.ok) {
                                  flash(`Removed ${u.unitCode}.`);
                                  await loadAll();
                                  await refreshSite();
                                } else {
                                  const d = await safeParseJson(res);
                                  if (d?.error) setError(d.error);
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
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Total Drivers</p>
                    <p className="font-display font-bold text-xl text-[#10243A] tabular-nums">
                      {directoryCounts.totalDrivers}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Pending Approval</p>
                    <p className="font-display font-bold text-xl text-amber-700 tabular-nums">
                      {directoryCounts.pendingDrivers}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Active Drivers</p>
                    <p className="font-display font-bold text-xl text-emerald-700 tabular-nums">
                      {dirDrivers.filter((d) => d.status === 'active').length}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Blocked Accounts</p>
                    <p className="font-display font-bold text-xl text-rose-700 tabular-nums">
                      {directoryCounts.blockedUsers}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError(null);
                    setNewDriverPhotoError(null);
                    setNewDriverSubmitting(true);
                    try {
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
                      const data = await safeParseJson(res);
                      if (!res.ok) {
                        setError(data.error || 'Failed to add driver.');
                        return;
                      }
                      const createdDriverId = data.driver?.id;
                      let photoUploadFailedMsg: string | null = null;
                      if (newDriverPhotoFile && createdDriverId) {
                        try {
                          await uploadAdminDriverPhoto(createdDriverId, newDriverPhotoFile);
                        } catch (photoErr: any) {
                          photoUploadFailedMsg =
                            photoErr?.message || 'Driver was created, but photo upload failed.';
                          setNewDriverPhotoError(photoUploadFailedMsg);
                        }
                      }
                      setNewDriver({
                        fullName: '',
                        phone: '',
                        email: '',
                        password: '',
                        licenseNumber: '',
                        vehicleType: '40ft Container Truck',
                        vehicleNumber: '',
                        assignedTruckId: '',
                        notes: '',
                      });
                      setNewDriverPhotoFile(null);
                      if (photoUploadFailedMsg) {
                        setError(
                          `Driver created, but photo could not be uploaded: ${photoUploadFailedMsg}`
                        );
                      } else {
                        flash(
                          newDriverPhotoFile
                            ? 'Driver created with photo and Driver Portal login credentials.'
                            : 'Driver created with Driver Portal login credentials.'
                        );
                      }
                      await loadAll();
                    } catch (err: any) {
                      setError(err?.message || 'Failed to add driver.');
                    } finally {
                      setNewDriverSubmitting(false);
                    }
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
                      placeholder="Strong Password (8+ chars, Aa1) *"
                      value={newDriver.password}
                      onChange={(e) => setNewDriver({ ...newDriver, password: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      placeholder="UAE Driving License No."
                      value={newDriver.licenseNumber}
                      onChange={(e) =>
                        setNewDriver({ ...newDriver, licenseNumber: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md font-mono uppercase"
                    />
                    <select
                      value={newDriver.vehicleType}
                      onChange={(e) => setNewDriver({ ...newDriver, vehicleType: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="40ft Container Truck">40ft Container Truck</option>
                      <option value="20ft Container Truck">20ft Container Truck</option>
                      <option value="Flatbed Trailer">Flatbed Trailer</option>
                      <option value="Skeletal Container Chassis">Skeletal Container Chassis</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Vehicle Plate Number"
                      value={newDriver.vehicleNumber}
                      onChange={(e) =>
                        setNewDriver({ ...newDriver, vehicleNumber: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md font-mono uppercase"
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
                  <DriverPhotoUploader
                    name={newDriver.fullName || 'New Driver'}
                    selectedFile={newDriverPhotoFile}
                    onSelectFile={(f) => {
                      setNewDriverPhotoError(null);
                      setNewDriverPhotoFile(f);
                    }}
                    uploading={newDriverSubmitting && Boolean(newDriverPhotoFile)}
                    externalError={newDriverPhotoError}
                    label="Driver Photo (Optional · JPG, PNG, or WebP · max 5 MB)"
                  />
                  <button
                    type="submit"
                    disabled={newDriverSubmitting}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md cursor-pointer disabled:opacity-60"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {newDriverSubmitting ? 'Saving Driver...' : 'Register Driver (Active)'}
                  </button>
                </form>

                <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search drivers by name, email, phone, license, or plate..."
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-md text-xs"
                    />
                  </div>
                  <select
                    value={userStatusFilter}
                    onChange={(e) => setUserStatusFilter(e.target.value as any)}
                    className="px-3 py-2 border border-slate-300 rounded-md text-xs bg-white"
                  >
                    <option value="all">All Approval Statuses</option>
                    <option value="pending">Pending Approval</option>
                    <option value="active">Active / Approved</option>
                    <option value="blocked">Blocked / Rejected</option>
                  </select>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">Driver</th>
                        <th className="py-3 px-4">Contact</th>
                        <th className="py-3 px-4">License & Vehicle</th>
                        <th className="py-3 px-4">Account Status</th>
                        <th className="py-3 px-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredDrivers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500">
                            No driver accounts match your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredDrivers.map((d) => (
                          <tr key={d.id} className="align-top">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2.5">
                                <DriverAvatar
                                  name={d.name}
                                  photoUrl={d.photoUrl}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#10243A] truncate">{d.name}</p>
                                  {d.fleetStatus && (
                                    <p className="text-[11px] text-slate-500">
                                      Dispatch: {d.fleetStatus}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <p>{d.email}</p>
                              <p className="font-mono text-[11px] text-slate-500">
                                {d.phone || '—'}
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-mono text-[#10243A]">
                                {d.licenseNumber || 'No license on file'}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {d.vehicleType || '—'}
                                {d.vehicleNumber ? ` · ${d.vehicleNumber}` : ''}
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-block px-2 py-0.5 border rounded text-[11px] font-semibold capitalize ${statusBadgeClass(
                                  d.status
                                )}`}
                              >
                                {d.status}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void openUserDetail(d.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  Details
                                </button>
                                {d.status === 'pending' && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={actionLoadingId === d.id}
                                      onClick={() => void handleUserStatusAction(d.id, 'approve')}
                                      className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold hover:bg-emerald-800 cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      disabled={actionLoadingId === d.id}
                                      onClick={() => void handleUserStatusAction(d.id, 'reject')}
                                      className="inline-flex items-center gap-1 px-2 py-1 border border-rose-300 text-rose-700 rounded text-[11px] font-semibold hover:bg-rose-50 cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}
                                {d.status === 'active' && (
                                  <button
                                    type="button"
                                    disabled={actionLoadingId === d.id}
                                    onClick={() => void handleUserStatusAction(d.id, 'block')}
                                    className="inline-flex items-center gap-1 px-2 py-1 border border-amber-300 text-amber-800 rounded text-[11px] font-semibold hover:bg-amber-50 cursor-pointer"
                                  >
                                    <Ban className="w-3 h-3" />
                                    Block
                                  </button>
                                )}
                                {d.status === 'blocked' && (
                                  <button
                                    type="button"
                                    disabled={actionLoadingId === d.id}
                                    onClick={() => void handleUserStatusAction(d.id, 'unblock')}
                                    className="inline-flex items-center gap-1 px-2 py-1 border border-emerald-300 text-emerald-800 rounded text-[11px] font-semibold hover:bg-emerald-50 cursor-pointer"
                                  >
                                    <ShieldOff className="w-3 h-3" />
                                    Unblock
                                  </button>
                                )}
                                {confirmDeleteUserId === d.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={actionLoadingId === d.id}
                                      onClick={() => void handleDeleteUser(d.id)}
                                      className="px-2 py-1 bg-rose-700 text-white rounded text-[11px] font-semibold cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserId(null)}
                                      className="px-2 py-1 border border-slate-300 rounded text-[11px] cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUserId(d.id)}
                                    className="text-rose-700 hover:underline text-[11px] font-semibold px-1 cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 7. TRIP MANAGEMENT & DISPATCH ASSISTANT */}
            {active === 'trips' && (
              <AdminDispatchPanel
                newTrip={newTrip}
                setNewTrip={setNewTrip}
                driversList={driversList}
                fleetList={fleetList}
                bookingsList={bookingsList}
                tripsList={tripsList}
                apiFetch={apiFetch}
                loadAll={loadAll}
                flash={flash}
                setError={setError}
                downloadFileAuth={downloadFileAuth}
                defaultDispatcherName={user.name}
              />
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
                                const res = await sensitiveApiFetch(
                                  `/api/admin/expenses/${ex.id}`,
                                  {
                                    method: 'DELETE',
                                  }
                                );
                                if (res.ok) {
                                  await loadAll();
                                } else {
                                  const d = await safeParseJson(res);
                                  if (d?.error) setError(d.error);
                                }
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
                <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="font-display font-bold text-base text-[#10243A]">
                        Financial Exports & Encrypted Database Backup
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
                        className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 text-[#10243A] rounded-md text-xs font-semibold cursor-pointer"
                      >
                        <DatabaseBackup className="w-4 h-4 text-[#10243A]" />
                        Download DB Backup (JSON)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void downloadFileAuth(
                            '/api/admin/backup?format=encrypted',
                            `gmg-transport-backup-${new Date().toISOString().slice(0, 10)}.enc.json`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10243A] text-white rounded-md text-xs font-semibold cursor-pointer"
                      >
                        <Lock className="w-4 h-4 text-[#D6A83E]" />
                        Encrypted Backup (AES-256)
                      </button>
                      <label className="inline-flex items-center gap-1.5 px-4 py-2 border border-emerald-300 bg-emerald-50 text-emerald-900 rounded-md text-xs font-semibold cursor-pointer">
                        <Upload className="w-4 h-4" />
                        {backupVerifying ? 'Verifying...' : 'Verify Backup Integrity'}
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={(e) => void handleBackupFileVerify(e)}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleSupabasePortalSync()}
                        disabled={supabaseSyncing}
                        className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#D6A83E] bg-[#FFFBEB] text-[#10243A] rounded-md text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`w-4 h-4 text-[#B45309] ${supabaseSyncing ? 'animate-spin' : ''}`}
                        />
                        {supabaseSyncing ? 'Syncing to Supabase...' : 'Sync Portal Data to Supabase'}
                      </button>
                    </div>
                  </div>

                  {supabaseSyncResult && (
                    <div
                      className={`border rounded-md p-4 text-xs ${
                        supabaseSyncResult.error || !supabaseSyncResult.configured
                          ? 'bg-amber-50 border-amber-200 text-amber-900'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          {supabaseSyncResult.error
                            ? supabaseSyncResult.error
                            : !supabaseSyncResult.configured
                              ? 'Supabase credentials are not configured on this server.'
                              : 'Portal Data Synced to Supabase'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setSupabaseSyncResult(null)}
                          className="text-xs underline cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                      {supabaseSyncResult.configured && !supabaseSyncResult.error && (
                        <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {Object.entries(supabaseSyncResult.synced).map(([table, count]) => (
                            <div
                              key={table}
                              className="bg-white/80 border border-emerald-200 rounded px-2.5 py-1.5 flex items-center justify-between"
                            >
                              <span className="font-medium text-slate-700">{table}</span>
                              <span className="font-bold text-emerald-800">{count}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {backupVerifyResult && (
                    <div
                      className={`border rounded-md p-4 text-xs ${
                        backupVerifyResult.valid
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold flex items-center gap-1.5">
                          {backupVerifyResult.valid ? (
                            <ShieldCheck className="w-4 h-4 text-emerald-700" />
                          ) : (
                            <ShieldAlert className="w-4 h-4 text-rose-700" />
                          )}
                          {backupVerifyResult.valid
                            ? `Backup verified (${backupVerifyResult.encrypted ? 'AES-256-GCM encrypted' : 'plaintext JSON'})`
                            : backupVerifyResult.error || 'Backup verification failed.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setBackupVerifyResult(null)}
                          className="text-[11px] underline cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                      {backupVerifyResult.valid && (
                        <div className="mt-2 space-y-1 font-mono text-[11px]">
                          {backupVerifyResult.exportedAt && (
                            <p>Exported: {backupVerifyResult.exportedAt}</p>
                          )}
                          {backupVerifyResult.integritySha256 && (
                            <p className="break-all">
                              SHA-256: {backupVerifyResult.integritySha256}
                            </p>
                          )}
                          {backupVerifyResult.tableCounts && (
                            <p className="text-emerald-800">
                              Tables:{' '}
                              {Object.entries(backupVerifyResult.tableCounts)
                                .map(([k, v]) => `${k}=${v}`)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <PermanentGmailAutoReplyPanel
                  status={autoReplyStatus}
                  onStatusUpdated={(next) => setAutoReplyStatus(next)}
                  onOpenDispatchGmail={() => setActive('gmail')}
                />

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
                            {enq.companyName && (
                              <p className="text-slate-600">{enq.companyName}</p>
                            )}
                            <p>{enq.email} · {enq.phone}</p>
                          </td>
                          <td className="py-3 px-4 max-w-md space-y-1">
                            {enq.serviceType && (
                              <p className="font-semibold text-[#10243A]">{enq.serviceType}</p>
                            )}
                            {(enq.pickupLocationName || enq.pickupLocation || enq.deliveryLocationName || enq.deliveryLocation) && (
                              <p className="text-[11px] font-medium text-[#10243A]">
                                {displayLocationName(enq.pickupLocationName, enq.pickupLocation) || 'UAE Pickup'} &rarr;{' '}
                                {displayLocationName(enq.deliveryLocationName, enq.deliveryLocation) || 'Destination'}
                              </p>
                            )}
                            {(enq.containerSize || enq.containerCount || enq.preferredDate) && (
                              <p className="text-[11px] text-slate-500">
                                {[
                                  enq.containerSize,
                                  typeof enq.containerCount === 'number' && enq.containerCount > 0
                                    ? `${enq.containerCount} container${enq.containerCount > 1 ? 's' : ''}`
                                    : null,
                                  enq.preferredDate ? `Date: ${enq.preferredDate}` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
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
              <div className="space-y-5">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Total Customers</p>
                    <p className="font-display font-bold text-xl text-[#10243A] tabular-nums">
                      {directoryCounts.totalCustomers}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Total Drivers</p>
                    <p className="font-display font-bold text-xl text-[#10243A] tabular-nums">
                      {directoryCounts.totalDrivers}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Pending Drivers</p>
                    <p className="font-display font-bold text-xl text-amber-700 tabular-nums">
                      {directoryCounts.pendingDrivers}
                    </p>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg p-4">
                    <p className="text-xs text-slate-500">Blocked Accounts</p>
                    <p className="font-display font-bold text-xl text-rose-700 tabular-nums">
                      {directoryCounts.blockedUsers}
                    </p>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search by name, email, phone, license, or vehicle plate..."
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-md text-xs"
                    />
                  </div>
                  <select
                    value={userRoleFilter}
                    onChange={(e) => setUserRoleFilter(e.target.value as any)}
                    className="px-3 py-2 border border-slate-300 rounded-md text-xs bg-white"
                  >
                    <option value="all">All Roles</option>
                    <option value="customer">Customer</option>
                    <option value="driver">Driver</option>
                    <option value="admin">Admin</option>
                  </select>
                  <select
                    value={userStatusFilter}
                    onChange={(e) => setUserStatusFilter(e.target.value as any)}
                    className="px-3 py-2 border border-slate-300 rounded-md text-xs bg-white"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="pending">Pending Approval</option>
                    <option value="blocked">Blocked</option>
                  </select>
                </div>

                <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-3 px-4">User</th>
                        <th className="py-3 px-4">Role</th>
                        <th className="py-3 px-4">Driver / Company Details</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Admin Email OTP</th>
                        <th className="py-3 px-4">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredAllUsers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500">
                            No accounts match your search or filters.
                          </td>
                        </tr>
                      ) : (
                        filteredAllUsers.map((u) => (
                          <tr key={u.id} className="align-top">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[#10243A]">{u.name}</p>
                              <p className="text-slate-600">{u.email}</p>
                              {u.phone && (
                                <p className="font-mono text-[11px] text-slate-500">{u.phone}</p>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              {u.id === user.id || u.email.toLowerCase() === 'karansinghgmtpt@gmail.com' ? (
                                <span className="inline-block px-2 py-0.5 rounded bg-[#10243A] text-white text-[11px] font-semibold capitalize">
                                  {u.email.toLowerCase() === 'karansinghgmtpt@gmail.com' ? 'Owner' : u.role}
                                </span>
                              ) : (
                                <select
                                  value={u.role}
                                  onChange={async (e) => {
                                    const res = await apiFetch(`/api/admin/users/${u.id}`, {
                                      method: 'PATCH',
                                      headers: { 'Content-Type': 'application/json' },
                                      body: JSON.stringify({
                                        role: e.target.value,
                                        isActive: u.isActive,
                                        otpEnabled: u.otpEnabled,
                                      }),
                                    });
                                    if (!res.ok) {
                                      const data = await safeParseJson(res);
                                      setError(data.error || 'Failed to update user role.');
                                      return;
                                    }
                                    flash(`Updated role for ${u.email}.`);
                                    await loadAll();
                                  }}
                                  className="px-2 py-1 border border-slate-300 rounded bg-white text-xs capitalize disabled:opacity-60"
                                >
                                  <option value="customer">customer</option>
                                  <option value="driver">driver</option>
                                  <option value="admin">admin</option>
                                </select>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              {u.role === 'driver' ? (
                                <div>
                                  <p className="font-mono text-[#10243A]">
                                    {u.licenseNumber || 'No license'}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {u.vehicleType || '—'}
                                    {u.vehicleNumber ? ` · ${u.vehicleNumber}` : ''}
                                  </p>
                                </div>
                              ) : (
                                <span className="text-slate-600">{u.companyName || '—'}</span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-block px-2 py-0.5 border rounded text-[11px] font-semibold capitalize ${statusBadgeClass(
                                  u.status
                                )}`}
                              >
                                {u.status}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <input
                                type="checkbox"
                                checked={u.otpEnabled}
                                disabled={u.role !== 'admin'}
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
                            <td className="py-3 px-4">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void openUserDetail(u.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-slate-300 rounded text-[11px] font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
                                >
                                  <Eye className="w-3 h-3" />
                                  View
                                </button>
                                {u.status === 'pending' && (
                                  <button
                                    type="button"
                                    disabled={actionLoadingId === u.id}
                                    onClick={() => void handleUserStatusAction(u.id, 'approve')}
                                    className="px-2 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                )}
                                {u.id !== user.id && u.status !== 'blocked' && (
                                  <button
                                    type="button"
                                    disabled={actionLoadingId === u.id}
                                    onClick={() => void handleUserStatusAction(u.id, 'block')}
                                    className="px-2 py-1 border border-amber-300 text-amber-800 rounded text-[11px] font-semibold cursor-pointer"
                                  >
                                    Block
                                  </button>
                                )}
                                {u.status === 'blocked' && (
                                  <button
                                    type="button"
                                    disabled={actionLoadingId === u.id}
                                    onClick={() => void handleUserStatusAction(u.id, 'unblock')}
                                    className="px-2 py-1 border border-emerald-300 text-emerald-800 rounded text-[11px] font-semibold cursor-pointer"
                                  >
                                    Unblock
                                  </button>
                                )}
                                {u.id !== user.id && (
                                  confirmDeleteUserId === u.id ? (
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={actionLoadingId === u.id}
                                        onClick={() => void handleDeleteUser(u.id)}
                                        className="px-2 py-1 bg-rose-700 text-white rounded text-[11px] font-semibold cursor-pointer"
                                      >
                                        Confirm
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteUserId(null)}
                                        className="px-2 py-1 border border-slate-300 rounded text-[11px] cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserId(u.id)}
                                      className="text-rose-700 hover:underline text-[11px] font-semibold px-1 cursor-pointer"
                                    >
                                      Delete
                                    </button>
                                  )
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* 14. SETTINGS */}
            {active === 'settings' && (() => {
              const idleTimeoutRow = settingsRows.find(
                (r) => r.key === 'admin_session_idle_timeout_minutes'
              );
              const requireReauthRow = settingsRows.find(
                (r) => r.key === 'admin_require_reauth_sensitive'
              );
              const idleMinutesVal = idleTimeoutRow?.value || String(Math.round(idleTimeoutSeconds / 60));
              const requireReauthVal =
                (requireReauthRow?.value || 'false').trim().toLowerCase() === 'true';

              const setSettingDraftValue = (key: string, nextVal: string) => {
                setSettingsRows((prev) => {
                  const idx = prev.findIndex((r) => r.key === key);
                  if (idx === -1) return [...prev, { key, value: nextVal }];
                  const copy = [...prev];
                  copy[idx] = { ...copy[idx], value: nextVal };
                  return copy;
                });
              };

              const saveSettingsItems = async (itemsToSave: Array<{ key: string; value: string }>) => {
                setError(null);
                const res = await sensitiveApiFetch('/api/admin/settings', {
                  method: 'PUT',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ items: itemsToSave }),
                });
                const data = await safeParseJson(res);
                if (!res.ok) {
                  setError(data.error || 'Failed to save settings.');
                  return;
                }
                if (Array.isArray(data.settings)) {
                  setSettingsRows(data.settings);
                }
                if (typeof data.idleTimeoutSeconds === 'number') {
                  updateSessionPolicy(data.idleTimeoutSeconds);
                }
                flash('Company VAT, accounting & admin security settings saved.');
                await refreshSite();
                await loadAll();
              };

              return (
              <div className="space-y-6">
                {/* Google Integration (OAuth Client ID, Origins, Diagnostics & Connection) */}
                <GoogleIntegrationPanel
                  sensitiveApiFetch={sensitiveApiFetch}
                  onConfigChanged={refreshGoogleClientConfig}
                />

                {/* Administrator Session & Security Controls */}
                <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                    <div>
                      <h2 className="font-display font-bold text-base text-[#10243A] flex items-center gap-2">
                        <Clock className="w-4 h-4 text-[#D6A83E]" />
                        Administrator Session &amp; Security Policy
                      </h2>
                      <p className="text-xs text-slate-600 mt-1">
                        Current session mode:{' '}
                        <strong className="text-[#10243A]">
                          {persistentSession
                            ? '30-Day Persistent Trusted Device (silent refresh rotation)'
                            : `${formatIdleDurationLabel(idleTimeoutSeconds)} Inactivity Timeout`}
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {confirmSignOutAll ? (
                        <div className="inline-flex items-center gap-2 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-md">
                          <span className="text-[11px] font-semibold text-rose-900">
                            Revoke all browsers &amp; devices?
                          </span>
                          <button
                            type="button"
                            disabled={signingOutAll}
                            onClick={async () => {
                              setSigningOutAll(true);
                              await signOutAllDevices();
                              setSigningOutAll(false);
                              onNavigate('/admin/login');
                            }}
                            className="px-2.5 py-1 bg-rose-700 text-white text-[11px] font-semibold rounded cursor-pointer"
                          >
                            {signingOutAll ? 'Signing out...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmSignOutAll(false)}
                            className="px-2 py-1 border border-slate-300 bg-white text-[11px] rounded cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmSignOutAll(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-rose-300 text-rose-800 bg-rose-50 hover:bg-rose-100 rounded-md text-xs font-semibold cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Sign out of all devices
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-4 space-y-2.5">
                      <label className="block text-xs font-bold text-[#10243A]">
                        Inactivity Timeout (Minutes)
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={5}
                          max={43200}
                          value={idleMinutesVal}
                          onChange={(e) =>
                            setSettingDraftValue('admin_session_idle_timeout_minutes', e.target.value)
                          }
                          className="w-28 px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md"
                        />
                        {[
                          { label: '1h', mins: '60' },
                          { label: '4h', mins: '240' },
                          { label: '8h (Default)', mins: '480' },
                          { label: '24h', mins: '1440' },
                        ].map((preset) => (
                          <button
                            key={preset.mins}
                            type="button"
                            onClick={() =>
                              setSettingDraftValue('admin_session_idle_timeout_minutes', preset.mins)
                            }
                            className={`px-2.5 py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                              idleMinutesVal === preset.mins
                                ? 'bg-[#10243A] text-white border-[#10243A]'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Applies when &quot;Keep me signed in on this device&quot; is unticked.
                        Active clicks, typing, navigation, and API calls reset this timer.
                      </p>
                    </div>

                    <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-4 flex flex-col justify-between gap-3">
                      <label className="flex items-start gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={requireReauthVal}
                          onChange={(e) =>
                            setSettingDraftValue(
                              'admin_require_reauth_sensitive',
                              e.target.checked ? 'true' : 'false'
                            )
                          }
                          className="mt-0.5 rounded border-slate-300 text-[#10243A]"
                        />
                        <span className="text-xs text-[#10243A]">
                          <strong className="block">Require re-login for sensitive actions</strong>
                          <span className="text-[11px] text-slate-500">
                            Prompts for password or authenticator code before changing
                            admin emails/settings, changing passwords, or deleting accounts/fleet.
                          </span>
                        </span>
                      </label>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            void saveSettingsItems([
                              {
                                key: 'admin_session_idle_timeout_minutes',
                                value: idleMinutesVal,
                              },
                              {
                                key: 'admin_require_reauth_sensitive',
                                value: requireReauthVal ? 'true' : 'false',
                              },
                            ])
                          }
                          className="px-4 py-1.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
                        >
                          Save Session Policy
                        </button>
                      </div>
                    </div>
                  </div>

                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveSettingsItems(settingsRows);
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
                        {row.key === 'authorized_admin_emails' && (
                          <p className="mt-1 text-[11px] text-slate-500">
                            Comma-separated list of Google/admin emails allowed to sign into the Admin Portal.
                          </p>
                        )}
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

                <div className="bg-white border border-slate-200 rounded-lg p-6 text-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-2">
                      <Mail className="w-5 h-5 text-[#10243A]" />
                      <div>
                        <h3 className="font-display font-bold text-sm text-[#10243A]">
                          SMTP Authentication & Email Delivery Diagnostics
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Status:{' '}
                          <span
                            className={`font-semibold ${
                              (smtpDiagnostics?.smtpConfigured ?? smtpConfigured)
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {(smtpDiagnostics?.smtpConfigured ?? smtpConfigured)
                              ? 'Connected & Ready'
                              : `Diagnostic Failure (${smtpDiagnostics?.failureCategory || 'unconfigured'})`}
                          </span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={smtpProbing}
                      onClick={async () => {
                        setSmtpProbing(true);
                        setError(null);
                        try {
                          const res = await apiFetch('/api/admin/smtp-diagnostic', {
                            method: 'POST',
                          });
                          const d = await safeParseJson(res);
                          if (res.ok) {
                            setSmtpDiagnostics({
                              smtpConfigured: Boolean(d.smtpConfigured),
                              smtpIssue: d.smtpIssue || null,
                              failureCategory: d.failureCategory || 'unknown',
                              logs: d.logs || [],
                            });
                            setSmtpConfigured(Boolean(d.smtpConfigured));
                            setSmtpIssue(d.smtpIssue || null);
                            flash(
                              d.probe?.sent
                                ? 'Live SMTP connection and login verified.'
                                : `SMTP Probe [${d.probe?.category || 'failed'}]: ${d.probe?.reason || 'Verification failed'}`
                            );
                          }
                        } catch {
                          setError('Unable to run live SMTP diagnostic probe.');
                        } finally {
                          setSmtpProbing(false);
                        }
                      }}
                      className="px-3.5 py-1.5 bg-[#10243A] text-white rounded text-xs font-semibold hover:bg-[#193555] disabled:opacity-60 cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${smtpProbing ? 'animate-spin' : ''}`} />
                      {smtpProbing ? 'Probing SMTP...' : 'Run Live SMTP Probe'}
                    </button>
                  </div>

                  {(smtpDiagnostics?.smtpIssue || smtpIssue) && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-md text-rose-900 space-y-1">
                      <p className="font-semibold uppercase text-[10px] tracking-wider">
                        Detected Category: {smtpDiagnostics?.failureCategory || 'unconfigured'}
                      </p>
                      <p>{smtpDiagnostics?.smtpIssue || smtpIssue}</p>
                    </div>
                  )}

                  {smtpDiagnostics?.logs && smtpDiagnostics.logs.length > 0 ? (
                    <div className="overflow-x-auto border border-slate-200 rounded-md">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-[#F2F5F8] text-[#10243A] border-b border-slate-200">
                          <tr>
                            <th className="py-2 px-3 font-semibold">Timestamp</th>
                            <th className="py-2 px-3 font-semibold">Auth Flow</th>
                            <th className="py-2 px-3 font-semibold">Recipient</th>
                            <th className="py-2 px-3 font-semibold">Category</th>
                            <th className="py-2 px-3 font-semibold">Code</th>
                            <th className="py-2 px-3 font-semibold">Latency</th>
                            <th className="py-2 px-3 font-semibold">Diagnostic Summary</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {smtpDiagnostics.logs.map((entry) => (
                            <tr key={entry.id} className="hover:bg-slate-50/70">
                              <td className="py-2 px-3 font-mono whitespace-nowrap text-slate-500">
                                {new Date(entry.timestamp).toLocaleTimeString()}
                              </td>
                              <td className="py-2 px-3 font-mono font-semibold text-[#10243A]">
                                {entry.flow}
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-600">
                                {entry.recipient}
                              </td>
                              <td className="py-2 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded font-semibold uppercase text-[10px] ${
                                    entry.sent
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : entry.category === 'network_timeout'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {entry.sent ? 'delivered' : entry.category}
                                </span>
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-600">
                                {[entry.smtpCode, entry.responseCode].filter(Boolean).join(' / ') || '—'}
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-600">
                                {entry.durationMs}ms
                              </td>
                              <td className="py-2 px-3 text-slate-700 max-w-md">{entry.summary}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-slate-500">
                      No auth-flow SMTP events logged yet in this session. Trigger a login/signup
                      email or click Run Live SMTP Probe.
                    </p>
                  )}
                </div>

                {securityStatus && (
                  <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                      <div className="flex items-center gap-2">
                        {securityStatus.integrity?.status === 'clean' ? (
                          <ShieldCheck className="w-5 h-5 text-emerald-700" />
                        ) : (
                          <ShieldAlert className="w-5 h-5 text-rose-700" />
                        )}
                        <div>
                          <h3 className="font-display font-bold text-sm text-[#10243A]">
                            Security Monitoring & File Integrity Baseline
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Status:{' '}
                            <span
                              className={`font-semibold ${
                                securityStatus.integrity?.status === 'clean'
                                  ? 'text-emerald-700'
                                  : 'text-rose-700'
                              }`}
                            >
                              {securityStatus.integrity?.status === 'clean'
                                ? 'Clean (Baseline Verified)'
                                : 'Modified Files Detected'}
                            </span>{' '}
                            · {securityStatus.integrity?.monitoredFiles ?? 0} core files monitored
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadAll()}
                        className="px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
                      >
                        Re-verify Integrity
                      </button>
                    </div>

                    {(securityStatus.integrity?.modifiedFiles?.length > 0 ||
                      securityStatus.integrity?.missingFiles?.length > 0) && (
                      <div className="bg-rose-50 border border-rose-200 rounded-md p-3 text-xs text-rose-900 space-y-1">
                        <p className="font-semibold">Integrity Baseline Changes:</p>
                        {securityStatus.integrity?.modifiedFiles?.length > 0 && (
                          <p className="font-mono text-[11px]">
                            Modified: {securityStatus.integrity.modifiedFiles.join(', ')}
                          </p>
                        )}
                        {securityStatus.integrity?.missingFiles?.length > 0 && (
                          <p className="font-mono text-[11px]">
                            Missing: {securityStatus.integrity.missingFiles.join(', ')}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
                      <div className="bg-[#F2F5F8] rounded-md p-3">
                        <p className="text-[11px] text-slate-500">Failed Logins</p>
                        <p className="font-mono font-bold text-lg text-[#10243A]">
                          {securityStatus.counters?.failedLogins ?? 0}
                        </p>
                      </div>
                      <div className="bg-[#F2F5F8] rounded-md p-3">
                        <p className="text-[11px] text-slate-500">Locked Accounts</p>
                        <p className="font-mono font-bold text-lg text-[#10243A]">
                          {securityStatus.counters?.currentlyLockedAccounts ?? 0}
                        </p>
                      </div>
                      <div className="bg-[#F2F5F8] rounded-md p-3">
                        <p className="text-[11px] text-slate-500">Blocked Uploads</p>
                        <p className="font-mono font-bold text-lg text-[#10243A]">
                          {securityStatus.counters?.blockedUploads ?? 0}
                        </p>
                      </div>
                      <div className="bg-[#F2F5F8] rounded-md p-3">
                        <p className="text-[11px] text-slate-500">Unauthorized Probes</p>
                        <p className="font-mono font-bold text-lg text-[#10243A]">
                          {securityStatus.counters?.unauthorizedAttempts ?? 0}
                        </p>
                      </div>
                      <div className="bg-[#F2F5F8] rounded-md p-3">
                        <p className="text-[11px] text-slate-500">Rate Limit Hits</p>
                        <p className="font-mono font-bold text-lg text-[#10243A]">
                          {securityStatus.counters?.rateLimitTriggers ?? 0}
                        </p>
                      </div>
                      <div className="bg-[#F2F5F8] rounded-md p-3">
                        <p className="text-[11px] text-slate-500">Suspicious Requests</p>
                        <p className="font-mono font-bold text-lg text-[#10243A]">
                          {securityStatus.counters?.suspiciousRequests ?? 0}
                        </p>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-600 grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                      <p>
                        <strong>Account Lockout Policy:</strong>{' '}
                        {securityStatus.controls?.accountLockoutPolicy}
                      </p>
                      <p>
                        <strong>Upload Malware &amp; EICAR Scanner:</strong>{' '}
                        {securityStatus.controls?.uploadMalwareScanner ? 'Active' : 'Disabled'}
                        {securityStatus.controls?.clamavEnabled ? ' + ClamAV' : ''}
                      </p>
                      <p>
                        <strong>Encrypted Backup Key:</strong>{' '}
                        {securityStatus.controls?.backupKeyConfigured
                          ? 'Configured'
                          : 'Missing'}
                      </p>
                      <p>
                        <strong>PostgreSQL Row Level Security:</strong>{' '}
                        {securityStatus.controls?.rlsProtectedTables ?? 19} Tables Enforced
                      </p>
                      <p>
                        <strong>Bot Protection (Turnstile):</strong>{' '}
                        {securityStatus.controls?.turnstileConfigured
                          ? 'Active'
                          : 'Optional (Configure in Secrets)'}
                      </p>
                      <p>
                        <strong>SIEM Alert Webhook:</strong>{' '}
                        {securityStatus.controls?.siemWebhookConfigured
                          ? 'Connected'
                          : 'Optional (Configure SECURITY_WEBHOOK_URL)'}
                      </p>
                      <p>
                        <strong>Session Idle Timeout:</strong>{' '}
                        {securityStatus.controls?.sessionIdleTimeout ||
                          '8 hours inactivity auto-logout (30-day persistent device option)'}
                      </p>
                      <p className="md:col-span-2">
                        <strong>HTTP Security Headers:</strong>{' '}
                        {(securityStatus.controls?.headersEnabled || []).join(', ')}
                      </p>
                    </div>

                    {Array.isArray(securityStatus.recentAlerts) &&
                      securityStatus.recentAlerts.length > 0 && (
                        <div className="border-t border-slate-200 pt-3">
                          <p className="text-xs font-semibold text-[#10243A] mb-2">
                            Recent Security Alerts ({securityStatus.recentAlerts.length})
                          </p>
                          <div className="space-y-1.5 max-h-48 overflow-y-auto text-[11px]">
                            {securityStatus.recentAlerts.slice(0, 10).map((al: any) => (
                              <div
                                key={al.id}
                                className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded px-3 py-1.5"
                              >
                                <div>
                                  <span className="font-mono font-semibold text-[#10243A]">
                                    [{String(al.severity || 'info').toUpperCase()}] {al.action}
                                  </span>{' '}
                                  <span className="text-slate-600">
                                    · {al.actorEmail} {al.details ? `(${al.details})` : ''}
                                  </span>
                                </div>
                                <span className="font-mono text-slate-400">
                                  {al.timestamp ? new Date(al.timestamp).toLocaleTimeString() : ''}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>
                )}

                <div className="max-w-2xl">
                  <SecurityCredentialsPanel showTotp={true} />
                </div>

                <form
                  id="set-admin-password"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError(null);
                    if (pwForm.newPassword !== pwForm.confirmPassword) {
                      setError('New password and confirmation do not match.');
                      return;
                    }
                    setPwSubmitting(true);
                    try {
                      const res = await sensitiveApiFetch('/api/auth/change-password', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(pwForm),
                      });
                      const data = await safeParseJson(res);
                      if (!res.ok) {
                        setError(data.error || 'Failed to update password.');
                        return;
                      }
                      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
                      if (user) {
                        const updatedUser = { ...user, hasPassword: true };
                        if (data.token && token?.startsWith('gmg.')) {
                          setSession(data.token, updatedUser);
                        } else {
                          updateUserState(updatedUser);
                        }
                      }
                      flash('Administrator password updated.');
                    } catch (err: any) {
                      setError(err.message || 'Failed to update password.');
                    } finally {
                      setPwSubmitting(false);
                    }
                  }}
                  className={`bg-white border rounded-lg p-6 space-y-4 max-w-2xl ${
                    user?.hasPassword === false
                      ? 'border-[#D6A83E] ring-2 ring-[#D6A83E]/20'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#10243A]" />
                    <h3 className="font-display font-bold text-sm text-[#10243A]">
                      {user?.hasPassword === false
                        ? 'Set Administrator Password'
                        : 'Change Administrator Password'}
                    </h3>
                  </div>
                  {user?.hasPassword === false && (
                    <p className="text-xs text-slate-600">
                      Your admin account currently signs in via Google. Set a password here so you
                      can also sign in with email + password and Email OTP 2FA.
                    </p>
                  )}
                  <div
                    className={`grid grid-cols-1 ${
                      user?.hasPassword === false ? 'md:grid-cols-2' : 'md:grid-cols-3'
                    } gap-3 text-xs`}
                  >
                    {user?.hasPassword !== false && (
                      <input
                        type="password"
                        required
                        placeholder="Current Password *"
                        value={pwForm.currentPassword}
                        onChange={(e) =>
                          setPwForm({ ...pwForm, currentPassword: e.target.value })
                        }
                        className="px-3 py-2 border border-slate-300 rounded-md"
                      />
                    )}
                    <input
                      type="password"
                      required
                      minLength={8}
                      placeholder="New Password (8+ chars, Aa1) *"
                      value={pwForm.newPassword}
                      onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                    <input
                      type="password"
                      required
                      minLength={8}
                      placeholder="Confirm New Password *"
                      value={pwForm.confirmPassword}
                      onChange={(e) =>
                        setPwForm({ ...pwForm, confirmPassword: e.target.value })
                      }
                      className="px-3 py-2 border border-slate-300 rounded-md"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={pwSubmitting}
                    className="px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md disabled:opacity-60 cursor-pointer"
                  >
                    {pwSubmitting
                      ? 'Saving...'
                      : user?.hasPassword === false
                        ? 'Set Administrator Password'
                        : 'Update Password'}
                  </button>
                </form>
              </div>
              );
            })()}

            {active === 'gmail' && (
              <div className="space-y-4">
                <FirestoreErrorBoundary>
                  <GmailWorkspace embedded onOpenSettings={() => setActive('settings')} />
                </FirestoreErrorBoundary>
              </div>
            )}

            {active === 'forms' && (
              <div className="space-y-4">
                <FirestoreErrorBoundary>
                  <FormsWorkspace embedded onOpenSettings={() => setActive('settings')} />
                </FirestoreErrorBoundary>
              </div>
            )}

            {active === 'docs' && (
              <div className="space-y-4">
                <FirestoreErrorBoundary>
                  <DocsWorkspace embedded onOpenSettings={() => setActive('settings')} />
                </FirestoreErrorBoundary>
              </div>
            )}
          </>
        )}

        {/* User Detail Modal */}
        {(selectedUserDetail || detailLoading) && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-5 shadow-lg">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                    Account Inspection
                  </p>
                  <h3 className="font-display font-bold text-lg text-[#10243A]">
                    {detailLoading ? 'Loading profile...' : selectedUserDetail?.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUserDetail(null)}
                  className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!detailLoading && selectedUserDetail && (
                <>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-slate-500">Email</p>
                      <p className="font-semibold text-[#10243A] break-all">
                        {selectedUserDetail.email}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Phone</p>
                      <p className="font-mono font-semibold text-[#10243A]">
                        {selectedUserDetail.phone || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Role</p>
                      <p className="font-semibold text-[#10243A] capitalize">
                        {selectedUserDetail.role}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Account Status</p>
                      <span
                        className={`inline-block mt-0.5 px-2 py-0.5 border rounded text-[11px] font-semibold capitalize ${statusBadgeClass(
                          selectedUserDetail.status
                        )}`}
                      >
                        {selectedUserDetail.status}
                      </span>
                    </div>
                    <div>
                      <p className="text-slate-500">Company</p>
                      <p className="font-semibold text-[#10243A]">
                        {selectedUserDetail.companyName || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Created On</p>
                      <p className="font-mono text-[#10243A]">
                        {selectedUserDetail.createdAt
                          ? new Date(selectedUserDetail.createdAt).toLocaleDateString()
                          : '—'}
                      </p>
                    </div>
                    {selectedUserDetail.role === 'customer' && (
                      <div>
                        <p className="text-slate-500">Total Bookings</p>
                        <p className="font-mono font-semibold text-[#10243A]">
                          {selectedUserDetail.bookingCount ?? 0}
                        </p>
                      </div>
                    )}
                  </div>

                  {selectedUserDetail.role === 'driver' && (
                    <div className="space-y-3">
                      {selectedUserDetail.driver?.id ? (
                        <DriverPhotoUploader
                          name={selectedUserDetail.name}
                          currentPhotoUrl={selectedUserDetail.driver.photoUrl || null}
                          onUploadNow={(file) =>
                            handleModalDriverPhotoUpload(selectedUserDetail.driver.id, file)
                          }
                          onRemove={() =>
                            handleModalDriverPhotoRemove(selectedUserDetail.driver.id)
                          }
                          uploading={modalDriverPhotoUploading}
                          externalError={modalDriverPhotoError}
                          compact
                          label="Driver Profile Photo"
                        />
                      ) : (
                        <div className="flex items-center gap-3 p-3 rounded-md border border-slate-200 bg-[#F8FAFC] text-xs text-slate-500">
                          <DriverAvatar name={selectedUserDetail.name} size="lg" />
                          <span>
                            No dispatch driver record is linked yet; approve this driver first to
                            enable photo uploads.
                          </span>
                        </div>
                      )}
                      <div className="bg-[#F2F5F8] border border-slate-200 rounded-md p-4 space-y-2 text-xs">
                        <p className="font-semibold text-[#10243A]">
                          Driver License & Vehicle Registration
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-slate-500 block">License Number</span>
                            <span className="font-mono font-semibold text-[#10243A]">
                              {selectedUserDetail.driverProfile?.licenseNumber || 'Not provided'}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Vehicle Number</span>
                            <span className="font-mono font-semibold text-[#10243A]">
                              {selectedUserDetail.driverProfile?.vehicleNumber || 'Not provided'}
                            </span>
                          </div>
                          <div className="col-span-2">
                            <span className="text-slate-500 block">Vehicle Type</span>
                            <span className="font-semibold text-[#10243A]">
                              {selectedUserDetail.driverProfile?.vehicleType || 'Not provided'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
                    {selectedUserDetail.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={actionLoadingId === selectedUserDetail.id}
                          onClick={() =>
                            void handleUserStatusAction(selectedUserDetail.id, 'approve')
                          }
                          className="px-3 py-1.5 bg-emerald-700 text-white rounded text-xs font-semibold cursor-pointer"
                        >
                          Approve Driver
                        </button>
                        <button
                          type="button"
                          disabled={actionLoadingId === selectedUserDetail.id}
                          onClick={() =>
                            void handleUserStatusAction(selectedUserDetail.id, 'reject')
                          }
                          className="px-3 py-1.5 border border-rose-300 text-rose-700 rounded text-xs font-semibold cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {selectedUserDetail.id !== user.id &&
                      selectedUserDetail.status !== 'blocked' && (
                        <button
                          type="button"
                          disabled={actionLoadingId === selectedUserDetail.id}
                          onClick={() =>
                            void handleUserStatusAction(selectedUserDetail.id, 'block')
                          }
                          className="px-3 py-1.5 border border-amber-300 text-amber-800 rounded text-xs font-semibold cursor-pointer"
                        >
                          Block User
                        </button>
                      )}
                    {selectedUserDetail.status === 'blocked' && (
                      <button
                        type="button"
                        disabled={actionLoadingId === selectedUserDetail.id}
                        onClick={() =>
                          void handleUserStatusAction(selectedUserDetail.id, 'unblock')
                        }
                        className="px-3 py-1.5 border border-emerald-300 text-emerald-800 rounded text-xs font-semibold cursor-pointer"
                      >
                        Unblock User
                      </button>
                    )}
                    {selectedUserDetail.id !== user.id && (
                      <button
                        type="button"
                        disabled={actionLoadingId === selectedUserDetail.id}
                        onClick={() => void handleDeleteUser(selectedUserDetail.id)}
                        className="px-3 py-1.5 bg-rose-700 text-white rounded text-xs font-semibold cursor-pointer"
                      >
                        Delete User
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        <SensitiveReauthModal
          open={reauthOpen}
          hasPassword={user?.hasPassword}
          onCancel={() => {
            setReauthOpen(false);
            reauthResolverRef.current?.(null);
            reauthResolverRef.current = null;
          }}
          onVerified={(reauthToken) => {
            setReauthOpen(false);
            reauthResolverRef.current?.(reauthToken);
            reauthResolverRef.current = null;
          }}
        />
      </main>
    </div>
  );
}
