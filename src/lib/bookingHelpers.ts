/**
 * Shared booking date/time (Asia/Dubai UTC+04:00), slot capacity, and RFC 5545 .ics helpers.
 */

export const DUBAI_TIME_ZONE = 'Asia/Dubai';
export const MAX_BOOKINGS_PER_SLOT = 3;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns today's YYYY-MM-DD string in Asia/Dubai (UTC+04:00). */
export function getDubaiTodayIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: DUBAI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value || String(now.getUTCFullYear());
  const month = parts.find((p) => p.type === 'month')?.value || String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = parts.find((p) => p.type === 'day')?.value || String(now.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Returns tomorrow's YYYY-MM-DD string in Asia/Dubai (UTC+04:00). */
export function getDubaiTomorrowIso(now: Date = new Date()): string {
  const todayIso = getDubaiTodayIso(now);
  const [y, m, d] = todayIso.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(
    next.getUTCDate()
  ).padStart(2, '0')}`;
}

/** True when `isoDate` is a valid YYYY-MM-DD date strictly before today in Asia/Dubai. */
export function isPastDateInDubai(isoDate: string, now: Date = new Date()): boolean {
  const clean = String(isoDate || '').trim();
  if (!DATE_RE.test(clean)) return true;
  return clean < getDubaiTodayIso(now);
}

/** Formats BK-YYYYMMDD-NNN reference number in Asia/Dubai timezone. */
export function formatBookingReference(sequenceNumber: number, now: Date = new Date()): string {
  const compactDate = getDubaiTodayIso(now).replace(/-/g, '');
  const seq = String(Math.max(1, Math.floor(sequenceNumber))).padStart(3, '0');
  return `BK-${compactDate}-${seq}`;
}

function parseSlotStartHourDubai(timeSlot?: string | null): { hour: number; minute: number } {
  const raw = String(timeSlot || '').trim();
  const match = raw.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!match) return { hour: 9, minute: 0 };
  let hour = Number(match[1]);
  const minute = Number(match[2] || '0');
  const meridiem = (match[3] || '').toLowerCase();
  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) hour = 9;
  if (!Number.isFinite(minute) || minute < 0 || minute > 59) return { hour, minute: 0 };
  return { hour, minute };
}

function toIcsUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}` +
    `${String(date.getUTCMonth() + 1).padStart(2, '0')}` +
    `${String(date.getUTCDate()).padStart(2, '0')}T` +
    `${String(date.getUTCHours()).padStart(2, '0')}` +
    `${String(date.getUTCMinutes()).padStart(2, '0')}` +
    `${String(date.getUTCSeconds()).padStart(2, '0')}Z`
  );
}

function escapeIcsText(value: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Generates an RFC 5545 .ics calendar invite for a booking in Asia/Dubai (UTC+04:00).
 * Defaults to a 2-hour loading/dispatch window if no duration is supplied.
 */
export function buildBookingIcsAttachment(params: {
  bookingRef: string;
  loadingDate: string;
  timeSlot?: string | null;
  pickupLocation: string;
  deliveryLocation: string;
  serviceLabel?: string;
  companyName?: string;
  contactPhone?: string;
  contactEmail?: string;
  status?: 'TENTATIVE' | 'CONFIRMED' | 'CANCELLED';
}): { filename: string; content: string; contentType: string } | null {
  const cleanDate = String(params.loadingDate || '').trim();
  if (!DATE_RE.test(cleanDate)) return null;

  const [y, m, d] = cleanDate.split('-').map(Number);
  const { hour, minute } = parseSlotStartHourDubai(params.timeSlot);
  // Asia/Dubai is always UTC+04:00 (no DST)
  const startUtc = new Date(Date.UTC(y, m - 1, d, hour - 4, minute, 0));
  const endUtc = new Date(startUtc.getTime() + 2 * 60 * 60 * 1000);
  const nowUtc = new Date();

  const summary = `GMG Transport Booking – ${params.bookingRef}${
    params.serviceLabel ? ` (${params.serviceLabel})` : ''
  }`;
  const description = [
    `Booking Reference: ${params.bookingRef}`,
    `Pickup: ${params.pickupLocation}`,
    `Delivery: ${params.deliveryLocation}`,
    params.timeSlot ? `Time Slot (Asia/Dubai): ${params.timeSlot}` : '',
    params.contactPhone ? `Dispatch Phone / WhatsApp: ${params.contactPhone}` : '',
    params.contactEmail ? `Dispatch Email: ${params.contactEmail}` : '',
    'Policy: Free reschedule or cancellation up to 24 hours before pickup.',
  ]
    .filter(Boolean)
    .join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GMG Transport LLC//UAE Booking System//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(params.bookingRef)}@gmgtransport.ae`,
    `DTSTAMP:${toIcsUtcStamp(nowUtc)}`,
    `DTSTART:${toIcsUtcStamp(startUtc)}`,
    `DTEND:${toIcsUtcStamp(endUtc)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(params.pickupLocation)}`,
    `STATUS:${params.status || 'TENTATIVE'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return {
    filename: `booking-${params.bookingRef.replace(/[^a-zA-Z0-9_-]/g, '')}.ics`,
    content: lines.join('\r\n'),
    contentType: 'text/calendar; charset=utf-8',
  };
}
