import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  companyName: text('company_name'),
  phone: text('phone'),
  role: text('role').notNull().default('customer'), // 'admin' | 'driver' | 'customer'
  status: text('status').notNull().default('active'), // 'active' | 'pending' | 'blocked'
  passwordHash: text('password_hash'),
  otpEnabled: boolean('otp_enabled').notNull().default(true),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const driversProfile = pgTable('drivers_profile', {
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
});

export const passwordResets = pgTable('password_resets', {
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
});

export const adminOtps = pgTable('admin_otps', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  otpHash: text('otp_hash').notNull(),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: timestamp('expires_at').notNull(),
  used: boolean('used').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const fleet = pgTable('fleet', {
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
});

export const drivers = pgTable('drivers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull().unique(),
  assignedTruckId: integer('assigned_truck_id').references(() => fleet.id),
  status: text('status').notNull().default('Available'), // 'Available' | 'On Trip' | 'Off Duty'
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const bookings = pgTable('bookings', {
  id: serial('id').primaryKey(),
  bookingRef: text('booking_ref').notNull().unique(),
  customerUserId: integer('customer_user_id').references(() => users.id),
  customerName: text('customer_name').notNull(),
  companyName: text('company_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  pickupLocation: text('pickup_location').notNull(),
  pickupLat: doublePrecision('pickup_lat'),
  pickupLng: doublePrecision('pickup_lng'),
  deliveryLocation: text('delivery_location').notNull(),
  deliveryLat: doublePrecision('delivery_lat'),
  deliveryLng: doublePrecision('delivery_lng'),
  estimatedDistanceKm: doublePrecision('estimated_distance_km'),
  estimatedDurationMin: integer('estimated_duration_min'),
  containerSize: text('container_size').notNull(),
  truckType: text('truck_type').notNull(),
  loadingDate: text('loading_date').notNull(),
  additionalInstructions: text('additional_instructions'),
  documentName: text('document_name'),
  documentPath: text('document_path'),
  status: text('status').notNull().default('Pending Review'), // 'Pending Review' | 'Quoted' | 'Confirmed' | 'Dispatched' | 'Completed' | 'Cancelled'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const trips = pgTable('trips', {
  id: serial('id').primaryKey(),
  tripRef: text('trip_ref').notNull().unique(),
  bookingId: integer('booking_id').references(() => bookings.id),
  driverId: integer('driver_id')
    .references(() => drivers.id)
    .notNull(),
  fleetId: integer('fleet_id').references(() => fleet.id),
  customerName: text('customer_name').notNull(),
  pickupLocation: text('pickup_location').notNull(),
  pickupLat: doublePrecision('pickup_lat'),
  pickupLng: doublePrecision('pickup_lng'),
  deliveryLocation: text('delivery_location').notNull(),
  deliveryLat: doublePrecision('delivery_lat'),
  deliveryLng: doublePrecision('delivery_lng'),
  containerSize: text('container_size').notNull(),
  containerNumber: text('container_number'),
  scheduledDate: text('scheduled_date').notNull(),
  status: text('status').notNull().default('Assigned'), // 'Assigned' | 'Reached Pickup' | 'Loaded' | 'In Transit' | 'Delivered'
  podPhotoPath: text('pod_photo_path'),
  podNotes: text('pod_notes'),
  deliveredAt: timestamp('delivered_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const quotations = pgTable('quotations', {
  id: serial('id').primaryKey(),
  quoteNumber: text('quote_number').notNull().unique(),
  bookingId: integer('booking_id').references(() => bookings.id),
  customerName: text('customer_name').notNull(),
  companyName: text('company_name').notNull(),
  customerEmail: text('customer_email').notNull(),
  customerPhone: text('customer_phone'),
  pickupLocation: text('pickup_location').notNull(),
  deliveryLocation: text('delivery_location').notNull(),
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
});

export const invoices = pgTable('invoices', {
  id: serial('id').primaryKey(),
  invoiceNumber: text('invoice_number').notNull().unique(),
  quotationId: integer('quotation_id').references(() => quotations.id),
  bookingId: integer('booking_id').references(() => bookings.id),
  customerName: text('customer_name').notNull(),
  companyName: text('company_name').notNull(),
  customerEmail: text('customer_email').notNull(),
  pickupLocation: text('pickup_location').notNull(),
  deliveryLocation: text('delivery_location').notNull(),
  serviceDescription: text('service_description').notNull(),
  subtotalAed: doublePrecision('subtotal_aed').notNull(),
  vatAmountAed: doublePrecision('vat_amount_aed').notNull(),
  totalAmountAed: doublePrecision('total_amount_aed').notNull(),
  paidAmountAed: doublePrecision('paid_amount_aed').notNull().default(0),
  dueDate: text('due_date').notNull(),
  status: text('status').notNull().default('Unpaid'), // 'Unpaid' | 'Partially Paid' | 'Paid' | 'Overdue'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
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
});

export const expenses = pgTable('expenses', {
  id: serial('id').primaryKey(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  amountAed: doublePrecision('amount_aed').notNull(),
  expenseDate: text('expense_date').notNull(),
  fleetId: integer('fleet_id').references(() => fleet.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const enquiries = pgTable('enquiries', {
  id: serial('id').primaryKey(),
  enquiryType: text('enquiry_type').notNull(), // 'Quote Request' | 'Contact Enquiry'
  name: text('name').notNull(),
  companyName: text('company_name'),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  serviceType: text('service_type'),
  pickupLocation: text('pickup_location'),
  deliveryLocation: text('delivery_location'),
  containerSize: text('container_size'),
  message: text('message').notNull(),
  status: text('status').notNull().default('New'), // 'New' | 'Reviewed' | 'Quoted' | 'Closed'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const siteContent = pgTable('site_content', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  title: text('title').notNull(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const settings = pgTable('settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorEmail: text('actor_email').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: text('details'),
  ipAddress: text('ip_address'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const bookingAlerts = pgTable('booking_alerts', {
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
});
