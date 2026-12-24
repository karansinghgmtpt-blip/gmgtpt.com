import { sql } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  pgPolicy,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const appRlsPolicy = (name: string) =>
  pgPolicy(name, {
    as: 'permissive',
    for: 'all',
    to: 'public',
    using: sql`current_user IN ('ai_studio_app_user', 'ai_studio_admin')`,
    withCheck: sql`current_user IN ('ai_studio_app_user', 'ai_studio_admin')`,
  });

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull().unique(),
    name: text('name').notNull(),
    companyName: text('company_name'),
    phone: text('phone'),
    avatarUrl: text('avatar_url'),
    role: text('role').notNull().default('customer'), // 'admin' | 'driver' | 'customer'
    status: text('status').notNull().default('active'), // 'active' | 'pending' | 'blocked'
    passwordHash: text('password_hash'),
    emailVerified: boolean('email_verified').notNull().default(false),
    otpEnabled: boolean('otp_enabled').notNull().default(true),
    totpEnabled: boolean('totp_enabled').notNull().default(false),
    totpSecretEncrypted: text('totp_secret_encrypted'),
    isActive: boolean('is_active').notNull().default(true),
    sessionVersion: integer('session_version').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_users_app')]
);

export const webauthnCredentials = pgTable(
  'webauthn_credentials',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    credentialId: text('credential_id').notNull().unique(),
    publicKey: text('public_key').notNull(),
    counter: integer('counter').notNull().default(0),
    transports: text('transports'),
    deviceType: text('device_type'),
    backedUp: boolean('backed_up').notNull().default(false),
    label: text('label').notNull().default('Passkey'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    lastUsedAt: timestamp('last_used_at'),
  },
  () => [appRlsPolicy('rls_webauthn_credentials_app')]
);

export const driversProfile = pgTable(
  'drivers_profile',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    licenseNumber: text('license_number').notNull().unique(),
    vehicleType: text('vehicle_type').notNull(),
    vehicleNumber: text('vehicle_number').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_drivers_profile_app')]
);

export const passwordResets = pgTable(
  'password_resets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    email: text('email').notNull(),
    role: text('role').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at').notNull(),
    used: boolean('used').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_password_resets_app')]
);

export const adminOtps = pgTable(
  'admin_otps',
  {
    id: serial('id').primaryKey(),
    email: text('email').notNull(),
    otpHash: text('otp_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: timestamp('expires_at').notNull(),
    used: boolean('used').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_admin_otps_app')]
);

export const authLockouts = pgTable(
  'auth_lockouts',
  {
    id: serial('id').primaryKey(),
    key: text('key').notNull().unique(),
    failures: integer('failures').notNull().default(0),
    windowResetAt: timestamp('window_reset_at').notNull(),
    lockedUntil: timestamp('locked_until'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_auth_lockouts_app')]
);

export const fleet = pgTable(
  'fleet',
  {
    id: serial('id').primaryKey(),
    unitCode: text('unit_code').notNull().unique(),
    title: text('title').notNull(),
    truckType: text('truck_type').notNull(),
    containerCapacity: text('container_capacity').notNull(),
    status: text('status').notNull().default('Available'), // 'Available' | 'On Trip' | 'Maintenance'
    imageUrl: text('image_url').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_fleet_app')]
);

export const drivers = pgTable(
  'drivers',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id),
    fullName: text('full_name').notNull(),
    phone: text('phone').notNull(),
    email: text('email').notNull().unique(),
    assignedTruckId: integer('assigned_truck_id').references(() => fleet.id),
    status: text('status').notNull().default('Available'), // 'Available' | 'On Trip' | 'Off Duty'
    notes: text('notes'),
    photoUrl: text('photo_url'),
    photoStorageKey: text('photo_storage_key'),
    photoStorageProvider: text('photo_storage_provider'),
    photoUpdatedAt: timestamp('photo_updated_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_drivers_app')]
);

export const bookings = pgTable(
  'bookings',
  {
    id: serial('id').primaryKey(),
    bookingRef: text('booking_ref').notNull().unique(),
    jobNumber: text('job_number'),
    customerUserId: integer('customer_user_id').references(() => users.id),
    customerName: text('customer_name').notNull(),
    companyName: text('company_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    pickupLocation: text('pickup_location').notNull(),
    pickupLocationName: text('pickup_location_name'),
    pickupLat: doublePrecision('pickup_lat'),
    pickupLng: doublePrecision('pickup_lng'),
    deliveryLocation: text('delivery_location').notNull(),
    deliveryLocationName: text('delivery_location_name'),
    deliveryLat: doublePrecision('delivery_lat'),
    deliveryLng: doublePrecision('delivery_lng'),
    deliveryContactName: text('delivery_contact_name'),
    deliveryContactPhone: text('delivery_contact_phone'),
    deliveryContactDesignation: text('delivery_contact_designation'),
    estimatedDistanceKm: doublePrecision('estimated_distance_km'),
    estimatedDurationMin: integer('estimated_duration_min'),
    containerSize: text('container_size').notNull(),
    truckType: text('truck_type').notNull(),
    loadingDate: text('loading_date').notNull(),
    loadingTime: text('loading_time'),
    providerName: text('provider_name'),
    acceptedAt: timestamp('accepted_at'),
    acceptedByUserId: integer('accepted_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    rejectionReason: text('rejection_reason'),
    additionalInstructions: text('additional_instructions'),
    documentName: text('document_name'),
    documentPath: text('document_path'),
    status: text('status').notNull().default('Pending Review'), // 'pending' | 'Pending Review' | 'accepted' | 'rejected' | 'cancelled' | 'Quoted' | 'Confirmed' | 'Dispatched' | 'Completed' | 'Cancelled'
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_bookings_app')]
);

export const trips = pgTable(
  'trips',
  {
    id: serial('id').primaryKey(),
    tripRef: text('trip_ref').notNull().unique(),
    bookingId: integer('booking_id').references(() => bookings.id),
    driverId: integer('driver_id')
      .references(() => drivers.id)
      .notNull(),
    fleetId: integer('fleet_id').references(() => fleet.id),
    customerName: text('customer_name').notNull(),
    pickupLocation: text('pickup_location').notNull(),
    pickupLocationName: text('pickup_location_name'),
    pickupLat: doublePrecision('pickup_lat'),
    pickupLng: doublePrecision('pickup_lng'),
    deliveryLocation: text('delivery_location').notNull(),
    deliveryLocationName: text('delivery_location_name'),
    deliveryLat: doublePrecision('delivery_lat'),
    deliveryLng: doublePrecision('delivery_lng'),
    containerSize: text('container_size').notNull(),
    containerNumber: text('container_number'),
    scheduledDate: text('scheduled_date').notNull(),
    scheduledTime: text('scheduled_time'),
    pickupContact: text('pickup_contact'),
    dropoffContact: text('dropoff_contact'),
    cargoDescription: text('cargo_description'),
    vehicleRequired: text('vehicle_required'),
    vehiclePlate: text('vehicle_plate'),
    messageLanguage: text('message_language'),
    ccEmail: text('cc_email'),
    dispatcherName: text('dispatcher_name'),
    dispatcherPhone: text('dispatcher_phone'),
    dispatchLogSummary: text('dispatch_log_summary'),
    documentsSentVia: text('documents_sent_via'),
    driverConfirmedAt: timestamp('driver_confirmed_at'),
    status: text('status').notNull().default('Assigned'), // 'Assigned' | 'Reached Pickup' | 'Loaded' | 'In Transit' | 'Delivered'
    podPhotoPath: text('pod_photo_path'),
    podNotes: text('pod_notes'),
    deliveredAt: timestamp('delivered_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_trips_app')]
);

export const quotations = pgTable(
  'quotations',
  {
    id: serial('id').primaryKey(),
    quoteNumber: text('quote_number').notNull().unique(),
    bookingId: integer('booking_id').references(() => bookings.id),
    customerName: text('customer_name').notNull(),
    companyName: text('company_name').notNull(),
    customerEmail: text('customer_email').notNull(),
    customerPhone: text('customer_phone'),
    pickupLocation: text('pickup_location').notNull(),
    pickupLocationName: text('pickup_location_name'),
    pickupLat: doublePrecision('pickup_lat'),
    pickupLng: doublePrecision('pickup_lng'),
    deliveryLocation: text('delivery_location').notNull(),
    deliveryLocationName: text('delivery_location_name'),
    deliveryLat: doublePrecision('delivery_lat'),
    deliveryLng: doublePrecision('delivery_lng'),
    serviceDescription: text('service_description').notNull(),
    baseChargeAed: doublePrecision('base_charge_aed').notNull(),
    additionalChargesAed: doublePrecision('additional_charges_aed').notNull().default(0),
    vatApplicable: boolean('vat_applicable').notNull().default(true),
    vatRatePercent: doublePrecision('vat_rate_percent').notNull().default(5),
    vatAmountAed: doublePrecision('vat_amount_aed').notNull(),
    totalAmountAed: doublePrecision('total_amount_aed').notNull(),
    validUntil: text('valid_until').notNull(),
    status: text('status').notNull().default('Draft'), // 'Draft' | 'Sent' | 'Accepted' | 'Rejected' | 'Invoiced'
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_quotations_app')]
);

export const invoices = pgTable(
  'invoices',
  {
    id: serial('id').primaryKey(),
    invoiceNumber: text('invoice_number').notNull().unique(),
    quotationId: integer('quotation_id').references(() => quotations.id),
    bookingId: integer('booking_id').references(() => bookings.id),
    customerName: text('customer_name').notNull(),
    companyName: text('company_name').notNull(),
    customerEmail: text('customer_email').notNull(),
    pickupLocation: text('pickup_location').notNull(),
    pickupLocationName: text('pickup_location_name'),
    pickupLat: doublePrecision('pickup_lat'),
    pickupLng: doublePrecision('pickup_lng'),
    deliveryLocation: text('delivery_location').notNull(),
    deliveryLocationName: text('delivery_location_name'),
    deliveryLat: doublePrecision('delivery_lat'),
    deliveryLng: doublePrecision('delivery_lng'),
    serviceDescription: text('service_description').notNull(),
    subtotalAed: doublePrecision('subtotal_aed').notNull(),
    vatAmountAed: doublePrecision('vat_amount_aed').notNull(),
    totalAmountAed: doublePrecision('total_amount_aed').notNull(),
    paidAmountAed: doublePrecision('paid_amount_aed').notNull().default(0),
    dueDate: text('due_date').notNull(),
    status: text('status').notNull().default('Unpaid'), // 'Unpaid' | 'Partially Paid' | 'Paid' | 'Overdue'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_invoices_app')]
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    invoiceId: integer('invoice_id')
      .references(() => invoices.id)
      .notNull(),
    amountAed: doublePrecision('amount_aed').notNull(),
    paymentMethod: text('payment_method').notNull(), // 'Bank Transfer' | 'Cheque' | 'Cash' | 'Card'
    referenceNo: text('reference_no'),
    paymentDate: text('payment_date').notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_payments_app')]
);

export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    category: text('category').notNull(),
    description: text('description').notNull(),
    amountAed: doublePrecision('amount_aed').notNull(),
    expenseDate: text('expense_date').notNull(),
    fleetId: integer('fleet_id').references(() => fleet.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_expenses_app')]
);

export const enquiries = pgTable(
  'enquiries',
  {
    id: serial('id').primaryKey(),
    enquiryType: text('enquiry_type').notNull(), // 'Quote Request' | 'Contact Enquiry'
    name: text('name').notNull(),
    companyName: text('company_name'),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    serviceType: text('service_type'),
    pickupLocation: text('pickup_location'),
    pickupLocationName: text('pickup_location_name'),
    pickupLat: doublePrecision('pickup_lat'),
    pickupLng: doublePrecision('pickup_lng'),
    deliveryLocation: text('delivery_location'),
    deliveryLocationName: text('delivery_location_name'),
    deliveryLat: doublePrecision('delivery_lat'),
    deliveryLng: doublePrecision('delivery_lng'),
    containerSize: text('container_size'),
    containerCount: integer('container_count'),
    preferredDate: text('preferred_date'),
    message: text('message').notNull(),
    status: text('status').notNull().default('New'), // 'New' | 'Reviewed' | 'Quoted' | 'Closed'
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_enquiries_app')]
);

export const siteContent = pgTable(
  'site_content',
  {
    id: serial('id').primaryKey(),
    key: text('key').notNull().unique(),
    title: text('title').notNull(),
    value: text('value').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_site_content_app')]
);

export const settings = pgTable(
  'settings',
  {
    id: serial('id').primaryKey(),
    key: text('key').notNull().unique(),
    value: text('value').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_settings_app')]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorEmail: text('actor_email').notNull(),
    actorRole: text('actor_role').notNull(),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    details: text('details'),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_audit_logs_app')]
);

export const bookingAlerts = pgTable(
  'booking_alerts',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull(),
    bookingRef: text('booking_ref').notNull(),
    email: text('email').notNull(),
    active: boolean('active').notNull().default(true),
    unsubscribeToken: text('unsubscribe_token').notNull().unique(),
    lastNotifiedStatus: text('last_notified_status'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_booking_alerts_app')]
);

export const customerDocuments = pgTable(
  'customer_documents',
  {
    id: serial('id').primaryKey(),
    docUid: text('doc_uid').notNull().unique(),
    customerUserId: integer('customer_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    bookingId: integer('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    tripId: integer('trip_id').references(() => trips.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    category: text('category').notNull(), // 'Bill of Lading' | 'Invoice' | 'Proof of Delivery' | 'Customs & Packing' | 'Other'
    folder: text('folder').notNull().default('General'),
    originalFilename: text('original_filename').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    storageProvider: text('storage_provider').notNull().default('vault'), // 'firebase_storage' | 'vault'
    storagePath: text('storage_path').notNull(),
    firebaseDownloadUrl: text('firebase_download_url'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_customer_documents_app')]
);

export const passengerFleet = pgTable('passenger_fleet', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  imageUrl: text('image_url').notNull(),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  capacityEn: text('capacity_en').notNull(),
  capacityAr: text('capacity_ar').notNull(),
  descEn: text('desc_en').notNull(),
  descAr: text('desc_ar').notNull(),
  altText: text('alt_text').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const publicDrivers = pgTable('public_drivers', {
  id: serial('id').primaryKey(),
  driverCode: text('driver_code').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameAr: text('name_ar').notNull(),
  photoUrl: text('photo_url'),
  licenseNumber: text('license_number'),
  phone: text('phone'),
  expYears: integer('exp_years').notNull(),
  languagesEn: text('languages_en').notNull(),
  languagesAr: text('languages_ar').notNull(),
  bioEn: text('bio_en').notNull(),
  bioAr: text('bio_ar').notNull(),
  accentHue: text('accent_hue').notNull().default('#16355B'),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customerReviews = pgTable('customer_reviews', {
  id: serial('id').primaryKey(),
  reviewSlug: text('review_slug').notNull().unique(),
  reviewerName: text('reviewer_name').notNull(),
  roleEn: text('role_en').notNull(),
  roleAr: text('role_ar').notNull(),
  quoteEn: text('quote_en').notNull(),
  quoteAr: text('quote_ar').notNull(),
  rating: integer('rating').notNull().default(5),
  isFeatured: boolean('is_featured').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const faqItems = pgTable('faq_items', {
  id: serial('id').primaryKey(),
  faqKey: text('faq_key').notNull().unique(),
  questionEn: text('question_en').notNull(),
  answerEn: text('answer_en').notNull(),
  questionAr: text('question_ar'),
  answerAr: text('answer_ar'),
  category: text('category').notNull().default('General'),
  sortOrder: integer('sort_order').notNull().default(0),
  isPublished: boolean('is_published').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const companyLicenses = pgTable('company_licenses', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  titleEn: text('title_en').notNull(),
  titleAr: text('title_ar').notNull(),
  detailEn: text('detail_en').notNull(),
  detailAr: text('detail_ar').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    bookingId: integer('booking_id').references(() => bookings.id, { onDelete: 'cascade' }),
    bookingRef: text('booking_ref'),
    type: text('type').notNull().default('booking_status'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    appRlsPolicy('rls_notifications_app'),
    uniqueIndex('idx_notifications_unique_booking_accepted')
      .on(table.userId, table.bookingId, table.type)
      .where(sql`${table.type} = 'booking_accepted' AND ${table.bookingId} IS NOT NULL`),
  ]
);

export const deviceTokens = pgTable(
  'device_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    token: text('token').notNull().unique(),
    platform: text('platform').notNull().default('web'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  () => [appRlsPolicy('rls_device_tokens_app')]
);

export const bookingDocuments = pgTable(
  'booking_documents',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull(),
    originalName: text('original_name').notNull(),
    storedFilename: text('stored_filename').notNull().unique(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: text('sha256').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  }
);

export const tripDocuments = pgTable('trip_documents', {
  id: serial('id').primaryKey(),
  tripId: integer('trip_id')
    .references(() => trips.id, { onDelete: 'cascade' })
    .notNull(),
  docCategory: text('doc_category').notNull(),
  originalName: text('original_name').notNull(),
  attachmentFilename: text('attachment_filename').notNull(),
  storedFilename: text('stored_filename').notNull().unique(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  sha256: text('sha256').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const savedLocations = pgTable('saved_locations', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  normalizedName: text('normalized_name').notNull().unique(),
  address: text('address'),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  category: text('category').notNull().default('custom'), // 'preset' | 'custom'
  useCount: integer('use_count').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const autoRepliedInquiries = pgTable('auto_replied_inquiries', {
  id: serial('id').primaryKey(),
  dedupeKey: text('dedupe_key').notNull().unique(),
  channel: text('channel').notNull(), // 'website_form' | 'gmail_inbox' | 'inbound_webhook' | 'gmail_server_poller' | 'gmail_pubsub'
  senderEmail: text('sender_email').notNull(),
  senderName: text('sender_name'),
  externalMessageId: text('external_message_id'),
  threadId: text('thread_id'),
  subject: text('subject'),
  status: text('status').notNull().default('sent'), // 'reserved' | 'sent' | 'skipped' | 'failed'
  skipReason: text('skip_reason'),
  attemptCount: integer('attempt_count').notNull().default(1),
  lastError: text('last_error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const gmailAutomationState = pgTable('gmail_automation_state', {
  id: serial('id').primaryKey(),
  mailboxEmail: text('mailbox_email').notNull().unique(),
  enabled: boolean('enabled').notNull().default(true),
  encryptedRefreshToken: text('encrypted_refresh_token'),
  encryptedAccessToken: text('encrypted_access_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  tokenStatus: text('token_status').notNull().default('needs_connection'), // 'healthy' | 'needs_connection' | 'vacation_only' | 'revoked' | 'error'
  tokenError: text('token_error'),
  lastHistoryId: text('last_history_id'),
  watchExpiration: timestamp('watch_expiration'),
  watchTopic: text('watch_topic'),
  watchError: text('watch_error'),
  vacationEnabled: boolean('vacation_enabled').notNull().default(false),
  vacationUpdatedAt: timestamp('vacation_updated_at'),
  lastCheckedAt: timestamp('last_checked_at'),
  lastReplySentAt: timestamp('last_reply_sent_at'),
  pollerRunning: boolean('poller_running').notNull().default(false),
  pollerLastHeartbeatAt: timestamp('poller_last_heartbeat_at'),
  revokedAlertSentAt: timestamp('revoked_alert_sent_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sessionRefreshTokens = pgTable(
  'session_refresh_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    familyId: text('family_id').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    sessionVersion: integer('session_version').notNull().default(1),
    userAgent: text('user_agent'),
    expiresAt: timestamp('expires_at').notNull(),
    revokedAt: timestamp('revoked_at'),
    lastUsedAt: timestamp('last_used_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  }
);

