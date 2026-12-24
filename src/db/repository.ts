import { and, asc, desc, eq, gt, inArray, lt, ne, sql } from 'drizzle-orm';
import crypto from 'crypto';
import { db, hasDatabaseConfig, pool } from './index.ts';
import { hashPassword, readCleanEnvSecret } from '../lib/security.ts';
import { syncAuditLogToSupabase, syncUserToSupabase } from '../lib/supabaseSync.ts';
import {
  getAuthorizedAdminEmails,
  getEnvAuthorizedAdminEmails,
  getOwnerEmail,
  isOwnerEmailAddress,
  isPrimaryOwnerEmail,
  parseAdminEmailList,
  PRIMARY_OWNER_EMAIL,
  registerAdminCacheHydrator,
  setDatabaseAuthorizedAdminEmails,
} from '../lib/ownerAccess.ts';
import {
  adminOtps,
  auditLogs,
  authLockouts,
  autoRepliedInquiries,
  bookingAlerts,
  bookingDocuments,
  bookings,
  companyLicenses,
  customerDocuments,
  customerReviews,
  deviceTokens,
  drivers,
  driversProfile,
  enquiries,
  expenses,
  faqItems,
  fleet,
  gmailAutomationState,
  invoices,
  notifications,
  passengerFleet,
  passwordResets,
  payments,
  publicDrivers,
  quotations,
  savedLocations,
  sessionRefreshTokens,
  settings,
  siteContent,
  tripDocuments,
  trips,
  users,
  webauthnCredentials,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;
let schemaBootstrapDone = false;

const SCHEMA_BOOTSTRAP_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  company_name TEXT,
  phone TEXT,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'customer',
  status TEXT NOT NULL DEFAULT 'active',
  password_hash TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  otp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  totp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  totp_secret_encrypted TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  session_version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret_encrypted TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;

CREATE TABLE IF NOT EXISTS webauthn_credentials (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id TEXT NOT NULL UNIQUE,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0,
  transports TEXT,
  device_type TEXT,
  backed_up BOOLEAN NOT NULL DEFAULT FALSE,
  label TEXT NOT NULL DEFAULT 'Passkey',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS drivers_profile (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  license_number TEXT NOT NULL UNIQUE,
  vehicle_type TEXT NOT NULL,
  vehicle_number TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_resets (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_otps (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMP NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_lockouts (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  failures INTEGER NOT NULL DEFAULT 0,
  window_reset_at TIMESTAMP NOT NULL,
  locked_until TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fleet (
  id SERIAL PRIMARY KEY,
  unit_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  truck_type TEXT NOT NULL,
  container_capacity TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Available',
  image_url TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS drivers (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  assigned_truck_id INTEGER REFERENCES fleet(id),
  status TEXT NOT NULL DEFAULT 'Available',
  notes TEXT,
  photo_url TEXT,
  photo_storage_key TEXT,
  photo_storage_provider TEXT,
  photo_updated_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE drivers ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS photo_storage_key TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS photo_storage_provider TEXT;
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS photo_updated_at TIMESTAMP;

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  booking_ref TEXT NOT NULL UNIQUE,
  customer_user_id INTEGER REFERENCES users(id),
  customer_name TEXT NOT NULL,
  company_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  delivery_location TEXT NOT NULL,
  delivery_lat DOUBLE PRECISION,
  delivery_lng DOUBLE PRECISION,
  estimated_distance_km DOUBLE PRECISION,
  estimated_duration_min INTEGER,
  container_size TEXT NOT NULL,
  truck_type TEXT NOT NULL,
  loading_date TEXT NOT NULL,
  loading_time TEXT,
  provider_name TEXT,
  accepted_at TIMESTAMP,
  accepted_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  rejection_reason TEXT,
  additional_instructions TEXT,
  document_name TEXT,
  document_path TEXT,
  status TEXT NOT NULL DEFAULT 'Pending Review',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS loading_time TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS job_number TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS pickup_location_name TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS delivery_location_name TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS delivery_contact_name TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS delivery_contact_phone TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS delivery_contact_designation TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS provider_name TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMP;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS accepted_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
UPDATE bookings SET pickup_location_name = pickup_location WHERE pickup_location_name IS NULL;
UPDATE bookings SET delivery_location_name = delivery_location WHERE delivery_location_name IS NULL;

CREATE TABLE IF NOT EXISTS trips (
  id SERIAL PRIMARY KEY,
  trip_ref TEXT NOT NULL UNIQUE,
  booking_id INTEGER REFERENCES bookings(id),
  driver_id INTEGER NOT NULL REFERENCES drivers(id),
  fleet_id INTEGER REFERENCES fleet(id),
  customer_name TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  delivery_location TEXT NOT NULL,
  delivery_lat DOUBLE PRECISION,
  delivery_lng DOUBLE PRECISION,
  container_size TEXT NOT NULL,
  container_number TEXT,
  scheduled_date TEXT NOT NULL,
  scheduled_time TEXT,
  pickup_contact TEXT,
  dropoff_contact TEXT,
  cargo_description TEXT,
  vehicle_required TEXT,
  vehicle_plate TEXT,
  message_language TEXT,
  cc_email TEXT,
  dispatcher_name TEXT,
  dispatcher_phone TEXT,
  dispatch_log_summary TEXT,
  documents_sent_via TEXT,
  driver_confirmed_at TIMESTAMP,
  status TEXT NOT NULL DEFAULT 'Assigned',
  pod_photo_path TEXT,
  pod_notes TEXT,
  delivered_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE trips ADD COLUMN IF NOT EXISTS pickup_location_name TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS delivery_location_name TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS scheduled_time TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS pickup_contact TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS dropoff_contact TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS cargo_description TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS vehicle_required TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS vehicle_plate TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS message_language TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS cc_email TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS dispatcher_name TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS dispatcher_phone TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS dispatch_log_summary TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS documents_sent_via TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS driver_confirmed_at TIMESTAMP;
UPDATE trips SET pickup_location_name = pickup_location WHERE pickup_location_name IS NULL;
UPDATE trips SET delivery_location_name = delivery_location WHERE delivery_location_name IS NULL;

CREATE TABLE IF NOT EXISTS quotations (
  id SERIAL PRIMARY KEY,
  quote_number TEXT NOT NULL UNIQUE,
  booking_id INTEGER REFERENCES bookings(id),
  customer_name TEXT NOT NULL,
  company_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT,
  pickup_location TEXT NOT NULL,
  delivery_location TEXT NOT NULL,
  service_description TEXT NOT NULL,
  base_charge_aed DOUBLE PRECISION NOT NULL,
  additional_charges_aed DOUBLE PRECISION NOT NULL DEFAULT 0,
  vat_applicable BOOLEAN NOT NULL DEFAULT TRUE,
  vat_rate_percent DOUBLE PRECISION NOT NULL DEFAULT 5,
  vat_amount_aed DOUBLE PRECISION NOT NULL,
  total_amount_aed DOUBLE PRECISION NOT NULL,
  valid_until TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Draft',
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE quotations ADD COLUMN IF NOT EXISTS pickup_location_name TEXT;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS delivery_location_name TEXT;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS pickup_lat DOUBLE PRECISION;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS pickup_lng DOUBLE PRECISION;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS delivery_lat DOUBLE PRECISION;
ALTER TABLE quotations ADD COLUMN IF NOT EXISTS delivery_lng DOUBLE PRECISION;
UPDATE quotations SET pickup_location_name = pickup_location WHERE pickup_location_name IS NULL;
UPDATE quotations SET delivery_location_name = delivery_location WHERE delivery_location_name IS NULL;

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  invoice_number TEXT NOT NULL UNIQUE,
  quotation_id INTEGER REFERENCES quotations(id),
  booking_id INTEGER REFERENCES bookings(id),
  customer_name TEXT NOT NULL,
  company_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  pickup_location TEXT NOT NULL,
  delivery_location TEXT NOT NULL,
  service_description TEXT NOT NULL,
  subtotal_aed DOUBLE PRECISION NOT NULL,
  vat_amount_aed DOUBLE PRECISION NOT NULL,
  total_amount_aed DOUBLE PRECISION NOT NULL,
  paid_amount_aed DOUBLE PRECISION NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Unpaid',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS pickup_location_name TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS delivery_location_name TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS pickup_lat DOUBLE PRECISION;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS pickup_lng DOUBLE PRECISION;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS delivery_lat DOUBLE PRECISION;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS delivery_lng DOUBLE PRECISION;
UPDATE invoices SET pickup_location_name = pickup_location WHERE pickup_location_name IS NULL;
UPDATE invoices SET delivery_location_name = delivery_location WHERE delivery_location_name IS NULL;

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id),
  amount_aed DOUBLE PRECISION NOT NULL,
  payment_method TEXT NOT NULL,
  reference_no TEXT,
  payment_date TEXT NOT NULL,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_aed DOUBLE PRECISION NOT NULL,
  expense_date TEXT NOT NULL,
  fleet_id INTEGER REFERENCES fleet(id),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS enquiries (
  id SERIAL PRIMARY KEY,
  enquiry_type TEXT NOT NULL,
  name TEXT NOT NULL,
  company_name TEXT,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  service_type TEXT,
  pickup_location TEXT,
  delivery_location TEXT,
  container_size TEXT,
  container_count INTEGER,
  preferred_date TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'New',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS container_count INTEGER;
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS preferred_date TEXT;
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS pickup_location_name TEXT;
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS delivery_location_name TEXT;
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS pickup_lat DOUBLE PRECISION;
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS pickup_lng DOUBLE PRECISION;
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS delivery_lat DOUBLE PRECISION;
ALTER TABLE enquiries ADD COLUMN IF NOT EXISTS delivery_lng DOUBLE PRECISION;
UPDATE enquiries SET pickup_location_name = pickup_location WHERE pickup_location_name IS NULL AND pickup_location IS NOT NULL;
UPDATE enquiries SET delivery_location_name = delivery_location WHERE delivery_location_name IS NULL AND delivery_location IS NOT NULL;

CREATE TABLE IF NOT EXISTS site_content (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  value TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS settings (
  id SERIAL PRIMARY KEY,
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details TEXT,
  ip_address TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS booking_alerts (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  booking_ref TEXT NOT NULL,
  email TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  unsubscribe_token TEXT NOT NULL UNIQUE,
  last_notified_status TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_documents (
  id SERIAL PRIMARY KEY,
  doc_uid TEXT NOT NULL UNIQUE,
  customer_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
  trip_id INTEGER REFERENCES trips(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  folder TEXT NOT NULL DEFAULT 'General',
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  storage_provider TEXT NOT NULL DEFAULT 'vault',
  storage_path TEXT NOT NULL,
  firebase_download_url TEXT,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS passenger_fleet (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  image_url TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  capacity_en TEXT NOT NULL,
  capacity_ar TEXT NOT NULL,
  desc_en TEXT NOT NULL,
  desc_ar TEXT NOT NULL,
  alt_text TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public_drivers (
  id SERIAL PRIMARY KEY,
  driver_code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  photo_url TEXT,
  license_number TEXT,
  phone TEXT,
  exp_years INTEGER NOT NULL,
  languages_en TEXT NOT NULL,
  languages_ar TEXT NOT NULL,
  bio_en TEXT NOT NULL,
  bio_ar TEXT NOT NULL,
  accent_hue TEXT NOT NULL DEFAULT '#16355B',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE public_drivers ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE public_drivers ADD COLUMN IF NOT EXISTS license_number TEXT;
ALTER TABLE public_drivers ADD COLUMN IF NOT EXISTS phone TEXT;

CREATE TABLE IF NOT EXISTS customer_reviews (
  id SERIAL PRIMARY KEY,
  review_slug TEXT NOT NULL UNIQUE,
  reviewer_name TEXT NOT NULL,
  role_en TEXT NOT NULL,
  role_ar TEXT NOT NULL,
  quote_en TEXT NOT NULL,
  quote_ar TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 5,
  is_featured BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS faq_items (
  id SERIAL PRIMARY KEY,
  faq_key TEXT NOT NULL UNIQUE,
  question_en TEXT NOT NULL,
  answer_en TEXT NOT NULL,
  question_ar TEXT,
  answer_ar TEXT,
  category TEXT NOT NULL DEFAULT 'General',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS company_licenses (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title_en TEXT NOT NULL,
  title_ar TEXT NOT NULL,
  detail_en TEXT NOT NULL,
  detail_ar TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
  booking_ref TEXT,
  type TEXT NOT NULL DEFAULT 'booking_status',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notifications_unique_booking_accepted
  ON notifications (user_id, booking_id, type)
  WHERE type = 'booking_accepted' AND booking_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS device_tokens (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL DEFAULT 'web',
  user_agent TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS booking_documents (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  original_name TEXT NOT NULL,
  stored_filename TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trip_documents (
  id SERIAL PRIMARY KEY,
  trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  doc_category TEXT NOT NULL,
  original_name TEXT NOT NULL,
  attachment_filename TEXT NOT NULL,
  stored_filename TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS saved_locations (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL UNIQUE,
  address TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  category TEXT NOT NULL DEFAULT 'custom',
  use_count INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auto_replied_inquiries (
  id SERIAL PRIMARY KEY,
  dedupe_key TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  sender_name TEXT,
  external_message_id TEXT,
  thread_id TEXT,
  subject TEXT,
  status TEXT NOT NULL DEFAULT 'sent',
  skip_reason TEXT,
  attempt_count INTEGER NOT NULL DEFAULT 1,
  last_error TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

ALTER TABLE auto_replied_inquiries
  ADD COLUMN IF NOT EXISTS attempt_count INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS last_error TEXT;

CREATE TABLE IF NOT EXISTS gmail_automation_state (
  id SERIAL PRIMARY KEY,
  mailbox_email TEXT NOT NULL UNIQUE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  encrypted_refresh_token TEXT,
  encrypted_access_token TEXT,
  access_token_expires_at TIMESTAMP,
  token_status TEXT NOT NULL DEFAULT 'needs_connection',
  token_error TEXT,
  last_history_id TEXT,
  watch_expiration TIMESTAMP,
  watch_topic TEXT,
  watch_error TEXT,
  vacation_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  vacation_updated_at TIMESTAMP,
  last_checked_at TIMESTAMP,
  last_reply_sent_at TIMESTAMP,
  poller_running BOOLEAN NOT NULL DEFAULT FALSE,
  poller_last_heartbeat_at TIMESTAMP,
  revoked_alert_sent_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS session_refresh_tokens (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  session_version INTEGER NOT NULL DEFAULT 1,
  user_agent TEXT,
  expires_at TIMESTAMP NOT NULL,
  revoked_at TIMESTAMP,
  last_used_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
`;

async function ensureSchemaBootstrap(): Promise<void> {
  if (!hasDatabaseConfig()) {
    throw new Error('DATABASE_NOT_CONFIGURED');
  }
  if (schemaBootstrapDone) return;

  const check = await pool.query<{
    u: string | null;
    l: string | null;
    c: string | null;
    n: string | null;
    dt: string | null;
    bd: string | null;
    td: string | null;
    sl: string | null;
    ari: string | null;
    gas: string | null;
    srt: string | null;
    col: number | null;
    jobCol: number | null;
    bkLocCol: number | null;
    bkDelContactCol: number | null;
    trpCol: number | null;
    qtLocCol: number | null;
    invLocCol: number | null;
    enqCol: number | null;
    enqLocCol: number | null;
    pubDrvCol: number | null;
    ariAttCol: number | null;
    uSessVerCol: number | null;
    uAvatarCol: number | null;
    drvPhotoUrlCol: number | null;
    drvPhotoKeyCol: number | null;
    drvPhotoProvCol: number | null;
    drvPhotoUpdCol: number | null;
  }>(
    `SELECT
       to_regclass('public.users') AS u,
       to_regclass('public.auth_lockouts') AS l,
       to_regclass('public.company_licenses') AS c,
       to_regclass('public.notifications') AS n,
       to_regclass('public.device_tokens') AS dt,
       to_regclass('public.booking_documents') AS bd,
       to_regclass('public.trip_documents') AS td,
       to_regclass('public.saved_locations') AS sl,
       to_regclass('public.auto_replied_inquiries') AS ari,
       to_regclass('public.gmail_automation_state') AS gas,
       to_regclass('public.session_refresh_tokens') AS srt,
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'loading_time' LIMIT 1) AS col,
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'job_number' LIMIT 1) AS "jobCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'pickup_location_name' LIMIT 1) AS "bkLocCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'delivery_contact_name' LIMIT 1) AS "bkDelContactCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'trips' AND column_name = 'dispatch_log_summary' LIMIT 1) AS "trpCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'quotations' AND column_name = 'pickup_location_name' LIMIT 1) AS "qtLocCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoices' AND column_name = 'pickup_location_name' LIMIT 1) AS "invLocCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'enquiries' AND column_name = 'preferred_date' LIMIT 1) AS "enqCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'enquiries' AND column_name = 'pickup_location_name' LIMIT 1) AS "enqLocCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'public_drivers' AND column_name = 'license_number' LIMIT 1) AS "pubDrvCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'auto_replied_inquiries' AND column_name = 'attempt_count' LIMIT 1) AS "ariAttCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'session_version' LIMIT 1) AS "uSessVerCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'avatar_url' LIMIT 1) AS "uAvatarCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'drivers' AND column_name = 'photo_url' LIMIT 1) AS "drvPhotoUrlCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'drivers' AND column_name = 'photo_storage_key' LIMIT 1) AS "drvPhotoKeyCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'drivers' AND column_name = 'photo_storage_provider' LIMIT 1) AS "drvPhotoProvCol",
       (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'drivers' AND column_name = 'photo_updated_at' LIMIT 1) AS "drvPhotoUpdCol"`
  );
  const row = check.rows[0];
  if (
    row?.u &&
    row?.l &&
    row?.c &&
    row?.n &&
    row?.dt &&
    row?.bd &&
    row?.td &&
    row?.sl &&
    row?.ari &&
    row?.gas &&
    row?.srt &&
    row?.col === 1 &&
    row?.jobCol === 1 &&
    row?.bkLocCol === 1 &&
    row?.bkDelContactCol === 1 &&
    row?.trpCol === 1 &&
    row?.qtLocCol === 1 &&
    row?.invLocCol === 1 &&
    row?.enqCol === 1 &&
    row?.enqLocCol === 1 &&
    row?.pubDrvCol === 1 &&
    row?.ariAttCol === 1 &&
    row?.uSessVerCol === 1 &&
    row?.uAvatarCol === 1 &&
    row?.drvPhotoUrlCol === 1 &&
    row?.drvPhotoKeyCol === 1 &&
    row?.drvPhotoProvCol === 1 &&
    row?.drvPhotoUpdCol === 1
  ) {
    schemaBootstrapDone = true;
    return;
  }

  await pool.query(SCHEMA_BOOTSTRAP_SQL);
  schemaBootstrapDone = true;
}

export const DEFAULT_QUICK_PICK_LOCATIONS: Array<{
  name: string;
  address: string;
  lat: number;
  lng: number;
}> = [
  { name: 'Jebel Ali Port (Gate 7 / Terminal 2), Dubai', address: 'Jebel Ali Port, Dubai, UAE', lat: 25.0044, lng: 55.0605 },
  { name: 'Dubai Industrial City, Dubai', address: 'Dubai Industrial City, Dubai, UAE', lat: 24.8533, lng: 55.0706 },
  { name: 'Al Quoz Industrial Area, Dubai', address: 'Al Quoz Industrial Area, Dubai, UAE', lat: 25.1342, lng: 55.2314 },
  { name: 'KIZAD (Khalifa Industrial Zone), Abu Dhabi', address: 'Khalifa Industrial Zone (KIZAD), Abu Dhabi, UAE', lat: 24.7694, lng: 54.6852 },
  { name: 'Mussafah Industrial Area, Abu Dhabi', address: 'Mussafah Industrial Area, Abu Dhabi, UAE', lat: 24.3552, lng: 54.5028 },
  { name: 'Sharjah Industrial Area 6, Sharjah', address: 'Sharjah Industrial Area 6, Sharjah, UAE', lat: 25.3025, lng: 55.4192 },
  { name: 'Ajman Industrial Area, Ajman', address: 'Ajman Industrial Area, Ajman, UAE', lat: 25.3888, lng: 55.4796 },
  { name: 'Al Hamra Industrial Zone, Ras Al Khaimah', address: 'Al Hamra Industrial Zone, Ras Al Khaimah, UAE', lat: 25.6915, lng: 55.7889 },
  { name: 'Port of Fujairah, Fujairah', address: 'Port of Fujairah, Fujairah, UAE', lat: 25.1636, lng: 56.3578 },
  { name: 'Umm Al Quwain Industrial Area, UAQ', address: 'Umm Al Quwain Industrial Area, UAQ, UAE', lat: 25.5245, lng: 55.5736 },
  { name: 'Muscat Port (Port Sultan Qaboos Yard), Oman', address: 'Port Sultan Qaboos, Muscat, Oman', lat: 23.6267, lng: 58.5698 },
  { name: 'Salalah Port (Port Yard), Oman', address: 'Port of Salalah, Dhofar, Oman', lat: 16.9531, lng: 54.0067 },
  { name: 'Sohar Port (Port Yard), Oman', address: 'Sohar Port and Freezone, Oman', lat: 24.5131, lng: 56.6094 },
  { name: 'Duqm Port (Port Yard), Oman', address: 'Port of Duqm, Al Wusta, Oman', lat: 19.6712, lng: 57.7058 },
];

export async function ensureInitialSeed(): Promise<void> {
  if (!hasDatabaseConfig()) {
    throw new Error('DATABASE_NOT_CONFIGURED');
  }
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        await ensureSchemaBootstrap();
        const existingFleet = await db.select({ id: fleet.id }).from(fleet).limit(1);
        if (existingFleet.length === 0) {
          await db.insert(fleet).values([
            {
              unitCode: 'GMG-UNIT-01',
              title: '40ft Container Prime Mover & Skeletal Chassis',
              truckType: '40ft Container Truck',
              containerCapacity: '40ft / 20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
              notes: 'Port-to-warehouse intermodal haulage unit',
            },
            {
              unitCode: 'GMG-UNIT-02',
              title: '40ft Container Prime Mover & Skeletal Chassis',
              truckType: '40ft Container Truck',
              containerCapacity: '40ft / 20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/hero_dubai_container_truck_1795545269245.jpg',
              notes: 'Jebel Ali & KIZAD corridor operations',
            },
            {
              unitCode: 'GMG-UNIT-03',
              title: '40ft Container Prime Mover & Skeletal Chassis',
              truckType: '40ft Container Truck',
              containerCapacity: '40ft / 20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
              notes: 'Long-haul Emirates inter-city container unit',
            },
            {
              unitCode: 'GMG-UNIT-04',
              title: '20ft Container Transport Truck',
              truckType: '20ft Container Truck',
              containerCapacity: '20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
              notes: 'High-turnaround 20ft port & empty shifting unit',
            },
            {
              unitCode: 'GMG-UNIT-05',
              title: '20ft Container Transport Truck',
              truckType: '20ft Container Truck',
              containerCapacity: '20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
              notes: 'Dubai & Sharjah industrial park container unit',
            },
            {
              unitCode: 'GMG-UNIT-06',
              title: '20ft Container Transport Truck',
              truckType: '20ft Container Truck',
              containerCapacity: '20ft',
              status: 'Available',
              imageUrl: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
              notes: 'Warehouse-to-warehouse 20ft dedicated unit',
            },
            {
              unitCode: 'GMG-UNIT-07',
              title: '40ft Flatbed Semi-Trailer Truck',
              truckType: 'Flatbed Trailer',
              containerCapacity: '20ft / 40ft / Open Cargo',
              status: 'Available',
              imageUrl: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg',
              notes: 'Steel, machinery & oversized commercial cargo',
            },
            {
              unitCode: 'GMG-UNIT-08',
              title: '40ft Flatbed Semi-Trailer Truck',
              truckType: 'Flatbed Trailer',
              containerCapacity: '20ft / 40ft / Open Cargo',
              status: 'Available',
              imageUrl: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg',
              notes: 'Industrial material & Mussafah corridor transport',
            },
            {
              unitCode: 'GMG-UNIT-09',
              title: 'Heavy Prime Mover & Multi-Axle Chassis',
              truckType: '40ft Container Truck',
              containerCapacity: '20ft / 40ft',
              status: 'Available',
              imageUrl: '/src/assets/images/about_warehouse_logistics_1795545270625.jpg',
              notes: 'Heavy container & commercial freight unit',
            },
          ]);
        }

        const defaultSettings = [
          { key: 'company_name', value: 'GMG TRANSPORT LLC' },
          { key: 'established_year', value: '2022' },
          { key: 'vat_enabled', value: 'true' },
          { key: 'vat_rate_percent', value: '5' },
          { key: 'currency', value: 'AED' },
          { key: 'trn_number', value: '104022334700003' },
          { key: 'invoice_prefix', value: 'GMG-INV' },
          { key: 'quote_prefix', value: 'GMG-QT' },
          { key: 'admin_notification_email', value: getOwnerEmail() },
          { key: 'authorized_admin_emails', value: getEnvAuthorizedAdminEmails().join(', ') },
          { key: 'whatsapp_number', value: process.env.WHATSAPP_NUMBER || '971502728715' },
          { key: 'office_location', value: 'Dubai, United Arab Emirates' },
          {
            key: 'admin_session_idle_timeout_minutes',
            value:
              process.env.ADMIN_SESSION_IDLE_TIMEOUT_MINUTES ||
              process.env.SESSION_IDLE_TIMEOUT_MINUTES ||
              '480',
          },
          { key: 'admin_require_reauth_sensitive', value: 'false' },
        ];
        for (const item of defaultSettings) {
          await db
            .insert(settings)
            .values(item)
            .onConflictDoNothing({ target: settings.key });
        }

        const defaultContent = [
          {
            key: 'hero_headline',
            title: 'Hero Headline',
            value: 'MOVING DUBAI. CONNECTING BUSINESSES.',
          },
          {
            key: 'hero_subtitle',
            title: 'Hero Subtitle',
            value: 'Your Reliable Transportation Partner Across the UAE.',
          },
          {
            key: 'secondary_tagline',
            title: 'Secondary Tagline',
            value: 'YOUR TRUSTED LOGISTICS PARTNER.',
          },
          {
            key: 'about_intro',
            title: 'About Introduction',
            value:
              'Established in 2022 in the United Arab Emirates, GMG TRANSPORT LLC provides dependable container haulage, port-to-warehouse freight movement, and flatbed cargo transport across all seven Emirates.',
          },
          {
            key: 'contact_phone',
            title: 'Operations Phone',
            value: '+971 50 272 8715',
          },
          {
            key: 'contact_email',
            title: 'Operations Email',
            value: 'gmgtpt2022@gmail.com',
          },
          {
            key: 'office_address',
            title: 'Office Address',
            value: 'Dubai, United Arab Emirates (Operations across Jebel Ali, KIZAD & Mussafah)',
          },
          {
            key: 'sharjah_hub_address',
            title: 'Sharjah Operations Hub (EN)',
            value: 'Sharjah Industrial Area 12, UAE (Serving Dubai & All 7 Emirates)',
          },
          {
            key: 'sharjah_hub_address_ar',
            title: 'Sharjah Operations Hub (AR)',
            value: 'المنطقة الصناعية 12، الشارقة، الإمارات العربية المتحدة',
          },
          {
            key: 'working_hours_en',
            title: 'Working Hours (EN)',
            value: 'Trip Dispatch: Open 24/7 · Office Desk: Mon–Sun 08:00 AM – 08:00 PM GST',
          },
          {
            key: 'working_hours_ar',
            title: 'Working Hours (AR)',
            value: 'عمليات النقل والتنسيق: يومياً 24 ساعة · المكتب: 08:00 ص – 08:00 م',
          },
        ];
        for (const item of defaultContent) {
          await db
            .insert(siteContent)
            .values(item)
            .onConflictDoNothing({ target: siteContent.key });
        }

        const defaultPassengerFleet = [
          {
            slug: 'suv',
            imageUrl: '/src/assets/images/fleet_executive_suv_1796136050614.jpg',
            nameEn: 'Executive Luxury SUV',
            nameAr: 'سيارة دفع رباعي تنفيذية',
            capacityEn: 'Up to 6 Passengers · 5 Bags',
            capacityAr: 'حتى 6 ركاب · 5 حقائب',
            descEn: 'Ideal for airport arrivals, executive meetings, and private UAE family transfers.',
            descAr: 'مثالية لاستقبال المطار واجتماعات الأعمال والنقل العائلي الخاص.',
            altText: 'GMG Transport LLC dark navy executive passenger SUV at a UAE hotel entrance',
            sortOrder: 1,
          },
          {
            slug: 'van',
            imageUrl: '/src/assets/images/fleet_passenger_van_1796136051249.jpg',
            nameEn: '14-Seater Sprinter Van',
            nameAr: 'فان سبرنتر 14 راكباً',
            capacityEn: 'Up to 14 Passengers · High Roof',
            capacityAr: 'حتى 14 راكباً · سقف مرتفع',
            descEn: 'Spacious reclining seats and dual A/C for corporate teams and airport groups.',
            descAr: 'مقاعد مريحة وتكييف مزدوج لفرق العمل والمجموعات من المطارات.',
            altText: 'GMG Transport LLC 14-seater metallic navy passenger van at Sharjah airport terminal',
            sortOrder: 2,
          },
          {
            slug: 'minibus',
            imageUrl: '/src/assets/images/fleet_coaster_minibus_1796136051737.jpg',
            nameEn: '30-Seater Coaster Minibus',
            nameAr: 'حافلة كوستر 30 راكباً',
            capacityEn: 'Up to 30 Passengers · Staff & Events',
            capacityAr: 'حتى 30 راكباً · موظفين وفعاليات',
            descEn: 'Reliable daily staff transport, exhibition shuttles, and inter-Emirate group rides.',
            descAr: 'مناسبة لنقل الموظفين اليومي والمعارض والرحلات بين الإمارات.',
            altText: 'GMG Transport LLC 30-seater navy and white Coaster minibus at a UAE corporate campus',
            sortOrder: 3,
          },
          {
            slug: 'coach',
            imageUrl: '/src/assets/images/fleet_luxury_coach_1796136052592.jpg',
            nameEn: '50-Seater Luxury Coach',
            nameAr: 'حافلة سياحية فاخرة 50 راكباً',
            capacityEn: 'Up to 50 Passengers · Touring Class',
            capacityAr: 'حتى 50 راكباً · فئة سياحية',
            descEn: 'Full-size air-conditioned touring coach for delegations, conferences, and UAE tours.',
            descAr: 'حافلة مكيفة كاملة الحجم للوفود والمؤتمرات والجولات السياحية في الإمارات.',
            altText: 'GMG Transport LLC 50-seater luxury navy and gold touring coach on a UAE boulevard',
            sortOrder: 4,
          },
        ];
        for (const item of defaultPassengerFleet) {
          await db
            .insert(passengerFleet)
            .values(item)
            .onConflictDoNothing({ target: passengerFleet.slug });
        }

        const defaultPublicDrivers = [
          {
            driverCode: 'D1',
            nameEn: 'Sahilpreet Singh',
            nameAr: 'Sahilpreet Singh',
            photoUrl: '/assets/aistudio/WhatsApp_Image_2026-12-13_at_10.46.21_AM_fc154b8a.jpeg',
            licenseNumber: '4523799',
            phone: '547195290',
            expYears: 12,
            languagesEn: 'English, Arabic, Hindi',
            languagesAr: 'الإنجليزية، العربية، الهندية',
            bioEn: 'Senior UAE & cross-border container transport driver.',
            bioAr: 'سائق نقل حاويات معتمد في الإمارات.',
            accentHue: '#16355B',
            sortOrder: 1,
          },
          {
            driverCode: 'D2',
            nameEn: 'Driver 2',
            nameAr: 'السائق 2',
            photoUrl: '/assets/aistudio/WhatsApp_Image_2026-12-13_at_10.40.28_AM_43442c35.jpeg',
            expYears: 11,
            languagesEn: 'English, Urdu, Arabic',
            languagesAr: 'الإنجليزية، الأردية، العربية',
            bioEn: 'Dedicated corporate staff shuttle specialist across Sharjah & Dubai.',
            bioAr: 'متخصص في نقل الموظفين للشركات بين الشارقة ودبي.',
            accentHue: '#1B3F6B',
            sortOrder: 2,
          },
          {
            driverCode: 'D3',
            nameEn: 'Driver 3',
            nameAr: 'السائق 3',
            photoUrl: '/assets/aistudio/driver_IMG_0787.jpg',
            expYears: 10,
            languagesEn: 'English, Arabic',
            languagesAr: 'الإنجليزية، العربية',
            bioEn: 'Punctual inter-Emirate minibus operator with spotless safety record.',
            bioAr: 'سائق حافلات متوسطة بين الإمارات بسجل أمان متميز.',
            accentHue: '#132D4E',
            sortOrder: 3,
          },
          {
            driverCode: 'D4',
            nameEn: 'Driver 4',
            nameAr: 'السائق 4',
            photoUrl: '/assets/aistudio/driver_DSC_4230.jpg',
            expYears: 10,
            languagesEn: 'English, Hindi, Malayalam',
            languagesAr: 'الإنجليزية، الهندية، المالايالامية',
            bioEn: 'Experienced hotel & city tour driver known for warm guest hospitality.',
            bioAr: 'سائق جولات سياحية وفندقية يتميز بالضيافة والالتزام.',
            accentHue: '#1F487A',
            sortOrder: 4,
          },
          {
            driverCode: 'D5',
            nameEn: 'Driver 5',
            nameAr: 'السائق 5',
            photoUrl: '/assets/aistudio/WhatsApp_Image_2026-12-13_at_10.39.54_AM_48d658f7.jpeg',
            expYears: 9,
            languagesEn: 'English, Arabic, Tagalog',
            languagesAr: 'الإنجليزية، العربية، التاغالوغية',
            bioEn: 'Executive van specialist covering Abu Dhabi, Dubai, and Sharjah routes.',
            bioAr: 'متخصص في سيارات الفان التنفيذية لخطوط أبوظبي ودبي والشارقة.',
            accentHue: '#16355B',
            sortOrder: 5,
          },
          {
            driverCode: 'D6',
            nameEn: 'Driver 6',
            nameAr: 'السائق 6',
            photoUrl: '/assets/aistudio/WhatsApp_Image_2026-12-13_at_10.39.55_AM__1__097d3a51.jpeg',
            expYears: 11,
            languagesEn: 'English, Hindi, Punjabi',
            languagesAr: 'الإنجليزية، الهندية، البنجابية',
            bioEn: 'Long-distance coach captain experienced in group events and delegations.',
            bioAr: 'قائد حافلات سياحية للرحلات الجماعية والوفود والمؤتمرات.',
            accentHue: '#1B3F6B',
            sortOrder: 6,
          },
          {
            driverCode: 'D7',
            nameEn: 'Driver 7',
            nameAr: 'السائق 7',
            photoUrl: '/assets/aistudio/driver_portrait_6.jpg',
            expYears: 8,
            languagesEn: 'English, Arabic',
            languagesAr: 'الإنجليزية، العربية',
            bioEn: 'Early-morning airport arrival and family transfer coordinator.',
            bioAr: 'منسق رحلات استقبال المطار والانتقالات العائلية المبكرة.',
            accentHue: '#132D4E',
            sortOrder: 7,
          },
          {
            driverCode: 'D8',
            nameEn: 'Driver 8',
            nameAr: 'السائق 8',
            expYears: 10,
            languagesEn: 'English, Urdu, Hindi',
            languagesAr: 'الإنجليزية، الأردية، الهندية',
            bioEn: 'Calm, defensive-driving certified specialist for daily commuter routes.',
            bioAr: 'معتمد في القيادة الدفاعية للرحلات اليومية المنظمة.',
            accentHue: '#1F487A',
            sortOrder: 8,
          },
          {
            driverCode: 'D9',
            nameEn: 'Driver 9',
            nameAr: 'السائق 9',
            expYears: 9,
            languagesEn: 'English, Arabic, Hindi',
            languagesAr: 'الإنجليزية، العربية، الهندية',
            bioEn: 'Smooth city-to-city SUV chauffeur trusted by business executives.',
            bioAr: 'سائق سيارات الدفع الرباعي التنفيذية لرجال الأعمال.',
            accentHue: '#16355B',
            sortOrder: 9,
          },
          {
            driverCode: 'D10',
            nameEn: 'Driver 10',
            nameAr: 'السائق 10',
            expYears: 12,
            languagesEn: 'English, Arabic',
            languagesAr: 'الإنجليزية، العربية',
            bioEn: 'Veteran 50-seater coach driver covering all seven UAE Emirates.',
            bioAr: 'سائق حافلات 50 راكباً بخبرة واسعة في جميع إمارات الدولة.',
            accentHue: '#1B3F6B',
            sortOrder: 10,
          },
          {
            driverCode: 'D11',
            nameEn: 'Driver 11',
            nameAr: 'السائق 11',
            expYears: 8,
            languagesEn: 'English, Tamil, Hindi',
            languagesAr: 'الإنجليزية، التاميلية، الهندية',
            bioEn: 'Detail-focused school, hotel, and corporate campus shuttle operator.',
            bioAr: 'سائق نقل منتظم للفنادق والمجمعات والمؤسسات.',
            accentHue: '#132D4E',
            sortOrder: 11,
          },
          {
            driverCode: 'D12',
            nameEn: 'Driver 12',
            nameAr: 'السائق 12',
            expYears: 10,
            languagesEn: 'English, Arabic, Urdu',
            languagesAr: 'الإنجليزية، العربية، الأردية',
            bioEn: 'On-call 24/7 dispatch driver trained in UAE safety & hospitality.',
            bioAr: 'سائق مناوبات متاح على مدار الساعة بمعايير السلامة والضيافة.',
            accentHue: '#1F487A',
            sortOrder: 12,
          },
        ];
        for (const item of defaultPublicDrivers) {
          await db
            .insert(publicDrivers)
            .values(item)
            .onConflictDoNothing({ target: publicDrivers.driverCode });
        }

        const defaultReviews = [
          {
            reviewSlug: 'tariq-al-mansoori',
            reviewerName: 'Tariq Al-Mansoori',
            roleEn: 'Operations Coordinator · Hospitality Group, Sharjah',
            roleAr: 'منسق عمليات · مجموعة ضيافة، الشارقة',
            quoteEn:
              'GMG Transport LLC has handled our airport and hotel guest transfers since 2023. Every van arrives 15 minutes early, spotless, and with courteous drivers.',
            quoteAr:
              'تتولى شركة GMG للنقليات توصيل ضيوفنا من المطار والفنادق منذ عام 2023. تصل كل مركبة قبل الموعد بربع ساعة وبسائقين محترفين.',
            rating: 5,
            sortOrder: 1,
          },
          {
            reviewSlug: 'nadia-haddad',
            reviewerName: 'Nadia Haddad',
            roleEn: 'HR & Admin Manager · Corporate Services, Dubai',
            roleAr: 'مديرة الموارد البشرية والشؤون الإدارية · دبي',
            quoteEn:
              'Transparent monthly pricing and zero missed staff pickups. Having a dedicated dispatch contact on WhatsApp makes scheduling effortless for our team.',
            quoteAr:
              'أسعار شهرية واضحة والتزام تام بمواعيد نقل الموظفين. وجود تواصل مباشر عبر واتساب يسهل تنسيق الرحلات اليومية.',
            rating: 5,
            sortOrder: 2,
          },
          {
            reviewSlug: 'rajesh-nair',
            reviewerName: 'Rajesh Nair',
            roleEn: 'Event Logistics Lead · Trade Exhibitions, UAE',
            roleAr: 'مسؤول لوجستيات الفعاليات · معارض تجارية، الإمارات',
            quoteEn:
              'We booked three 30-seater minibuses and an executive SUV for a five-day delegation. Smooth coordination from pickup to final drop-off.',
            quoteAr:
              'حجزنا ثلاث حافلات 30 راكباً وسيارة دفع رباعي تنفيذية لوفد لمدة خمسة أيام، وكان التنسيق سلساً من الاستقبال حتى المغادرة.',
            rating: 5,
            sortOrder: 3,
          },
        ];
        for (const item of defaultReviews) {
          await db
            .insert(customerReviews)
            .values(item)
            .onConflictDoNothing({ target: customerReviews.reviewSlug });
        }

        const defaultFaqs = [
          {
            faqKey: 'advance-booking',
            questionEn: 'How far in advance should I book an airport or city transfer in the UAE?',
            answerEn:
              'We recommend booking at least 4–6 hours ahead for standard Dubai and Sharjah pickups, or 24 hours in advance for early-morning airport arrivals, VIP coaches, and multi-vehicle corporate events. For urgent same-day dispatch, message our WhatsApp desk directly.',
            category: 'Booking',
            sortOrder: 1,
          },
          {
            faqKey: 'airports-emirates-coverage',
            questionEn: 'Which UAE airports and emirates does GMG Transport LLC cover?',
            answerEn:
              'Our licensed chauffeurs serve Dubai International (DXB), Al Maktoum International (DWC), Zayed International Abu Dhabi (AUH), and Sharjah International (SHJ), as well as inter-emirate transfers across Dubai, Sharjah, Abu Dhabi, Ajman, UAQ, Ras Al Khaimah, and Fujairah.',
            category: 'Coverage',
            sortOrder: 2,
          },
          {
            faqKey: 'driver-licensing',
            questionEn: 'Are your drivers experienced and professionally licensed?',
            answerEn:
              'Yes. GMG Transport LLC operates with a dedicated team of 12 full-time UAE-licensed drivers, clean modern vehicles, regular safety inspections, and commercial transport insurance.',
            category: 'Safety',
            sortOrder: 3,
          },
          {
            faqKey: 'flight-tracking',
            questionEn: 'Do you track incoming flights for airport pickups?',
            answerEn:
              'Yes. Share your flight number when booking and our dispatch team monitors landing times so your driver adjusts pickup timing if your flight arrives early or is delayed.',
            category: 'Airports',
            sortOrder: 4,
          },
          {
            faqKey: 'hourly-full-day-packages',
            questionEn: 'Can I book a vehicle with a driver on an hourly or full-day basis?',
            answerEn:
              'Yes. We offer flexible hourly and full-day chauffeur packages for corporate roadshows, hotel excursions, family sightseeing, and conference shuttles.',
            category: 'Booking',
            sortOrder: 5,
          },
          {
            faqKey: 'modify-or-cancel',
            questionEn: 'How do I modify or cancel an existing reservation?',
            answerEn:
              'Contact our dispatch team via phone or WhatsApp with your booking reference. Free modifications or cancellations apply within the notice window stated in our Cancellation Policy.',
            category: 'Policies',
            sortOrder: 6,
          },
        ];
        for (const item of defaultFaqs) {
          await db
            .insert(faqItems)
            .values(item)
            .onConflictDoNothing({ target: faqItems.faqKey });
        }

        const defaultLicenses = [
          {
            code: 'DED #1090842',
            titleEn: 'Dubai Commercial Trade License',
            titleAr: 'الرخصة التجارية لدبي (1090842)',
            detailEn:
              'G M G TRANSPORT L.L.C · Dubai DED · Cargo Transport by Heavy & Light Trucks, Refrigerator Trucks & Raw Materials Transport (Valid until 06/09/2027).',
            detailAr:
              'جي ام جي للنقليات ش.ذ.م.م · دائرة الاقتصاد بدبي · نقل البضائع بالشاحنات الثقيلة والخفيفة والمبردة والمواد الأولية (صالحة حتى 06/09/2027).',
            sortOrder: 1,
          },
          {
            code: 'TRN 104022334700003',
            titleEn: 'UAE VAT Registration Certificate',
            titleAr: 'شهادة التسجيل في ضريبة القيمة المضافة',
            detailEn:
              'Federal Tax Authority (UAE) · TRN 104022334700003 · Effective 01/02/2023 · Linked to DED License No. 1090842.',
            detailAr:
              'الهيئة الاتحادية للضرائب · الرقم الضريبي 104022334700003 · التسجيل الفعلي 01/02/2023 · مرتبط بالرخصة رقم 1090842.',
            sortOrder: 2,
          },
          {
            code: 'P/01/2037/2026/140',
            titleEn: 'Haulier Liability Certificate of Insurance',
            titleAr: 'تأمين مسؤولية الناقل البري',
            detailEn:
              'Orient Insurance PJSC · Valid 21.09.2026 – 20.09.2027 · UAE Coverage up to AED 300,000 per occurrence / AED 1,000,000 aggregate.',
            detailAr:
              'أورينت للتأمين ش.م.ع · ساري 21.09.2026 – 20.09.2027 · تغطية داخل الإمارات بحد 300,000 درهم للحادث و1,000,000 درهم سنوياً.',
            sortOrder: 3,
          },
        ];
        for (const item of defaultLicenses) {
          await db
            .insert(companyLicenses)
            .values(item)
            .onConflictDoNothing({ target: companyLicenses.code });
        }

        for (const loc of DEFAULT_QUICK_PICK_LOCATIONS) {
          const normalizedName = loc.name.trim().replace(/\s+/g, ' ').toLowerCase();
          await db
            .insert(savedLocations)
            .values({
              name: loc.name,
              normalizedName,
              address: loc.address,
              lat: loc.lat,
              lng: loc.lng,
              category: 'preset',
              useCount: 1,
            })
            .onConflictDoNothing({ target: savedLocations.normalizedName });
        }

        // Seed default owner/admin accounts if ADMIN_PASSWORD or ADMIN_PASSCODE is provided in env
        const adminPass =
          readCleanEnvSecret('ADMIN_PASSWORD') || readCleanEnvSecret('ADMIN_PASSCODE');
        const seedAdminEmails = getEnvAuthorizedAdminEmails();
        if (adminPass && seedAdminEmails.length > 0) {
          const primarySeedEmail = getOwnerEmail();
          const existingAdmin = await db
            .select({ id: users.id })
            .from(users)
            .where(sql`lower(trim(${users.email})) = ${primarySeedEmail.trim().toLowerCase()}`)
            .limit(1);
          if (existingAdmin.length === 0) {
            const passwordHash = await hashPassword(adminPass);
            await db.insert(users).values({
              uid: `adm-${crypto.randomUUID()}`,
              email: primarySeedEmail,
              name: process.env.ADMIN_NAME || 'GMG Operations Admin',
              role: 'admin',
              status: 'active',
              isActive: true,
              emailVerified: true,
              otpEnabled: false,
              passwordHash,
            });
          }
        }

        await syncAuthorizedAdminEmailsCache();
      } catch (err) {
        console.error('Seed check error:', err);
        seedPromise = null;
        throw err;
      }
    })();
  }
  return seedPromise;
}

export async function syncAuthorizedAdminEmailsCache(): Promise<string[]> {
  try {
    const [settingRows, activeAdmins] = await Promise.all([
      db
        .select({ value: settings.value })
        .from(settings)
        .where(eq(settings.key, 'authorized_admin_emails'))
        .limit(1),
      db
        .select({ email: users.email })
        .from(users)
        .where(and(eq(users.role, 'admin'), eq(users.isActive, true), eq(users.status, 'active'))),
    ]);

    const fromSetting = parseAdminEmailList(settingRows[0]?.value);
    const fromUsers = activeAdmins.map((u) => u.email.trim().toLowerCase());
    setDatabaseAuthorizedAdminEmails([...fromSetting, ...fromUsers]);
  } catch (err) {
    console.warn('Unable to sync authorized admin emails cache:', (err as Error)?.message || err);
  }
  return getAuthorizedAdminEmails();
}

registerAdminCacheHydrator(async () => {
  await syncAuthorizedAdminEmailsCache();
});

function wrapDbError(message: string, error: unknown): never {
  console.error(message, error);
  throw new Error(message, { cause: error });
}

export async function getUserById(id: number) {
  try {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('Failed to retrieve user profile.', error);
  }
}

export async function getUserByPhone(phone: string, excludeUserId?: number) {
  try {
    const cleaned = phone.trim();
    if (!cleaned) return null;
    const rows = excludeUserId
      ? await db
          .select()
          .from(users)
          .where(and(eq(users.phone, cleaned), ne(users.id, excludeUserId)))
          .limit(1)
      : await db.select().from(users).where(eq(users.phone, cleaned)).limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('Failed to look up phone number.', error);
  }
}

export async function getUserByEmail(email: string) {
  try {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return null;
    const rows = await db
      .select()
      .from(users)
      .where(sql`lower(trim(${users.email})) = ${normalized}`)
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('Failed to look up account.', error);
  }
}

export async function upsertFirebaseUser(params: {
  uid: string;
  email: string;
  name: string;
  defaultRole: 'admin' | 'driver' | 'customer';
  emailVerified?: boolean;
}) {
  try {
    await syncAuthorizedAdminEmailsCache();
    const emailLower = params.email.trim().toLowerCase();
    const isVerifiedAdmin =
      (isOwnerEmailAddress(emailLower) || isPrimaryOwnerEmail(emailLower)) &&
      Boolean(params.emailVerified);
    const safeRole: 'admin' | 'driver' | 'customer' =
      params.defaultRole === 'admin' && isVerifiedAdmin
        ? 'admin'
        : params.defaultRole === 'driver'
        ? 'driver'
        : 'customer';

    const existingByEmail = await db
      .select()
      .from(users)
      .where(sql`lower(trim(${users.email})) = ${emailLower}`)
      .limit(1);

    if (existingByEmail[0]) {
      const updated = await db
        .update(users)
        .set({
          uid: params.uid,
          name: existingByEmail[0].name || params.name,
          emailVerified: existingByEmail[0].emailVerified || Boolean(params.emailVerified),
          role:
            isVerifiedAdmin || safeRole === 'admin'
              ? 'admin'
              : existingByEmail[0].role,
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      if (updated[0]) {
        void syncUserToSupabase(updated[0]);
        if (updated[0].role === 'admin') {
          await syncAuthorizedAdminEmailsCache();
        }
      }
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: emailLower,
        name: params.name,
        emailVerified: Boolean(params.emailVerified),
        role: isVerifiedAdmin ? 'admin' : safeRole,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: emailLower,
          name: params.name,
          emailVerified: Boolean(params.emailVerified),
          ...(isVerifiedAdmin ? { role: 'admin' } : {}),
        },
      })
      .returning();
    if (inserted[0]) {
      void syncUserToSupabase(inserted[0]);
      if (inserted[0].role === 'admin') {
        await syncAuthorizedAdminEmailsCache();
      }
    }
    return inserted[0];
  } catch (error) {
    wrapDbError('Failed to synchronize user account.', error);
  }
}

export async function hasAnyClaimedAdmin(): Promise<boolean> {
  try {
    await syncAuthorizedAdminEmailsCache();
    const rows = await db
      .select({ email: users.email, passwordHash: users.passwordHash })
      .from(users)
      .where(and(eq(users.role, 'admin'), eq(users.isActive, true)));
    return rows.some((r) => {
      const normalized = r.email.trim().toLowerCase();
      return (
        Boolean(r.passwordHash && r.passwordHash.trim()) &&
        (isOwnerEmailAddress(normalized) || normalized === PRIMARY_OWNER_EMAIL)
      );
    });
  } catch (error) {
    wrapDbError('Failed to check admin setup state.', error);
  }
}

export async function logAudit(params: {
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: string;
  ipAddress?: string;
}) {
  try {
    const [created] = await db.insert(auditLogs).values(params).returning();
    if (created) {
      void syncAuditLogToSupabase(created);
    }
  } catch (error) {
    console.error('Audit log error:', error);
  }
}

export function getDefaultPublicSiteData() {
  return {
    fleet: [
      {
        id: 1,
        unitCode: 'GMG-UNIT-01',
        title: '40ft Container Prime Mover & Skeletal Chassis',
        truckType: '40ft Container Truck',
        containerCapacity: '40ft / 20ft',
        status: 'Available',
        imageUrl: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
        notes: 'Port-to-warehouse intermodal haulage unit',
      },
      {
        id: 2,
        unitCode: 'GMG-UNIT-04',
        title: '20ft Container Transport Truck',
        truckType: '20ft Container Truck',
        containerCapacity: '20ft',
        status: 'Available',
        imageUrl: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
        notes: 'High-turnaround 20ft port & empty shifting unit',
      },
      {
        id: 3,
        unitCode: 'GMG-UNIT-07',
        title: '40ft Flatbed Semi-Trailer Truck',
        truckType: 'Flatbed Trailer',
        containerCapacity: '20ft / 40ft / Open Cargo',
        status: 'Available',
        imageUrl: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg',
        notes: 'Steel, machinery & oversized commercial cargo',
      },
    ],
    content: {
      hero_headline: 'MOVING DUBAI. CONNECTING BUSINESSES.',
      hero_subtitle: 'Your Reliable Transportation Partner Across the UAE.',
      secondary_tagline: 'YOUR TRUSTED LOGISTICS PARTNER.',
      about_intro:
        'Established in 2022 in the United Arab Emirates, GMG TRANSPORT LLC provides dependable container haulage, port-to-warehouse freight movement, and flatbed cargo transport across all seven Emirates.',
      contact_phone: '+971 50 272 8715',
      contact_email: 'gmgtpt2022@gmail.com',
      office_address: 'Dubai, United Arab Emirates (Operations across Jebel Ali, KIZAD & Mussafah)',
      sharjah_hub_address: 'Sharjah Industrial Area 12, UAE (Serving Dubai & All 7 Emirates)',
      sharjah_hub_address_ar: 'المنطقة الصناعية 12، الشارقة، الإمارات العربية المتحدة',
      working_hours_en: 'Trip Dispatch: Open 24/7 · Office Desk: Mon–Sun 08:00 AM – 08:00 PM GST',
      working_hours_ar: 'عمليات النقل والتنسيق: يومياً 24 ساعة · المكتب: 08:00 ص – 08:00 م',
    },
    settings: {
      company_name: 'GMG TRANSPORT LLC',
      established_year: '2022',
      vat_enabled: 'true',
      vat_rate_percent: '5',
      currency: 'AED',
      whatsapp_number: process.env.WHATSAPP_NUMBER || '971502728715',
      office_location: 'Dubai, United Arab Emirates',
    },
    passengerFleet: [
      {
        id: 1,
        slug: 'suv',
        imageUrl: '/src/assets/images/fleet_executive_suv_1796136050614.jpg',
        nameEn: 'Executive Luxury SUV',
        nameAr: 'سيارة دفع رباعي تنفيذية',
        capacityEn: 'Up to 6 Passengers · 5 Bags',
        capacityAr: 'حتى 6 ركاب · 5 حقائب',
        descEn: 'Ideal for airport arrivals, executive meetings, and private UAE family transfers.',
        descAr: 'مثالية لاستقبال المطار واجتماعات الأعمال والنقل العائلي الخاص.',
        altText: 'GMG Transport LLC dark navy executive passenger SUV at a UAE hotel entrance',
        sortOrder: 1,
        isActive: true,
      },
      {
        id: 2,
        slug: 'van',
        imageUrl: '/src/assets/images/fleet_passenger_van_1796136051249.jpg',
        nameEn: '14-Seater Sprinter Van',
        nameAr: 'فان سبرنتر 14 راكباً',
        capacityEn: 'Up to 14 Passengers · High Roof',
        capacityAr: 'حتى 14 راكباً · سقف مرتفع',
        descEn: 'Spacious reclining seats and dual A/C for corporate teams and airport groups.',
        descAr: 'مقاعد مريحة وتكييف مزدوج لفرق العمل والمجموعات من المطارات.',
        altText: 'GMG Transport LLC 14-seater metallic navy passenger van at Sharjah airport terminal',
        sortOrder: 2,
        isActive: true,
      },
      {
        id: 3,
        slug: 'minibus',
        imageUrl: '/src/assets/images/fleet_coaster_minibus_1796136051737.jpg',
        nameEn: '30-Seater Coaster Minibus',
        nameAr: 'حافلة كوستر 30 راكباً',
        capacityEn: 'Up to 30 Passengers · Staff & Events',
        capacityAr: 'حتى 30 راكباً · موظفين وفعاليات',
        descEn: 'Reliable daily staff transport, exhibition shuttles, and inter-Emirate group rides.',
        descAr: 'مناسبة لنقل الموظفين اليومي والمعارض والرحلات بين الإمارات.',
        altText: 'GMG Transport LLC 30-seater navy and white Coaster minibus at a UAE corporate campus',
        sortOrder: 3,
        isActive: true,
      },
      {
        id: 4,
        slug: 'coach',
        imageUrl: '/src/assets/images/fleet_luxury_coach_1796136052592.jpg',
        nameEn: '50-Seater Luxury Coach',
        nameAr: 'حافلة سياحية فاخرة 50 راكباً',
        capacityEn: 'Up to 50 Passengers · Touring Class',
        capacityAr: 'حتى 50 راكباً · فئة سياحية',
        descEn: 'Full-size air-conditioned touring coach for delegations, conferences, and UAE tours.',
        descAr: 'حافلة مكيفة كاملة الحجم للوفود والمؤتمرات والجولات السياحية في الإمارات.',
        altText: 'GMG Transport LLC 50-seater luxury navy and gold touring coach on a UAE boulevard',
        sortOrder: 4,
        isActive: true,
      },
    ],
    publicDrivers: [],
    reviews: [
      {
        id: 1,
        reviewSlug: 'tariq-al-mansoori',
        reviewerName: 'Tariq Al-Mansoori',
        roleEn: 'Operations Coordinator · Hospitality Group, Sharjah',
        roleAr: 'منسق عمليات · مجموعة ضيافة، الشارقة',
        quoteEn:
          'GMG Transport LLC has handled our airport and hotel guest transfers since 2023. Every van arrives 15 minutes early, spotless, and with courteous drivers.',
        quoteAr:
          'تتولى شركة GMG للنقليات توصيل ضيوفنا من المطار والفنادق منذ عام 2023. تصل كل مركبة قبل الموعد بربع ساعة وبسائقين محترفين.',
        rating: 5,
        isFeatured: true,
        sortOrder: 1,
      },
      {
        id: 2,
        reviewSlug: 'nadia-haddad',
        reviewerName: 'Nadia Haddad',
        roleEn: 'HR & Admin Manager · Corporate Services, Dubai',
        roleAr: 'مديرة الموارد البشرية والشؤون الإدارية · دبي',
        quoteEn:
          'Transparent monthly pricing and zero missed staff pickups. Having a dedicated dispatch contact on WhatsApp makes scheduling effortless for our team.',
        quoteAr:
          'أسعار شهرية واضحة والتزام تام بمواعيد نقل الموظفين. وجود تواصل مباشر عبر واتساب يسهل تنسيق الرحلات اليومية.',
        rating: 5,
        isFeatured: true,
        sortOrder: 2,
      },
      {
        id: 3,
        reviewSlug: 'rajesh-nair',
        reviewerName: 'Rajesh Nair',
        roleEn: 'Event Logistics Lead · Trade Exhibitions, UAE',
        roleAr: 'مسؤول لوجستيات الفعاليات · معارض تجارية، الإمارات',
        quoteEn:
          'We booked three 30-seater minibuses and an executive SUV for a five-day delegation. Smooth coordination from pickup to final drop-off.',
        quoteAr:
          'حجزنا ثلاث حافلات 30 راكباً وسيارة دفع رباعي تنفيذية لوفد لمدة خمسة أيام، وكان التنسيق سلساً من الاستقبال حتى المغادرة.',
        rating: 5,
        isFeatured: true,
        sortOrder: 3,
      },
    ],
    faqs: [
      {
        id: 1,
        faqKey: 'advance-booking',
        questionEn: 'How far in advance should I book an airport or city transfer in the UAE?',
        answerEn:
          'We recommend booking at least 4–6 hours ahead for standard Dubai and Sharjah pickups, or 24 hours in advance for early-morning airport arrivals, VIP coaches, and multi-vehicle corporate events. For urgent same-day dispatch, message our WhatsApp desk directly.',
        category: 'Booking',
        sortOrder: 1,
        isPublished: true,
      },
      {
        id: 2,
        faqKey: 'airports-emirates-coverage',
        questionEn: 'Which UAE airports and emirates does GMG Transport LLC cover?',
        answerEn:
          'Our licensed chauffeurs serve Dubai International (DXB), Al Maktoum International (DWC), Zayed International Abu Dhabi (AUH), and Sharjah International (SHJ), as well as inter-emirate transfers across Dubai, Sharjah, Abu Dhabi, Ajman, UAQ, Ras Al Khaimah, and Fujairah.',
        category: 'Coverage',
        sortOrder: 2,
        isPublished: true,
      },
    ],
    licenses: [
      {
        id: 1,
        code: 'DED #1090842',
        titleEn: 'Dubai Commercial Trade License',
        titleAr: 'الرخصة التجارية لدبي (1090842)',
        detailEn:
          'G M G TRANSPORT L.L.C · Dubai DED · Cargo Transport by Heavy & Light Trucks, Refrigerator Trucks & Raw Materials Transport (Valid until 06/09/2027).',
        detailAr:
          'جي ام جي للنقليات ش.ذ.م.م · دائرة الاقتصاد بدبي · نقل البضائع بالشاحنات الثقيلة والخفيفة والمبردة والمواد الأولية (صالحة حتى 06/09/2027).',
        sortOrder: 1,
        isActive: true,
      },
      {
        id: 2,
        code: 'TRN 104022334700003',
        titleEn: 'UAE VAT Registration Certificate',
        titleAr: 'شهادة التسجيل في ضريبة القيمة المضافة',
        detailEn:
          'Federal Tax Authority (UAE) · TRN 104022334700003 · Effective 01/02/2023 · Linked to DED License No. 1090842.',
        detailAr:
          'الهيئة الاتحادية للضرائب · الرقم الضريبي 104022334700003 · التسجيل الفعلي 01/02/2023 · مرتبط بالرخصة رقم 1090842.',
        sortOrder: 2,
        isActive: true,
      },
      {
        id: 3,
        code: 'P/01/2037/2026/140',
        titleEn: 'Haulier Liability Certificate of Insurance',
        titleAr: 'تأمين مسؤولية الناقل البري',
        detailEn:
          'Orient Insurance PJSC · Valid 21.09.2026 – 20.09.2027 · UAE Coverage up to AED 300,000 per occurrence / AED 1,000,000 aggregate.',
        detailAr:
          'أورينت للتأمين ش.م.ع · ساري 21.09.2026 – 20.09.2027 · تغطية داخل الإمارات بحد 300,000 درهم للحادث و1,000,000 درهم سنوياً.',
        sortOrder: 3,
        isActive: true,
      },
    ],
  };
}

export async function getPublicSiteData() {
  try {
    await ensureInitialSeed();
    const [
      fleetRows,
      contentRows,
      settingRows,
      passengerFleetRows,
      publicDriverRows,
      reviewRows,
      faqRows,
      licenseRows,
    ] = await Promise.all([
      db.select().from(fleet).orderBy(fleet.id),
      db.select().from(siteContent),
      db.select().from(settings),
      db
        .select()
        .from(passengerFleet)
        .where(eq(passengerFleet.isActive, true))
        .orderBy(asc(passengerFleet.sortOrder), asc(passengerFleet.id)),
      db
        .select()
        .from(publicDrivers)
        .where(eq(publicDrivers.isActive, true))
        .orderBy(asc(publicDrivers.sortOrder), asc(publicDrivers.id)),
      db
        .select()
        .from(customerReviews)
        .where(eq(customerReviews.isFeatured, true))
        .orderBy(asc(customerReviews.sortOrder), asc(customerReviews.id)),
      db
        .select()
        .from(faqItems)
        .where(eq(faqItems.isPublished, true))
        .orderBy(asc(faqItems.sortOrder), asc(faqItems.id)),
      db
        .select()
        .from(companyLicenses)
        .where(eq(companyLicenses.isActive, true))
        .orderBy(asc(companyLicenses.sortOrder), asc(companyLicenses.id)),
    ]);

    const contentMap: Record<string, string> = {};
    for (const row of contentRows) contentMap[row.key] = row.value;

    const publicSettingsKeys = new Set([
      'company_name',
      'established_year',
      'vat_enabled',
      'vat_rate_percent',
      'currency',
      'whatsapp_number',
      'office_location',
    ]);
    const settingsMap: Record<string, string> = {};
    for (const row of settingRows) {
      if (publicSettingsKeys.has(row.key)) {
        settingsMap[row.key] = row.value;
      }
    }

    return {
      fleet: fleetRows,
      content: contentMap,
      settings: settingsMap,
      passengerFleet: passengerFleetRows,
      publicDrivers: publicDriverRows,
      reviews: reviewRows,
      faqs: faqRows,
      licenses: licenseRows,
    };
  } catch (error) {
    wrapDbError('Failed to load site data.', error);
  }
}

export async function getSettingValue(key: string, fallback = ''): Promise<string> {
  try {
    const rows = await db.select().from(settings).where(eq(settings.key, key)).limit(1);
    return rows[0]?.value ?? fallback;
  } catch {
    return fallback;
  }
}

export async function createAdminOtp(email: string, otpHash: string, expiresAt: Date) {
  try {
    const emailLower = email.toLowerCase();
    await db
      .update(adminOtps)
      .set({ used: true })
      .where(and(eq(adminOtps.email, emailLower), eq(adminOtps.used, false)));

    const [created] = await db
      .insert(adminOtps)
      .values({
        email: emailLower,
        otpHash,
        expiresAt,
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('Failed to store OTP challenge.', error);
  }
}

export async function getLatestActiveOtp(email: string) {
  try {
    const rows = await db
      .select()
      .from(adminOtps)
      .where(eq(adminOtps.email, email.toLowerCase()))
      .orderBy(desc(adminOtps.createdAt))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    wrapDbError('Failed to verify OTP challenge.', error);
  }
}

export async function incrementOtpAttempt(id: number) {
  try {
    const updated = await db
      .update(adminOtps)
      .set({ attempts: sql`${adminOtps.attempts} + 1` })
      .where(and(eq(adminOtps.id, id), eq(adminOtps.used, false), lt(adminOtps.attempts, 5)))
      .returning({ attempts: adminOtps.attempts });
    return updated[0]?.attempts ?? null;
  } catch (error) {
    wrapDbError('Failed to update OTP attempts.', error);
  }
}

export async function consumeValidOtpAtomic(id: number): Promise<boolean> {
  try {
    const updated = await db
      .update(adminOtps)
      .set({ used: true })
      .where(
        and(
          eq(adminOtps.id, id),
          eq(adminOtps.used, false),
          lt(adminOtps.attempts, 5),
          gt(adminOtps.expiresAt, new Date())
        )
      )
      .returning({ id: adminOtps.id });
    return updated.length > 0;
  } catch (error) {
    wrapDbError('Failed to finalize OTP verification.', error);
  }
}

export async function markOtpUsed(id: number) {
  try {
    await db.update(adminOtps).set({ used: true }).where(eq(adminOtps.id, id));
  } catch (error) {
    wrapDbError('Failed to finalize OTP verification.', error);
  }
}

export async function checkPersistentAccountLockout(
  key: string
): Promise<{ locked: boolean; retryAfterSec: number }> {
  const cleanKey = key.toLowerCase().trim();
  if (!cleanKey) return { locked: false, retryAfterSec: 0 };
  try {
    const rows = await db
      .select()
      .from(authLockouts)
      .where(eq(authLockouts.key, cleanKey))
      .limit(1);
    const entry = rows[0];
    if (!entry) return { locked: false, retryAfterSec: 0 };
    const now = Date.now();
    if (entry.lockedUntil && entry.lockedUntil.getTime() > now) {
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((entry.lockedUntil.getTime() - now) / 1000)),
      };
    }
    return { locked: false, retryAfterSec: 0 };
  } catch {
    return { locked: false, retryAfterSec: 0 };
  }
}

export async function recordPersistentFailedAttempt(
  key: string,
  maxFailuresBeforeLock = 5,
  windowMs = 15 * 60 * 1000,
  lockDurationMs = 15 * 60 * 1000
): Promise<{ justLocked: boolean; failures: number; lockDurationMin: number }> {
  const cleanKey = key.toLowerCase().trim();
  if (!cleanKey) return { justLocked: false, failures: 0, lockDurationMin: 0 };
  const now = new Date();
  const nextWindow = new Date(now.getTime() + windowMs);
  const lockMinutes = Math.round(lockDurationMs / 60000);

  try {
    const rows = await db
      .select()
      .from(authLockouts)
      .where(eq(authLockouts.key, cleanKey))
      .limit(1);
    const existing = rows[0];

    if (!existing || existing.windowResetAt.getTime() <= now.getTime()) {
      await db
        .insert(authLockouts)
        .values({
          key: cleanKey,
          failures: 1,
          windowResetAt: nextWindow,
          lockedUntil: null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: authLockouts.key,
          set: {
            failures: 1,
            windowResetAt: nextWindow,
            lockedUntil: null,
            updatedAt: now,
          },
        });
      return { justLocked: false, failures: 1, lockDurationMin: lockMinutes };
    }

    const nextFailures = existing.failures + 1;
    const currentlyLocked = existing.lockedUntil && existing.lockedUntil.getTime() > now.getTime();
    const shouldLock = nextFailures >= maxFailuresBeforeLock && !currentlyLocked;
    const nextLockedUntil = shouldLock
      ? new Date(now.getTime() + lockDurationMs)
      : existing.lockedUntil;

    await db
      .update(authLockouts)
      .set({
        failures: nextFailures,
        lockedUntil: nextLockedUntil,
        updatedAt: now,
      })
      .where(eq(authLockouts.id, existing.id));

    return { justLocked: shouldLock, failures: nextFailures, lockDurationMin: lockMinutes };
  } catch {
    return { justLocked: false, failures: 1, lockDurationMin: lockMinutes };
  }
}

export async function clearPersistentAccountLockout(key: string): Promise<void> {
  const cleanKey = key.toLowerCase().trim();
  if (!cleanKey) return;
  try {
    await db.delete(authLockouts).where(eq(authLockouts.key, cleanKey));
  } catch {
    // Non-fatal lockout cleanup
  }
}

export async function getAdminOverviewStats() {
  try {
    await ensureInitialSeed();
    const [allBookings, allTrips, allFleet, allUsers, allInvoices, allExpenses] =
      await Promise.all([
        db.select().from(bookings),
        db.select().from(trips),
        db.select().from(fleet),
        db.select().from(users),
        db.select().from(invoices),
        db.select().from(expenses),
      ]);

    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const totalBookings = allBookings.length;
    const pendingBookings = allBookings.filter((b) => {
      const s = (b.status || '').toLowerCase();
      return s === 'pending' || s === 'pending review';
    }).length;
    const activeTrips = allTrips.filter((t) => t.status !== 'Delivered').length;
    const completedTrips = allTrips.filter((t) => t.status === 'Delivered').length;
    const totalCustomers = allUsers.filter((u) => u.role === 'customer').length;

    const monthlyRevenue = allInvoices
      .filter((inv) => inv.createdAt.toISOString().startsWith(currentMonthPrefix))
      .reduce((sum, inv) => sum + inv.paidAmountAed, 0);

    const totalRevenue = allInvoices.reduce((sum, inv) => sum + inv.paidAmountAed, 0);
    const outstandingPayments = allInvoices
      .filter((inv) => inv.status !== 'Paid')
      .reduce((sum, inv) => sum + Math.max(0, inv.totalAmountAed - inv.paidAmountAed), 0);

    const totalExpenses = allExpenses.reduce((sum, exp) => sum + exp.amountAed, 0);
    const availableFleet = allFleet.filter((f) => f.status === 'Available').length;

    return {
      totalBookings,
      pendingBookings,
      activeTrips,
      completedTrips,
      totalCustomers,
      monthlyRevenue,
      totalRevenue,
      outstandingPayments,
      totalExpenses,
      availableFleet,
      totalFleet: allFleet.length,
    };
  } catch (error) {
    wrapDbError('Failed to compute dashboard metrics.', error);
  }
}

export async function attachDocumentsToBookings<
  T extends {
    id: number;
    documentName?: string | null;
    documentPath?: string | null;
    createdAt?: Date | string;
    pickupLocation?: string;
    pickupLocationName?: string | null;
    deliveryLocation?: string;
    deliveryLocationName?: string | null;
  }
>(rows: T[]) {
  const withLocationCoalesced = rows.map((b) => {
    const resolvedPickup = b.pickupLocationName?.trim() || b.pickupLocation || '';
    const resolvedDelivery = b.deliveryLocationName?.trim() || b.deliveryLocation || '';
    return {
      ...b,
      pickupLocation: resolvedPickup,
      pickupLocationName: resolvedPickup || null,
      deliveryLocation: resolvedDelivery,
      deliveryLocationName: resolvedDelivery || null,
    };
  });

  if (withLocationCoalesced.length === 0) {
    return withLocationCoalesced.map((r) => ({
      ...r,
      documents: [] as Array<typeof bookingDocuments.$inferSelect>,
    }));
  }
  const ids = withLocationCoalesced.map((r) => r.id);
  const docRows = await db
    .select()
    .from(bookingDocuments)
    .where(inArray(bookingDocuments.bookingId, ids))
    .orderBy(asc(bookingDocuments.id));

  const byBooking = new Map<number, Array<typeof bookingDocuments.$inferSelect>>();
  for (const doc of docRows) {
    const arr = byBooking.get(doc.bookingId) || [];
    arr.push(doc);
    byBooking.set(doc.bookingId, arr);
  }

  return withLocationCoalesced.map((b) => {
    const docs = byBooking.get(b.id) || [];
    if (docs.length === 0 && b.documentPath) {
      return {
        ...b,
        documents: [
          {
            id: -b.id,
            bookingId: b.id,
            originalName: b.documentName || b.documentPath,
            storedFilename: b.documentPath,
            mimeType: 'application/octet-stream',
            sizeBytes: 0,
            sha256: '',
            createdAt: b.createdAt instanceof Date ? b.createdAt : new Date(b.createdAt || Date.now()),
          },
        ],
      };
    }
    return { ...b, documents: docs };
  });
}

export async function attachDocumentsToTrips<
  T extends {
    id: number;
    pickupLocation?: string;
    pickupLocationName?: string | null;
    deliveryLocation?: string;
    deliveryLocationName?: string | null;
  }
>(rows: T[]) {
  const withLocationCoalesced = rows.map((t) => {
    const resolvedPickup = t.pickupLocationName?.trim() || t.pickupLocation || '';
    const resolvedDelivery = t.deliveryLocationName?.trim() || t.deliveryLocation || '';
    return {
      ...t,
      pickupLocation: resolvedPickup,
      pickupLocationName: resolvedPickup || null,
      deliveryLocation: resolvedDelivery,
      deliveryLocationName: resolvedDelivery || null,
    };
  });

  if (withLocationCoalesced.length === 0) {
    return withLocationCoalesced.map((r) => ({
      ...r,
      documents: [] as Array<typeof tripDocuments.$inferSelect>,
    }));
  }
  const ids = withLocationCoalesced.map((r) => r.id);
  const docRows = await db
    .select()
    .from(tripDocuments)
    .where(inArray(tripDocuments.tripId, ids))
    .orderBy(asc(tripDocuments.id));

  const byTrip = new Map<number, Array<typeof tripDocuments.$inferSelect>>();
  for (const doc of docRows) {
    const arr = byTrip.get(doc.tripId) || [];
    arr.push(doc);
    byTrip.set(doc.tripId, arr);
  }

  return withLocationCoalesced.map((t) => ({
    ...t,
    documents: byTrip.get(t.id) || [],
  }));
}

export function normalizeSavedLocationKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export async function saveOrBumpLocation(params: {
  name: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
}) {
  const cleanName = params.name.trim().replace(/\s+/g, ' ').slice(0, 250);
  if (cleanName.length < 3) return null;
  const normalizedName = normalizeSavedLocationKey(cleanName);
  const cleanAddress = params.address ? params.address.trim().replace(/\s+/g, ' ').slice(0, 320) : null;
  const validLat = typeof params.lat === 'number' && Number.isFinite(params.lat) ? params.lat : null;
  const validLng = typeof params.lng === 'number' && Number.isFinite(params.lng) ? params.lng : null;

  try {
    await ensureSchemaBootstrap();
    const existing = await db
      .select()
      .from(savedLocations)
      .where(eq(savedLocations.normalizedName, normalizedName))
      .limit(1);

    if (existing[0]) {
      const [updated] = await db
        .update(savedLocations)
        .set({
          useCount: existing[0].useCount + 1,
          address: existing[0].address || cleanAddress || cleanName,
          lat: existing[0].lat ?? validLat,
          lng: existing[0].lng ?? validLng,
          updatedAt: new Date(),
        })
        .where(eq(savedLocations.id, existing[0].id))
        .returning();
      return updated;
    }

    const [inserted] = await db
      .insert(savedLocations)
      .values({
        name: cleanName,
        normalizedName,
        address: cleanAddress || cleanName,
        lat: validLat,
        lng: validLng,
        category: 'custom',
        useCount: 1,
      })
      .returning();
    return inserted;
  } catch (err) {
    console.warn('saveOrBumpLocation warning:', (err as Error)?.message || err);
    return null;
  }
}

export async function searchSavedLocations(query: string, limit = 25) {
  try {
    await ensureInitialSeed();
    const q = query.trim().replace(/\s+/g, ' ').toLowerCase();
    const allRows = await db
      .select()
      .from(savedLocations)
      .orderBy(desc(savedLocations.useCount), desc(savedLocations.updatedAt), asc(savedLocations.id))
      .limit(120);

    const filtered = q
      ? allRows.filter(
          (row) =>
            row.name.toLowerCase().includes(q) ||
            (row.address ? row.address.toLowerCase().includes(q) : false)
        )
      : allRows;
    return filtered.slice(0, Math.min(Math.max(limit, 1), 50));
  } catch (err) {
    console.warn('searchSavedLocations fallback:', (err as Error)?.message || err);
    return DEFAULT_QUICK_PICK_LOCATIONS.map((loc, idx) => ({
      id: -(idx + 1),
      name: loc.name,
      normalizedName: normalizeSavedLocationKey(loc.name),
      address: loc.address,
      lat: loc.lat,
      lng: loc.lng,
      category: 'preset',
      useCount: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
  }
}

export {
  db,
  users,
  fleet,
  drivers,
  driversProfile,
  passwordResets,
  authLockouts,
  bookings,
  bookingDocuments,
  trips,
  tripDocuments,
  quotations,
  invoices,
  payments,
  expenses,
  enquiries,
  autoRepliedInquiries,
  gmailAutomationState,
  savedLocations,
  sessionRefreshTokens,
  siteContent,
  settings,
  auditLogs,
  bookingAlerts,
  customerDocuments,
  webauthnCredentials,
  passengerFleet,
  publicDrivers,
  customerReviews,
  faqItems,
  companyLicenses,
  notifications,
  deviceTokens,
};
