// Server-side-only Supabase REST synchronization helper.
// Reads credentials strictly from process.env (never hardcoded or exposed to the client).

import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  bookingAlerts,
  bookings,
  customerDocuments,
  drivers,
  driversProfile,
  enquiries,
  expenses,
  fleet,
  invoices,
  payments,
  quotations,
  settings,
  siteContent,
  trips,
  users,
} from '../db/schema.ts';

function normalizeSupabaseUrl(raw: string | undefined): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^[a-z0-9]{15,32}$/i.test(trimmed)) {
    return `https://${trimmed}.supabase.co`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname) return '';
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function getSupabaseConfig(): { url: string; serviceRoleKey: string } | null {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceRoleKey) return null;
  return { url, serviceRoleKey };
}

export function isSupabaseSyncConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

const warnedSyncIssues = new Set<string>();

function warnOnce(key: string, message: string, detail?: unknown): void {
  if (warnedSyncIssues.has(key)) return;
  warnedSyncIssues.add(key);
  if (detail !== undefined) {
    console.warn(message, detail);
  } else {
    console.warn(message);
  }
}

function toIsoString(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

async function upsertRowToSupabase(
  table: string,
  row: Record<string, unknown>,
  conflictColumn?: string
): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;

  const payload: Record<string, unknown> = { ...row };
  const maxAttempts = Object.keys(payload).length + 2;
  let useConflict = Boolean(conflictColumn);

  try {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const query = useConflict && conflictColumn
        ? `?on_conflict=${encodeURIComponent(conflictColumn)}`
        : '';
      const prefer = useConflict && conflictColumn
        ? 'resolution=merge-duplicates,return=minimal'
        : 'return=minimal';

      let res: Response;
      try {
        res = await fetch(`${cfg.url}/rest/v1/${encodeURIComponent(table)}${query}`, {
          method: 'POST',
          headers: {
            apikey: cfg.serviceRoleKey,
            Authorization: `Bearer ${cfg.serviceRoleKey}`,
            'Content-Type': 'application/json',
            Prefer: prefer,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }

      if (res.ok) return true;

      const text = await res.text().catch(() => '');

      if (res.status === 400 && text.includes('PGRST204')) {
        const match = text.match(/Could not find the '([^']+)' column/i);
        const missingCol = match?.[1];
        if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
          delete payload[missingCol];
          continue;
        }
      }

      // If table in Supabase lacks a UNIQUE constraint matching on_conflict (42P10), fall back to PATCH then POST
      if (useConflict && conflictColumn && (text.includes('42P10') || text.includes('ON CONFLICT'))) {
        useConflict = false;
        const matchVal = payload[conflictColumn];
        if (matchVal !== undefined && matchVal !== null && String(matchVal) !== '') {
          const patchCtrl = new AbortController();
          const patchTimer = setTimeout(() => patchCtrl.abort(), 5000);
          try {
            const patchRes = await fetch(
              `${cfg.url}/rest/v1/${encodeURIComponent(table)}?${encodeURIComponent(
                conflictColumn
              )}=eq.${encodeURIComponent(String(matchVal))}`,
              {
                method: 'PATCH',
                headers: {
                  apikey: cfg.serviceRoleKey,
                  Authorization: `Bearer ${cfg.serviceRoleKey}`,
                  'Content-Type': 'application/json',
                  Prefer: 'return=representation',
                },
                body: JSON.stringify(payload),
                signal: patchCtrl.signal,
              }
            );
            if (patchRes.ok) {
              const updatedRows = (await patchRes.json().catch(() => [])) as unknown[];
              if (Array.isArray(updatedRows) && updatedRows.length > 0) {
                return true;
              }
            }
          } finally {
            clearTimeout(patchTimer);
          }
        }
        continue;
      }

      if (
        res.status === 401 ||
        res.status === 403 ||
        res.status === 404 ||
        text.includes('42501') ||
        text.includes('PGRST205')
      ) {
        warnOnce(
          `${table}:${res.status}`,
          `Supabase mirror skipped for "${table}" (HTTP ${res.status}): run schema_and_seed.sql in Supabase SQL Editor. Primary Cloud SQL record was saved.`,
          text.slice(0, 200)
        );
        return false;
      }

      warnOnce(
        `${table}:http:${res.status}`,
        `Supabase mirror warning for "${table}" (HTTP ${res.status}):`,
        text.slice(0, 200)
      );
      return false;
    }
  } catch (err) {
    warnOnce(`${table}:network`, `Supabase mirror unreachable for "${table}":`, err);
  }
  return false;
}

async function deleteRowFromSupabase(
  table: string,
  matchCol: string,
  matchVal: string | number
): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg) return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/${encodeURIComponent(table)}?${encodeURIComponent(
        matchCol
      )}=eq.${encodeURIComponent(String(matchVal))}`,
      {
        method: 'DELETE',
        headers: {
          apikey: cfg.serviceRoleKey,
          Authorization: `Bearer ${cfg.serviceRoleKey}`,
          Prefer: 'return=minimal',
        },
        signal: controller.signal,
      }
    );
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      warnOnce(
        `${table}:delete:${res.status}`,
        `Supabase delete mirror warning for "${table}" (HTTP ${res.status}):`,
        text.slice(0, 200)
      );
    }
  } catch (err) {
    warnOnce(`${table}:delete:network`, `Supabase delete mirror unreachable for "${table}":`, err);
  } finally {
    clearTimeout(timeout);
  }
}

export async function syncUserToSupabase(user: {
  id?: number;
  uid: string;
  email: string;
  name: string;
  companyName?: string | null;
  phone?: string | null;
  role: string;
  status: string;
  emailVerified?: boolean;
  otpEnabled?: boolean;
  totpEnabled?: boolean;
  isActive?: boolean;
  createdAt?: Date | string | null;
}): Promise<boolean> {
  return upsertRowToSupabase(
    'users',
    {
      source_id: user.id ?? null,
      uid: user.uid,
      email: user.email,
      name: user.name,
      company_name: user.companyName ?? null,
      phone: user.phone ?? null,
      role: user.role,
      status: user.status,
      email_verified: Boolean(user.emailVerified),
      otp_enabled: user.otpEnabled ?? true,
      totp_enabled: Boolean(user.totpEnabled),
      is_active: user.isActive ?? true,
      created_at: toIsoString(user.createdAt) || new Date().toISOString(),
    },
    'email'
  );
}

export async function deleteUserFromSupabase(emailOrUid: string, by: 'email' | 'uid' = 'email'): Promise<void> {
  await deleteRowFromSupabase('users', by, emailOrUid);
}

export async function syncDriverToSupabase(
  driver: {
    id?: number;
    fullName: string;
    phone: string;
    email: string;
    status: string;
    notes?: string | null;
    createdAt?: Date | string | null;
  },
  opts?: { userEmail?: string | null; assignedTruckUnitCode?: string | null }
): Promise<boolean> {
  return upsertRowToSupabase(
    'drivers',
    {
      source_id: driver.id ?? null,
      user_email: opts?.userEmail ?? driver.email,
      full_name: driver.fullName,
      phone: driver.phone,
      email: driver.email,
      assigned_truck_unit_code: opts?.assignedTruckUnitCode ?? null,
      status: driver.status,
      notes: driver.notes ?? null,
      created_at: toIsoString(driver.createdAt) || new Date().toISOString(),
    },
    'email'
  );
}

export async function deleteDriverFromSupabase(email: string): Promise<void> {
  await deleteRowFromSupabase('drivers', 'email', email);
}

export async function syncDriverProfileToSupabase(
  profile: {
    id?: number;
    licenseNumber: string;
    vehicleType: string;
    vehicleNumber: string;
    createdAt?: Date | string | null;
    updatedAt?: Date | string | null;
  },
  driverEmail: string
): Promise<boolean> {
  return upsertRowToSupabase(
    'drivers_profile',
    {
      source_id: profile.id ?? null,
      driver_email: driverEmail,
      license_number: profile.licenseNumber,
      vehicle_type: profile.vehicleType,
      vehicle_number: profile.vehicleNumber,
      created_at: toIsoString(profile.createdAt) || new Date().toISOString(),
      updated_at: toIsoString(profile.updatedAt) || new Date().toISOString(),
    },
    'driver_email'
  );
}

export async function deleteDriverProfileFromSupabase(driverEmail: string): Promise<void> {
  await deleteRowFromSupabase('drivers_profile', 'driver_email', driverEmail);
}

export async function syncFleetToSupabase(unit: {
  id?: number;
  unitCode: string;
  title: string;
  truckType: string;
  containerCapacity: string;
  status: string;
  imageUrl: string;
  notes?: string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
}): Promise<boolean> {
  return upsertRowToSupabase(
    'fleet',
    {
      unit_code: unit.unitCode,
      title: unit.title,
      truck_type: unit.truckType,
      container_capacity: unit.containerCapacity,
      status: unit.status,
      image_url: unit.imageUrl,
      notes: unit.notes ?? null,
      created_at: toIsoString(unit.createdAt) || new Date().toISOString(),
      updated_at: toIsoString(unit.updatedAt) || new Date().toISOString(),
    },
    'unit_code'
  );
}

export async function deleteFleetFromSupabase(unitCode: string): Promise<void> {
  await deleteRowFromSupabase('fleet', 'unit_code', unitCode);
}

export async function syncBookingToSupabase(
  booking: {
    id?: number;
    bookingRef: string;
    customerName: string;
    companyName: string;
    email: string;
    phone: string;
    pickupLocation: string;
    pickupLat?: number | null;
    pickupLng?: number | null;
    deliveryLocation: string;
    deliveryLat?: number | null;
    deliveryLng?: number | null;
    estimatedDistanceKm?: number | null;
    estimatedDurationMin?: number | null;
    containerSize: string;
    truckType: string;
    loadingDate: string;
    additionalInstructions: string | null;
    documentName?: string | null;
    status: string;
    createdAt?: Date | string | null;
    updatedAt?: Date | string | null;
  },
  customerEmailOverride?: string | null
): Promise<boolean> {
  return upsertRowToSupabase(
    'bookings',
    {
      source_id: booking.id ?? null,
      booking_ref: booking.bookingRef,
      customer_email: customerEmailOverride ?? booking.email,
      customer_name: booking.customerName,
      company_name: booking.companyName,
      email: booking.email,
      phone: booking.phone,
      pickup_location: booking.pickupLocation,
      pickup_lat: booking.pickupLat ?? null,
      pickup_lng: booking.pickupLng ?? null,
      delivery_location: booking.deliveryLocation,
      delivery_lat: booking.deliveryLat ?? null,
      delivery_lng: booking.deliveryLng ?? null,
      estimated_distance_km: booking.estimatedDistanceKm ?? null,
      estimated_duration_min: booking.estimatedDurationMin ?? null,
      container_size: booking.containerSize,
      truck_type: booking.truckType,
      loading_date: booking.loadingDate,
      additional_instructions: booking.additionalInstructions,
      document_name: booking.documentName ?? null,
      status: booking.status,
      created_at: toIsoString(booking.createdAt) || new Date().toISOString(),
      updated_at: toIsoString(booking.updatedAt) || new Date().toISOString(),
    },
    'booking_ref'
  );
}

export async function syncTripToSupabase(
  trip: {
    id?: number;
    tripRef: string;
    customerName: string;
    pickupLocation: string;
    pickupLat?: number | null;
    pickupLng?: number | null;
    deliveryLocation: string;
    deliveryLat?: number | null;
    deliveryLng?: number | null;
    containerSize: string;
    containerNumber?: string | null;
    scheduledDate: string;
    status: string;
    podPhotoPath?: string | null;
    podNotes?: string | null;
    deliveredAt?: Date | string | null;
    createdAt?: Date | string | null;
    updatedAt?: Date | string | null;
  },
  opts?: {
    bookingRef?: string | null;
    driverEmail?: string | null;
    fleetUnitCode?: string | null;
  }
): Promise<boolean> {
  return upsertRowToSupabase(
    'trips',
    {
      source_id: trip.id ?? null,
      trip_ref: trip.tripRef,
      booking_ref: opts?.bookingRef ?? null,
      driver_email: opts?.driverEmail ?? null,
      fleet_unit_code: opts?.fleetUnitCode ?? null,
      customer_name: trip.customerName,
      pickup_location: trip.pickupLocation,
      pickup_lat: trip.pickupLat ?? null,
      pickup_lng: trip.pickupLng ?? null,
      delivery_location: trip.deliveryLocation,
      delivery_lat: trip.deliveryLat ?? null,
      delivery_lng: trip.deliveryLng ?? null,
      container_size: trip.containerSize,
      container_number: trip.containerNumber ?? null,
      scheduled_date: trip.scheduledDate,
      status: trip.status,
      pod_photo_path: trip.podPhotoPath ?? null,
      pod_notes: trip.podNotes ?? null,
      delivered_at: toIsoString(trip.deliveredAt),
      created_at: toIsoString(trip.createdAt) || new Date().toISOString(),
      updated_at: toIsoString(trip.updatedAt) || new Date().toISOString(),
    },
    'trip_ref'
  );
}

export async function syncQuotationToSupabase(
  q: {
    id?: number;
    quoteNumber: string;
    customerName: string;
    companyName: string;
    customerEmail: string;
    customerPhone?: string | null;
    pickupLocation: string;
    deliveryLocation: string;
    serviceDescription: string;
    baseChargeAed: number;
    additionalChargesAed: number;
    vatApplicable: boolean;
    vatRatePercent: number;
    vatAmountAed: number;
    totalAmountAed: number;
    validUntil: string;
    status: string;
    notes?: string | null;
    createdAt?: Date | string | null;
  },
  bookingRef?: string | null
): Promise<boolean> {
  return upsertRowToSupabase(
    'quotations',
    {
      source_id: q.id ?? null,
      quote_number: q.quoteNumber,
      booking_ref: bookingRef ?? null,
      customer_name: q.customerName,
      company_name: q.companyName,
      customer_email: q.customerEmail,
      customer_phone: q.customerPhone ?? null,
      pickup_location: q.pickupLocation,
      delivery_location: q.deliveryLocation,
      service_description: q.serviceDescription,
      base_charge_aed: q.baseChargeAed,
      additional_charges_aed: q.additionalChargesAed,
      vat_applicable: q.vatApplicable,
      vat_rate_percent: q.vatRatePercent,
      vat_amount_aed: q.vatAmountAed,
      total_amount_aed: q.totalAmountAed,
      valid_until: q.validUntil,
      status: q.status,
      notes: q.notes ?? null,
      created_at: toIsoString(q.createdAt) || new Date().toISOString(),
    },
    'quote_number'
  );
}

export async function syncInvoiceToSupabase(
  inv: {
    id?: number;
    invoiceNumber: string;
    customerName: string;
    companyName: string;
    customerEmail: string;
    pickupLocation: string;
    deliveryLocation: string;
    serviceDescription: string;
    subtotalAed: number;
    vatAmountAed: number;
    totalAmountAed: number;
    paidAmountAed: number;
    dueDate: string;
    status: string;
    createdAt?: Date | string | null;
  },
  opts?: { quoteNumber?: string | null; bookingRef?: string | null }
): Promise<boolean> {
  return upsertRowToSupabase(
    'invoices',
    {
      source_id: inv.id ?? null,
      invoice_number: inv.invoiceNumber,
      quote_number: opts?.quoteNumber ?? null,
      booking_ref: opts?.bookingRef ?? null,
      customer_name: inv.customerName,
      company_name: inv.companyName,
      customer_email: inv.customerEmail,
      pickup_location: inv.pickupLocation,
      delivery_location: inv.deliveryLocation,
      service_description: inv.serviceDescription,
      subtotal_aed: inv.subtotalAed,
      vat_amount_aed: inv.vatAmountAed,
      total_amount_aed: inv.totalAmountAed,
      paid_amount_aed: inv.paidAmountAed,
      due_date: inv.dueDate,
      status: inv.status,
      created_at: toIsoString(inv.createdAt) || new Date().toISOString(),
    },
    'invoice_number'
  );
}

export async function syncPaymentToSupabase(
  payment: {
    id: number;
    amountAed: number;
    paymentMethod: string;
    referenceNo?: string | null;
    paymentDate: string;
    notes?: string | null;
    createdAt?: Date | string | null;
  },
  invoiceNumber?: string | null
): Promise<boolean> {
  return upsertRowToSupabase(
    'payments',
    {
      source_id: payment.id,
      invoice_number: invoiceNumber ?? null,
      amount_aed: payment.amountAed,
      payment_method: payment.paymentMethod,
      reference_no: payment.referenceNo ?? null,
      payment_date: payment.paymentDate,
      notes: payment.notes ?? null,
      created_at: toIsoString(payment.createdAt) || new Date().toISOString(),
    },
    'source_id'
  );
}

export async function syncExpenseToSupabase(
  expense: {
    id: number;
    category: string;
    description: string;
    amountAed: number;
    expenseDate: string;
    createdAt?: Date | string | null;
  },
  fleetUnitCode?: string | null
): Promise<boolean> {
  return upsertRowToSupabase(
    'expenses',
    {
      source_id: expense.id,
      category: expense.category,
      description: expense.description,
      amount_aed: expense.amountAed,
      expense_date: expense.expenseDate,
      fleet_unit_code: fleetUnitCode ?? null,
      created_at: toIsoString(expense.createdAt) || new Date().toISOString(),
    },
    'source_id'
  );
}

export async function deleteExpenseFromSupabase(sourceId: number): Promise<void> {
  await deleteRowFromSupabase('expenses', 'source_id', sourceId);
}

export async function syncEnquiryToSupabase(enquiry: {
  id?: number;
  enquiryType: string;
  name: string;
  companyName: string | null;
  email: string;
  phone: string;
  serviceType: string | null;
  pickupLocation: string | null;
  deliveryLocation: string | null;
  containerSize: string | null;
  message: string;
  status: string;
  createdAt?: Date | string | null;
}): Promise<boolean> {
  return upsertRowToSupabase(
    'enquiries',
    {
      source_id: enquiry.id ?? null,
      enquiry_type: enquiry.enquiryType,
      name: enquiry.name,
      company_name: enquiry.companyName,
      email: enquiry.email,
      phone: enquiry.phone,
      service_type: enquiry.serviceType,
      pickup_location: enquiry.pickupLocation,
      delivery_location: enquiry.deliveryLocation,
      container_size: enquiry.containerSize,
      message: enquiry.message,
      status: enquiry.status,
      created_at: toIsoString(enquiry.createdAt) || new Date().toISOString(),
    },
    enquiry.id ? 'source_id' : undefined
  );
}

export async function syncCustomerDocumentToSupabase(
  doc: {
    id?: number;
    docUid: string;
    title: string;
    category: string;
    folder: string;
    originalFilename: string;
    mimeType: string;
    fileSizeBytes: number;
    storageProvider: string;
    notes?: string | null;
    createdAt?: Date | string | null;
    updatedAt?: Date | string | null;
  },
  opts: {
    customerEmail: string;
    bookingRef?: string | null;
    tripRef?: string | null;
  }
): Promise<boolean> {
  return upsertRowToSupabase(
    'customer_documents',
    {
      source_id: doc.id ?? null,
      doc_uid: doc.docUid,
      customer_email: opts.customerEmail,
      booking_ref: opts.bookingRef ?? null,
      trip_ref: opts.tripRef ?? null,
      title: doc.title,
      category: doc.category,
      folder: doc.folder,
      original_filename: doc.originalFilename,
      mime_type: doc.mimeType,
      file_size_bytes: doc.fileSizeBytes,
      storage_provider: doc.storageProvider,
      notes: doc.notes ?? null,
      created_at: toIsoString(doc.createdAt) || new Date().toISOString(),
      updated_at: toIsoString(doc.updatedAt) || new Date().toISOString(),
    },
    'doc_uid'
  );
}

export async function deleteCustomerDocumentFromSupabase(docUid: string): Promise<void> {
  await deleteRowFromSupabase('customer_documents', 'doc_uid', docUid);
}

export async function syncBookingAlertToSupabase(alert: {
  id: number;
  bookingRef: string;
  email: string;
  active: boolean;
  lastNotifiedStatus?: string | null;
  createdAt?: Date | string | null;
}): Promise<boolean> {
  return upsertRowToSupabase(
    'booking_alerts',
    {
      source_id: alert.id,
      booking_ref: alert.bookingRef,
      email: alert.email,
      active: alert.active,
      last_notified_status: alert.lastNotifiedStatus ?? null,
      created_at: toIsoString(alert.createdAt) || new Date().toISOString(),
    },
    'source_id'
  );
}

export async function syncSiteContentToSupabase(row: {
  key: string;
  title: string;
  value: string;
  updatedAt?: Date | string | null;
}): Promise<boolean> {
  return upsertRowToSupabase(
    'site_content',
    {
      key: row.key,
      title: row.title,
      value: row.value,
      updated_at: toIsoString(row.updatedAt) || new Date().toISOString(),
    },
    'key'
  );
}

export async function syncSettingToSupabase(row: {
  key: string;
  value: string;
  updatedAt?: Date | string | null;
}): Promise<boolean> {
  return upsertRowToSupabase(
    'settings',
    {
      key: row.key,
      value: row.value,
      updated_at: toIsoString(row.updatedAt) || new Date().toISOString(),
    },
    'key'
  );
}

export async function syncAuditLogToSupabase(log: {
  id: number;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: string | null;
  ipAddress?: string | null;
  createdAt?: Date | string | null;
}): Promise<boolean> {
  return upsertRowToSupabase(
    'audit_logs',
    {
      source_id: log.id,
      actor_email: log.actorEmail,
      actor_role: log.actorRole,
      action: log.action,
      entity_type: log.entityType,
      entity_id: log.entityId ?? null,
      details: log.details ?? null,
      ip_address: log.ipAddress ?? null,
      created_at: toIsoString(log.createdAt) || new Date().toISOString(),
    },
    'source_id'
  );
}

export async function syncRelatedEntitiesByIds(ids: {
  bookingId?: number | null;
  driverId?: number | null;
  fleetId?: number | null;
  userId?: number | null;
  quotationId?: number | null;
  invoiceId?: number | null;
}): Promise<{
  bookingRef: string | null;
  driverEmail: string | null;
  fleetUnitCode: string | null;
  userEmail: string | null;
  quoteNumber: string | null;
  invoiceNumber: string | null;
}> {
  const [bRow, dRow, fRow, uRow, qRow, iRow] = await Promise.all([
    ids.bookingId
      ? db.select({ bookingRef: bookings.bookingRef }).from(bookings).where(eq(bookings.id, ids.bookingId)).limit(1)
      : Promise.resolve([]),
    ids.driverId
      ? db.select({ email: drivers.email }).from(drivers).where(eq(drivers.id, ids.driverId)).limit(1)
      : Promise.resolve([]),
    ids.fleetId
      ? db.select({ unitCode: fleet.unitCode }).from(fleet).where(eq(fleet.id, ids.fleetId)).limit(1)
      : Promise.resolve([]),
    ids.userId
      ? db.select({ email: users.email }).from(users).where(eq(users.id, ids.userId)).limit(1)
      : Promise.resolve([]),
    ids.quotationId
      ? db.select({ quoteNumber: quotations.quoteNumber }).from(quotations).where(eq(quotations.id, ids.quotationId)).limit(1)
      : Promise.resolve([]),
    ids.invoiceId
      ? db.select({ invoiceNumber: invoices.invoiceNumber }).from(invoices).where(eq(invoices.id, ids.invoiceId)).limit(1)
      : Promise.resolve([]),
  ]);
  return {
    bookingRef: bRow[0]?.bookingRef ?? null,
    driverEmail: dRow[0]?.email ?? null,
    fleetUnitCode: fRow[0]?.unitCode ?? null,
    userEmail: uRow[0]?.email ?? null,
    quoteNumber: qRow[0]?.quoteNumber ?? null,
    invoiceNumber: iRow[0]?.invoiceNumber ?? null,
  };
}

let activeBackfillPromise: Promise<{ configured: boolean; synced: Record<string, number> }> | null = null;

export async function syncAllPortalDataToSupabase(): Promise<{
  configured: boolean;
  synced: Record<string, number>;
}> {
  if (!isSupabaseSyncConfigured()) {
    return { configured: false, synced: {} };
  }
  if (activeBackfillPromise) {
    return activeBackfillPromise;
  }

  activeBackfillPromise = (async () => {
    const synced: Record<string, number> = {
      users: 0,
      fleet: 0,
      drivers: 0,
      drivers_profile: 0,
      bookings: 0,
      trips: 0,
      quotations: 0,
      invoices: 0,
      payments: 0,
      expenses: 0,
      enquiries: 0,
      customer_documents: 0,
      booking_alerts: 0,
      site_content: 0,
      settings: 0,
      audit_logs: 0,
    };

    try {
      const [
        allUsers,
        allFleet,
        allDrivers,
        allDriverProfiles,
        allBookings,
        allTrips,
        allQuotations,
        allInvoices,
        allPayments,
        allExpenses,
        allEnquiries,
        allDocs,
        allAlerts,
        allSiteContent,
        allSettings,
        recentAuditLogs,
      ] = await Promise.all([
        db.select().from(users),
        db.select().from(fleet),
        db.select().from(drivers),
        db.select().from(driversProfile),
        db.select().from(bookings),
        db.select().from(trips),
        db.select().from(quotations),
        db.select().from(invoices),
        db.select().from(payments),
        db.select().from(expenses),
        db.select().from(enquiries),
        db.select().from(customerDocuments),
        db.select().from(bookingAlerts),
        db.select().from(siteContent),
        db.select().from(settings),
        db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(200),
      ]);

      const userEmailById = new Map(allUsers.map((u) => [u.id, u.email]));
      const fleetCodeById = new Map(allFleet.map((f) => [f.id, f.unitCode]));
      const driverEmailById = new Map(allDrivers.map((d) => [d.id, d.email]));
      const bookingRefById = new Map(allBookings.map((b) => [b.id, b.bookingRef]));
      const tripRefById = new Map(allTrips.map((t) => [t.id, t.tripRef]));
      const quoteNumberById = new Map(allQuotations.map((q) => [q.id, q.quoteNumber]));
      const invoiceNumberById = new Map(allInvoices.map((inv) => [inv.id, inv.invoiceNumber]));

      for (const u of allUsers) {
        if (await syncUserToSupabase(u)) synced.users += 1;
      }
      for (const f of allFleet) {
        if (await syncFleetToSupabase(f)) synced.fleet += 1;
      }
      for (const d of allDrivers) {
        if (
          await syncDriverToSupabase(d, {
            userEmail: d.userId ? userEmailById.get(d.userId) ?? d.email : d.email,
            assignedTruckUnitCode: d.assignedTruckId ? fleetCodeById.get(d.assignedTruckId) ?? null : null,
          })
        ) {
          synced.drivers += 1;
        }
      }
      for (const dp of allDriverProfiles) {
        const email = userEmailById.get(dp.userId);
        if (email && (await syncDriverProfileToSupabase(dp, email))) {
          synced.drivers_profile += 1;
        }
      }
      for (const b of allBookings) {
        if (
          await syncBookingToSupabase(
            b,
            b.customerUserId ? userEmailById.get(b.customerUserId) ?? b.email : b.email
          )
        ) {
          synced.bookings += 1;
        }
      }
      for (const t of allTrips) {
        if (
          await syncTripToSupabase(t, {
            bookingRef: t.bookingId ? bookingRefById.get(t.bookingId) ?? null : null,
            driverEmail: driverEmailById.get(t.driverId) ?? null,
            fleetUnitCode: t.fleetId ? fleetCodeById.get(t.fleetId) ?? null : null,
          })
        ) {
          synced.trips += 1;
        }
      }
      for (const q of allQuotations) {
        if (
          await syncQuotationToSupabase(
            q,
            q.bookingId ? bookingRefById.get(q.bookingId) ?? null : null
          )
        ) {
          synced.quotations += 1;
        }
      }
      for (const inv of allInvoices) {
        if (
          await syncInvoiceToSupabase(inv, {
            quoteNumber: inv.quotationId ? quoteNumberById.get(inv.quotationId) ?? null : null,
            bookingRef: inv.bookingId ? bookingRefById.get(inv.bookingId) ?? null : null,
          })
        ) {
          synced.invoices += 1;
        }
      }
      for (const p of allPayments) {
        if (
          await syncPaymentToSupabase(p, invoiceNumberById.get(p.invoiceId) ?? null)
        ) {
          synced.payments += 1;
        }
      }
      for (const e of allExpenses) {
        if (
          await syncExpenseToSupabase(
            e,
            e.fleetId ? fleetCodeById.get(e.fleetId) ?? null : null
          )
        ) {
          synced.expenses += 1;
        }
      }
      for (const enq of allEnquiries) {
        if (await syncEnquiryToSupabase(enq)) synced.enquiries += 1;
      }
      for (const doc of allDocs) {
        const customerEmail = userEmailById.get(doc.customerUserId);
        if (
          customerEmail &&
          (await syncCustomerDocumentToSupabase(doc, {
            customerEmail,
            bookingRef: doc.bookingId ? bookingRefById.get(doc.bookingId) ?? null : null,
            tripRef: doc.tripId ? tripRefById.get(doc.tripId) ?? null : null,
          }))
        ) {
          synced.customer_documents += 1;
        }
      }
      for (const alert of allAlerts) {
        if (await syncBookingAlertToSupabase(alert)) synced.booking_alerts += 1;
      }
      for (const sc of allSiteContent) {
        if (await syncSiteContentToSupabase(sc)) synced.site_content += 1;
      }
      for (const st of allSettings) {
        if (await syncSettingToSupabase(st)) synced.settings += 1;
      }
      for (const log of recentAuditLogs) {
        if (await syncAuditLogToSupabase(log)) synced.audit_logs += 1;
      }
    } catch (err) {
      warnOnce('backfill:error', 'Supabase portal backfill warning:', err);
    } finally {
      activeBackfillPromise = null;
    }

    return { configured: true, synced };
  })();

  return activeBackfillPromise;
}
