import { and, desc, eq, gt, lt, ne, sql } from 'drizzle-orm';
import crypto from 'crypto';
import { db } from './index.ts';
import { hashPassword } from '../lib/security.ts';
import {
  adminOtps,
  auditLogs,
  authLockouts,
  bookingAlerts,
  bookings,
  customerDocuments,
  drivers,
  driversProfile,
  enquiries,
  expenses,
  fleet,
  invoices,
  passwordResets,
  payments,
  quotations,
  settings,
  siteContent,
  trips,
  users,
  webauthnCredentials,
} from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureInitialSeed(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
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
          { key: 'trn_number', value: 'Configure TRN in Settings' },
          { key: 'invoice_prefix', value: 'GMG-INV' },
          { key: 'quote_prefix', value: 'GMG-QT' },
          { key: 'admin_notification_email', value: process.env.OWNER_EMAIL || 'karansinghgmtpt@gmail.com' },
          { key: 'whatsapp_number', value: process.env.WHATSAPP_NUMBER || '971500000000' },
          { key: 'office_location', value: 'Dubai, United Arab Emirates' },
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
            value: '+971 50 000 0000',
          },
          {
            key: 'contact_email',
            title: 'Operations Email',
            value: 'operations@gmgtransport.ae',
          },
          {
            key: 'office_address',
            title: 'Office Address',
            value: 'Dubai, United Arab Emirates (Operations across Jebel Ali, KIZAD & Mussafah)',
          },
        ];
        for (const item of defaultContent) {
          await db
            .insert(siteContent)
            .values(item)
            .onConflictDoNothing({ target: siteContent.key });
        }

        // Seed default admin account if ADMIN_PASSWORD or ADMIN_PASSCODE is provided in env
        const adminPass = process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSCODE;
        const adminEmail = (
          process.env.ADMIN_EMAIL ||
          process.env.OWNER_EMAIL ||
          'karansinghgmtpt@gmail.com'
        )
          .trim()
          .toLowerCase();
        if (adminPass && adminEmail) {
          const existingAdmin = await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, adminEmail))
            .limit(1);
          if (existingAdmin.length === 0) {
            const passwordHash = await hashPassword(adminPass);
            await db.insert(users).values({
              uid: `adm-${crypto.randomUUID()}`,
              email: adminEmail,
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
      } catch (err) {
        console.error('Seed check error:', err);
        seedPromise = null;
      }
    })();
  }
  return seedPromise;
}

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
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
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
    const emailLower = params.email.toLowerCase();
    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, emailLower))
      .limit(1);

    if (existingByEmail[0]) {
      const updated = await db
        .update(users)
        .set({
          uid: params.uid,
          name: existingByEmail[0].name || params.name,
          emailVerified: existingByEmail[0].emailVerified || Boolean(params.emailVerified),
          role:
            params.defaultRole === 'admin'
              ? 'admin'
              : existingByEmail[0].role,
        })
        .where(eq(users.id, existingByEmail[0].id))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: emailLower,
        name: params.name,
        emailVerified: Boolean(params.emailVerified),
        role: params.defaultRole,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: emailLower,
          name: params.name,
          emailVerified: Boolean(params.emailVerified),
        },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    wrapDbError('Failed to synchronize user account.', error);
  }
}

export async function hasAnyClaimedAdmin(): Promise<boolean> {
  try {
    const rows = await db
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.role, 'admin'));
    return rows.some((r) => Boolean(r.passwordHash));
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
    await db.insert(auditLogs).values(params);
  } catch (error) {
    console.error('Audit log error:', error);
  }
}

export async function getPublicSiteData() {
  try {
    await ensureInitialSeed();
    const [fleetRows, contentRows, settingRows] = await Promise.all([
      db.select().from(fleet).orderBy(fleet.id),
      db.select().from(siteContent),
      db.select().from(settings),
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
    const pendingBookings = allBookings.filter((b) => b.status === 'Pending Review').length;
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

export {
  db,
  users,
  fleet,
  drivers,
  driversProfile,
  passwordResets,
  authLockouts,
  bookings,
  trips,
  quotations,
  invoices,
  payments,
  expenses,
  enquiries,
  siteContent,
  settings,
  auditLogs,
  bookingAlerts,
  customerDocuments,
  webauthnCredentials,
};
