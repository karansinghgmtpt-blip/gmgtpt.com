// Server-side-only Supabase REST synchronization helper.
// Reads credentials strictly from process.env (never hardcoded or exposed to the client).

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

async function postRowToSupabase(table: string, row: Record<string, unknown>): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg) return;

  const payload: Record<string, unknown> = { ...row };
  const maxAttempts = Object.keys(payload).length + 1;

  try {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      let res: Response;
      try {
        res = await fetch(`${cfg.url}/rest/v1/${encodeURIComponent(table)}`, {
          method: 'POST',
          headers: {
            apikey: cfg.serviceRoleKey,
            Authorization: `Bearer ${cfg.serviceRoleKey}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeout);
      }

      if (res.ok) return;

      const text = await res.text().catch(() => '');
      if (res.status === 400 && text.includes('PGRST204')) {
        const match = text.match(/Could not find the '([^']+)' column/i);
        const missingCol = match?.[1];
        if (missingCol && Object.prototype.hasOwnProperty.call(payload, missingCol)) {
          delete payload[missingCol];
          continue;
        }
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
          `Supabase mirror skipped for "${table}" (HTTP ${res.status}): run GRANT privileges & schema SQL in Supabase SQL Editor. Primary Cloud SQL record was saved.`,
          text.slice(0, 200),
        );
        return;
      }

      warnOnce(
        `${table}:http:${res.status}`,
        `Supabase mirror warning for "${table}" (HTTP ${res.status}):`,
        text.slice(0, 200),
      );
      return;
    }
  } catch (err) {
    warnOnce(`${table}:network`, `Supabase mirror unreachable for "${table}":`, err);
  }
}

export async function syncBookingToSupabase(booking: {
  bookingRef: string;
  customerName: string;
  companyName: string;
  email: string;
  phone: string;
  pickupLocation: string;
  deliveryLocation: string;
  containerSize: string;
  truckType: string;
  loadingDate: string;
  additionalInstructions: string | null;
  status: string;
}): Promise<void> {
  await postRowToSupabase('bookings', {
    booking_ref: booking.bookingRef,
    customer_name: booking.customerName,
    company_name: booking.companyName,
    email: booking.email,
    phone: booking.phone,
    pickup_location: booking.pickupLocation,
    delivery_location: booking.deliveryLocation,
    container_size: booking.containerSize,
    truck_type: booking.truckType,
    loading_date: booking.loadingDate,
    additional_instructions: booking.additionalInstructions,
    status: booking.status,
  });
}

export async function syncEnquiryToSupabase(enquiry: {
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
}): Promise<void> {
  await postRowToSupabase('enquiries', {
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
  });
}
