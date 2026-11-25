import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { and, desc, eq, or } from 'drizzle-orm';

dotenv.config();

import {
  auditLogs,
  bookingAlerts,
  bookings,
  createAdminOtp,
  db,
  drivers,
  enquiries,
  ensureInitialSeed,
  expenses,
  fleet,
  getAdminOverviewStats,
  getLatestActiveOtp,
  getPublicSiteData,
  getSettingValue,
  getUserByEmail,
  hasAnyClaimedAdmin,
  incrementOtpAttempt,
  invoices,
  logAudit,
  markOtpUsed,
  payments,
  quotations,
  settings,
  siteContent,
  trips,
  users,
} from './src/db/repository.ts';
import {
  cleanString,
  hashOtp,
  hashPassword,
  isValidEmail,
  loginRateLimiter,
  resetLoginRateLimit,
  resolveSafeUploadPath,
  signSessionToken,
  trackRateLimiter,
  verifyPassword,
} from './src/lib/security.ts';
import {
  isSmtpConfigured,
  sendAdminOtpEmail,
  sendBookingAlertSubscribedEmail,
  sendBookingEmails,
  sendBookingStatusUpdateEmail,
  sendDriverAssignmentEmail,
  sendEnquiryNotification,
  sendTripCompletedEmail,
} from './src/lib/mailer.ts';
import { AuthRequest, optionalAuth, requireAuth, requireRole } from './src/middleware/auth.ts';

const PORT = 3000;
const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');
const BOOKING_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'bookings');
const POD_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'pod');

function parsePositiveId(val: unknown): number | null {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function getAppBaseUrl(req?: express.Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  if (req) {
    const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : req.protocol || 'http';
    const host = req.get('host');
    if (host && /^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
      return `${proto}://${host}`;
    }
  }
  return 'http://localhost:3000';
}

async function notifyBookingSubscribers(params: {
  bookingId: number;
  statusKey: string;
  statusTitle: string;
  statusDetail: string;
  tripRef?: string | null;
  containerNumber?: string | null;
  req?: express.Request;
}) {
  try {
    const [bookingRows, subscribers] = await Promise.all([
      db.select().from(bookings).where(eq(bookings.id, params.bookingId)).limit(1),
      db
        .select()
        .from(bookingAlerts)
        .where(and(eq(bookingAlerts.bookingId, params.bookingId), eq(bookingAlerts.active, true))),
    ]);

    const booking = bookingRows[0];
    if (!booking || subscribers.length === 0) return;

    const baseUrl = getAppBaseUrl(params.req);
    const trackingUrl = `${baseUrl}/track?ref=${encodeURIComponent(booking.bookingRef)}`;

    for (const sub of subscribers) {
      if (sub.lastNotifiedStatus === params.statusKey) continue;

      const unsubscribeUrl = `${baseUrl}/api/bookings/track/unsubscribe?token=${encodeURIComponent(
        sub.unsubscribeToken
      )}`;
      const emailRes = await sendBookingStatusUpdateEmail({
        email: sub.email,
        bookingRef: booking.bookingRef,
        statusTitle: params.statusTitle,
        statusDetail: params.statusDetail,
        pickupLocation: booking.pickupLocation,
        deliveryLocation: booking.deliveryLocation,
        tripRef: params.tripRef,
        containerNumber: params.containerNumber,
        trackingUrl,
        unsubscribeUrl,
      });

      if (emailRes.sent) {
        await db
          .update(bookingAlerts)
          .set({ lastNotifiedStatus: params.statusKey })
          .where(eq(bookingAlerts.id, sub.id));
      }
    }
  } catch (err) {
    console.error('Subscriber notification dispatch error:', err);
  }
}

fs.mkdirSync(BOOKING_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(POD_UPLOAD_DIR, { recursive: true });

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const ALLOWED_IMG_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function makeMulter(destDir: string, allowedMimes: Set<string>) {
  return multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, destDir),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
        const safeExt = ext || '.bin';
        cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExt}`);
      },
    }),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      if (allowedMimes.has(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported file format. Allowed: PDF, JPG, PNG, WEBP.'));
      }
    },
  });
}

const bookingUpload = makeMulter(BOOKING_UPLOAD_DIR, ALLOWED_DOC_MIMES);
const podUpload = makeMulter(POD_UPLOAD_DIR, ALLOWED_IMG_MIMES);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'GMG TRANSPORT LLC' });
  });

  // Public site payload (fleet, editable copy, public settings, maps key availability)
  app.get('/api/site', async (_req, res) => {
    try {
      const data = await getPublicSiteData();
      res.json({
        ...data,
        mapsApiKeyConfigured: Boolean(
          process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY
        ),
        smtpConfigured: isSmtpConfigured(),
      });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to load site data' });
    }
  });

  // Public booking submission (defaults strictly to 'Pending Review')
  app.post(
    '/api/bookings',
    optionalAuth,
    (req, res, next) => {
      bookingUpload.single('document')(req, res, (err) => {
        if (err) {
          return res.status(400).json({ error: err.message || 'Invalid file upload' });
        }
        next();
      });
    },
    async (req: AuthRequest, res) => {
      try {
        await ensureInitialSeed();
        const customerName = cleanString(req.body.customerName, 120);
        const companyName = cleanString(req.body.companyName, 160);
        const email = cleanString(req.body.email, 160).toLowerCase();
        const phone = cleanString(req.body.phone, 40);
        const pickupLocation = cleanString(req.body.pickupLocation, 250);
        const deliveryLocation = cleanString(req.body.deliveryLocation, 250);
        const containerSize = cleanString(req.body.containerSize, 40);
        const truckType = cleanString(req.body.truckType, 80);
        const loadingDate = cleanString(req.body.loadingDate, 40);
        const additionalInstructions = cleanString(req.body.additionalInstructions, 1200);

        if (
          !customerName ||
          !companyName ||
          !isValidEmail(email) ||
          !phone ||
          !pickupLocation ||
          !deliveryLocation ||
          !containerSize ||
          !truckType ||
          !loadingDate
        ) {
          return res.status(400).json({
            error: 'Please complete all required booking fields with a valid email address.',
          });
        }

        const pickupLat = req.body.pickupLat ? Number(req.body.pickupLat) : null;
        const pickupLng = req.body.pickupLng ? Number(req.body.pickupLng) : null;
        const deliveryLat = req.body.deliveryLat ? Number(req.body.deliveryLat) : null;
        const deliveryLng = req.body.deliveryLng ? Number(req.body.deliveryLng) : null;
        const estimatedDistanceKm = req.body.estimatedDistanceKm
          ? Number(req.body.estimatedDistanceKm)
          : null;
        const estimatedDurationMin = req.body.estimatedDurationMin
          ? Math.round(Number(req.body.estimatedDurationMin))
          : null;

        const year = new Date().getFullYear();
        const randomCode = crypto.randomInt(1000, 9999);
        const bookingRef = `GMG-BK-${year}-${randomCode}`;

        const [created] = await db
          .insert(bookings)
          .values({
            bookingRef,
            customerUserId: req.user?.id ?? null,
            customerName,
            companyName,
            email,
            phone,
            pickupLocation,
            pickupLat: Number.isFinite(pickupLat) ? pickupLat : null,
            pickupLng: Number.isFinite(pickupLng) ? pickupLng : null,
            deliveryLocation,
            deliveryLat: Number.isFinite(deliveryLat) ? deliveryLat : null,
            deliveryLng: Number.isFinite(deliveryLng) ? deliveryLng : null,
            estimatedDistanceKm: Number.isFinite(estimatedDistanceKm) ? estimatedDistanceKm : null,
            estimatedDurationMin: Number.isFinite(estimatedDurationMin) ? estimatedDurationMin : null,
            containerSize,
            truckType,
            loadingDate,
            additionalInstructions: additionalInstructions || null,
            documentName: req.file ? req.file.originalname : null,
            documentPath: req.file ? req.file.filename : null,
            status: 'Pending Review',
          })
          .returning();

        const adminEmail = await getSettingValue(
          'admin_notification_email',
          process.env.OWNER_EMAIL || 'karansinghgmtpt@gmail.com'
        );

        await sendBookingEmails({
          adminEmail,
          customerEmail: email,
          customerName,
          bookingRef,
          pickupLocation,
          deliveryLocation,
          containerSize,
          loadingDate,
        });

        await logAudit({
          actorEmail: email,
          actorRole: req.user?.role || 'guest',
          action: 'CREATE_BOOKING_REQUEST',
          entityType: 'booking',
          entityId: bookingRef,
          details: `${pickupLocation} -> ${deliveryLocation} (${containerSize})`,
          ipAddress: req.ip,
        });

        res.status(201).json({
          booking: created,
          message:
            'Your truck request has been submitted for dispatch review. It is not a confirmed booking until approved by GMG TRANSPORT LLC.',
        });
      } catch (error: any) {
        console.error('Create booking failed:', error);
        res.status(500).json({ error: 'Unable to submit booking request. Please try again.' });
      }
    }
  );

  // Public booking status tracker by booking reference (no login required, PII omitted)
  app.get('/api/bookings/track', trackRateLimiter, async (req, res) => {
    try {
      const ref = cleanString(req.query.ref, 40).toUpperCase();
      if (!ref || !/^[A-Z0-9-]{6,40}$/.test(ref)) {
        return res.status(400).json({
          error: 'Enter a valid booking reference (for example, GMG-BK-2026-1234).',
        });
      }

      const rows = await db
        .select()
        .from(bookings)
        .where(eq(bookings.bookingRef, ref))
        .limit(1);
      const found = rows[0];
      if (!found) {
        return res.status(404).json({
          error: 'No booking found for that reference number. Please check and try again.',
        });
      }

      const linkedTrips = await db
        .select({
          tripRef: trips.tripRef,
          status: trips.status,
          scheduledDate: trips.scheduledDate,
          containerNumber: trips.containerNumber,
          updatedAt: trips.updatedAt,
          deliveredAt: trips.deliveredAt,
        })
        .from(trips)
        .where(eq(trips.bookingId, found.id))
        .limit(1);

      res.json({
        booking: {
          bookingRef: found.bookingRef,
          pickupLocation: found.pickupLocation,
          deliveryLocation: found.deliveryLocation,
          containerSize: found.containerSize,
          truckType: found.truckType,
          loadingDate: found.loadingDate,
          status: found.status,
          createdAt: found.createdAt,
        },
        trip: linkedTrips[0] || null,
        smtpConfigured: isSmtpConfigured(),
      });
    } catch (error) {
      console.error('Track booking failed:', error);
      res.status(500).json({ error: 'Unable to check booking status.' });
    }
  });

  // Subscribe to automatic SMTP email status updates while tracking a booking
  app.post('/api/bookings/track/alerts', trackRateLimiter, async (req, res) => {
    try {
      const ref = cleanString(req.body.bookingRef, 40).toUpperCase();
      const email = cleanString(req.body.email, 160).toLowerCase();

      if (!ref || !/^[A-Z0-9-]{6,40}$/.test(ref) || !isValidEmail(email)) {
        return res.status(400).json({
          error: 'Provide a valid booking reference and email address.',
        });
      }

      const bRows = await db
        .select()
        .from(bookings)
        .where(eq(bookings.bookingRef, ref))
        .limit(1);
      const found = bRows[0];
      if (!found) {
        return res.status(404).json({
          error: 'No booking found for that reference number.',
        });
      }

      const existingRows = await db
        .select()
        .from(bookingAlerts)
        .where(and(eq(bookingAlerts.bookingId, found.id), eq(bookingAlerts.email, email)))
        .limit(1);

      const smtpReady = isSmtpConfigured();
      const baseUrl = getAppBaseUrl(req);
      const trackingUrl = `${baseUrl}/track?ref=${encodeURIComponent(found.bookingRef)}`;

      if (existingRows[0]) {
        const sub = existingRows[0];
        if (sub.active) {
          return res.json({
            subscribed: true,
            alreadySubscribed: true,
            smtpConfigured: smtpReady,
            emailSent: false,
            message: smtpReady
              ? 'Automatic email status updates are already enabled for this email address.'
              : 'Email alert preference is already saved. Automatic emails will be dispatched once SMTP is configured by the administrator.',
          });
        }

        const newToken = crypto.randomBytes(24).toString('hex');
        await db
          .update(bookingAlerts)
          .set({ active: true, unsubscribeToken: newToken })
          .where(eq(bookingAlerts.id, sub.id));

        const mailResult = await sendBookingAlertSubscribedEmail({
          email,
          bookingRef: found.bookingRef,
          currentStatus: found.status,
          pickupLocation: found.pickupLocation,
          deliveryLocation: found.deliveryLocation,
          trackingUrl,
          unsubscribeUrl: `${baseUrl}/api/bookings/track/unsubscribe?token=${encodeURIComponent(
            newToken
          )}`,
        });

        await logAudit({
          actorEmail: email,
          actorRole: 'guest',
          action: 'REACTIVATE_BOOKING_ALERTS',
          entityType: 'booking',
          entityId: found.bookingRef,
          ipAddress: req.ip,
        });

        return res.json({
          subscribed: true,
          alreadySubscribed: false,
          smtpConfigured: smtpReady,
          emailSent: mailResult.sent,
          message: mailResult.sent
            ? 'Automatic email status updates enabled. A confirmation email has been sent.'
            : smtpReady
            ? 'Alert subscription saved, though the confirmation email could not be delivered right now.'
            : 'Alert preference saved. Automatic email updates will send once SMTP credentials are configured on the server.',
        });
      }

      const unsubscribeToken = crypto.randomBytes(24).toString('hex');
      await db.insert(bookingAlerts).values({
        bookingId: found.id,
        bookingRef: found.bookingRef,
        email,
        active: true,
        unsubscribeToken,
        lastNotifiedStatus: found.status,
      });

      const mailResult = await sendBookingAlertSubscribedEmail({
        email,
        bookingRef: found.bookingRef,
        currentStatus: found.status,
        pickupLocation: found.pickupLocation,
        deliveryLocation: found.deliveryLocation,
        trackingUrl,
        unsubscribeUrl: `${baseUrl}/api/bookings/track/unsubscribe?token=${encodeURIComponent(
          unsubscribeToken
        )}`,
      });

      await logAudit({
        actorEmail: email,
        actorRole: 'guest',
        action: 'SUBSCRIBE_BOOKING_ALERTS',
        entityType: 'booking',
        entityId: found.bookingRef,
        ipAddress: req.ip,
      });

      res.status(201).json({
        subscribed: true,
        alreadySubscribed: false,
        smtpConfigured: smtpReady,
        emailSent: mailResult.sent,
        message: mailResult.sent
          ? 'Automatic email status updates enabled. A confirmation email has been sent.'
          : smtpReady
          ? 'Alert subscription saved, though the confirmation email could not be delivered right now.'
          : 'Alert preference saved. Automatic email updates will send once SMTP credentials are configured on the server.',
      });
    } catch (error) {
      console.error('Subscribe booking alert failed:', error);
      res.status(500).json({ error: 'Unable to enable email updates right now.' });
    }
  });

  // One-click unsubscribe from booking tracking email alerts
  app.get('/api/bookings/track/unsubscribe', async (req, res) => {
    try {
      const token = cleanString(req.query.token, 128);
      if (!/^[a-f0-9]{32,128}$/i.test(token)) {
        return res
          .status(400)
          .type('html')
          .send(
            '<!doctype html><html><body style="font-family:sans-serif;padding:40px;color:#10243A"><h2>Invalid Unsubscribe Link</h2><p>This alert unsubscribe link is invalid or incomplete.</p></body></html>'
          );
      }

      const rows = await db
        .select()
        .from(bookingAlerts)
        .where(eq(bookingAlerts.unsubscribeToken, token))
        .limit(1);
      const sub = rows[0];
      if (!sub) {
        return res
          .status(404)
          .type('html')
          .send(
            '<!doctype html><html><body style="font-family:sans-serif;padding:40px;color:#10243A"><h2>Subscription Not Found</h2><p>No active booking alert was found for this link.</p></body></html>'
          );
      }

      await db
        .update(bookingAlerts)
        .set({ active: false })
        .where(eq(bookingAlerts.id, sub.id));

      return res
        .status(200)
        .type('html')
        .send(
          '<!doctype html><html><body style="font-family:sans-serif;padding:40px;color:#10243A"><h2>Unsubscribed from Booking Status Alerts</h2><p>You will no longer receive automatic email updates for this booking reference from GMG TRANSPORT LLC.</p><p><a href="/track" style="color:#10243A;font-weight:600">Return to Shipment Tracker</a></p></body></html>'
        );
    } catch (error) {
      console.error('Unsubscribe alert error:', error);
      return res
        .status(500)
        .type('html')
        .send(
          '<!doctype html><html><body style="font-family:sans-serif;padding:40px;color:#10243A"><h2>Error</h2><p>Unable to process unsubscribe request right now.</p></body></html>'
        );
    }
  });

  // Public quote request & contact enquiry
  app.post('/api/enquiries', async (req, res) => {
    try {
      await ensureInitialSeed();
      const enquiryType =
        req.body.enquiryType === 'Quote Request' ? 'Quote Request' : 'Contact Enquiry';
      const name = cleanString(req.body.name, 120);
      const companyName = cleanString(req.body.companyName, 160);
      const email = cleanString(req.body.email, 160).toLowerCase();
      const phone = cleanString(req.body.phone, 40);
      const serviceType = cleanString(req.body.serviceType, 120);
      const pickupLocation = cleanString(req.body.pickupLocation, 250);
      const deliveryLocation = cleanString(req.body.deliveryLocation, 250);
      const containerSize = cleanString(req.body.containerSize, 40);
      const message = cleanString(req.body.message, 2000);

      if (!name || !isValidEmail(email) || !phone || !message) {
        return res.status(400).json({
          error: 'Please provide your name, valid email, phone number, and details.',
        });
      }

      const [created] = await db
        .insert(enquiries)
        .values({
          enquiryType,
          name,
          companyName: companyName || null,
          email,
          phone,
          serviceType: serviceType || null,
          pickupLocation: pickupLocation || null,
          deliveryLocation: deliveryLocation || null,
          containerSize: containerSize || null,
          message,
          status: 'New',
        })
        .returning();

      const adminEmail = await getSettingValue(
        'admin_notification_email',
        process.env.OWNER_EMAIL || 'karansinghgmtpt@gmail.com'
      );

      await sendEnquiryNotification({
        adminEmail,
        enquiryType,
        name,
        email,
        phone,
        message: `${serviceType ? `Service: ${serviceType}\n` : ''}${pickupLocation ? `Pickup: ${pickupLocation}\n` : ''}${deliveryLocation ? `Delivery: ${deliveryLocation}\n` : ''}${message}`,
      });

      res.status(201).json({
        enquiry: created,
        message: 'Thank you. Our UAE operations team has received your enquiry.',
      });
    } catch (error) {
      console.error('Create enquiry failed:', error);
      res.status(500).json({ error: 'Unable to submit enquiry.' });
    }
  });

  // Auth setup status (first-run admin claim check)
  app.get('/api/auth/setup-status', async (_req, res) => {
    try {
      await ensureInitialSeed();
      const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE);
      const claimed = await hasAnyClaimedAdmin();
      res.json({
        needsAdminClaim: !envPasscodeConfigured && !claimed,
        smtpConfigured: isSmtpConfigured(),
      });
    } catch (error) {
      console.error('Setup status check failed:', error);
      res.status(500).json({ error: 'Unable to verify setup state.' });
    }
  });

  // First-run atomic owner/admin claim (locked once claimed or if ADMIN_PASSCODE is set)
  app.post('/api/auth/admin/claim', loginRateLimiter, async (req, res) => {
    try {
      await ensureInitialSeed();
      if (process.env.ADMIN_PASSCODE) {
        return res.status(403).json({
          error: 'Administrator passcode is managed via server environment configuration.',
        });
      }
      const alreadyClaimed = await hasAnyClaimedAdmin();
      if (alreadyClaimed) {
        return res.status(403).json({
          error: 'Administrator account has already been claimed. Please sign in.',
        });
      }

      const email = cleanString(req.body.email, 160).toLowerCase();
      const name = cleanString(req.body.name, 120) || 'Operations Owner';
      const password = typeof req.body.password === 'string' ? req.body.password : '';

      if (!isValidEmail(email) || password.length < 8) {
        return res.status(400).json({
          error: 'Provide a valid owner email and a password of at least 8 characters.',
        });
      }

      const passwordHash = await hashPassword(password);
      const existing = await getUserByEmail(email);

      let adminUser;
      if (existing) {
        const [updated] = await db
          .update(users)
          .set({ role: 'admin', passwordHash, name, isActive: true })
          .where(eq(users.id, existing.id))
          .returning();
        adminUser = updated;
      } else {
        const [inserted] = await db
          .insert(users)
          .values({
            uid: `adm-${crypto.randomUUID()}`,
            email,
            name,
            role: 'admin',
            passwordHash,
            otpEnabled: true,
          })
          .returning();
        adminUser = inserted;
      }

      resetLoginRateLimit(req);
      const token = signSessionToken({
        userId: adminUser.id,
        uid: adminUser.uid,
        email: adminUser.email,
        name: adminUser.name,
        role: 'admin',
        otpVerified: true,
      });

      await logAudit({
        actorEmail: adminUser.email,
        actorRole: 'admin',
        action: 'CLAIM_INITIAL_ADMIN',
        entityType: 'user',
        entityId: String(adminUser.id),
        ipAddress: req.ip,
      });

      res.json({
        token,
        user: {
          id: adminUser.id,
          email: adminUser.email,
          name: adminUser.name,
          role: adminUser.role,
        },
      });
    } catch (error) {
      console.error('Admin claim failed:', error);
      res.status(500).json({ error: 'Unable to complete administrator setup.' });
    }
  });

  // Admin Login (Passcode/Password + Email OTP when SMTP is configured)
  app.post('/api/auth/admin/login', loginRateLimiter, async (req, res) => {
    try {
      await ensureInitialSeed();
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';

      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const envPasscode = process.env.ADMIN_PASSCODE;
      const existingUser = await getUserByEmail(email);

      let authenticated = false;
      let adminUser = existingUser;

      if (envPasscode) {
        const expectedOwner = (process.env.OWNER_EMAIL || 'karansinghgmtpt@gmail.com').toLowerCase();
        const isAllowedAdmin =
          email === expectedOwner || (existingUser && existingUser.role === 'admin');
        if (isAllowedAdmin && password.length === envPasscode.length) {
          authenticated = crypto.timingSafeEqual(
            Buffer.from(password),
            Buffer.from(envPasscode)
          );
        }
        if (authenticated && !adminUser) {
          const [created] = await db
            .insert(users)
            .values({
              uid: `adm-${crypto.randomUUID()}`,
              email,
              name: 'GMG Operations Owner',
              role: 'admin',
            })
            .returning();
          adminUser = created;
        }
      } else if (existingUser && existingUser.role === 'admin' && existingUser.passwordHash) {
        authenticated = await verifyPassword(password, existingUser.passwordHash);
      }

      if (!authenticated || !adminUser || !adminUser.isActive) {
        return res.status(401).json({ error: 'Invalid administrator credentials.' });
      }

      // If SMTP is configured and OTP is enabled on admin account, issue Email OTP challenge
      if (isSmtpConfigured() && adminUser.otpEnabled) {
        const otpCode = String(crypto.randomInt(100000, 999999));
        const otpHash = hashOtp(otpCode, adminUser.email);
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
        await createAdminOtp(adminUser.email, otpHash, expiresAt);
        await sendAdminOtpEmail({ email: adminUser.email, otp: otpCode });

        return res.json({
          requiresOtp: true,
          email: adminUser.email,
          message: 'A 6-digit verification code has been sent to your administrator email.',
        });
      }

      resetLoginRateLimit(req);
      const token = signSessionToken({
        userId: adminUser.id,
        uid: adminUser.uid,
        email: adminUser.email,
        name: adminUser.name,
        role: 'admin',
        otpVerified: true,
      });

      await logAudit({
        actorEmail: adminUser.email,
        actorRole: 'admin',
        action: 'ADMIN_LOGIN',
        entityType: 'session',
        ipAddress: req.ip,
      });

      res.json({
        token,
        user: {
          id: adminUser.id,
          email: adminUser.email,
          name: adminUser.name,
          role: adminUser.role,
        },
      });
    } catch (error) {
      console.error('Admin login error:', error);
      res.status(500).json({ error: 'Authentication service error.' });
    }
  });

  // Verify Email OTP for Admin Login
  app.post('/api/auth/admin/verify-otp', loginRateLimiter, async (req, res) => {
    try {
      const email = cleanString(req.body.email, 160).toLowerCase();
      const otp = cleanString(req.body.otp, 12);

      if (!isValidEmail(email) || !/^\d{6}$/.test(otp)) {
        return res.status(400).json({ error: 'Enter a valid email and 6-digit OTP code.' });
      }

      const record = await getLatestActiveOtp(email);
      if (!record || record.used || record.expiresAt < new Date()) {
        return res.status(401).json({ error: 'OTP has expired or is invalid. Please log in again.' });
      }

      if (record.attempts >= 5) {
        return res.status(429).json({ error: 'Maximum OTP attempts exceeded. Please sign in again.' });
      }

      const providedHash = hashOtp(otp, email);
      const match = crypto.timingSafeEqual(
        Buffer.from(providedHash, 'hex'),
        Buffer.from(record.otpHash, 'hex')
      );

      if (!match) {
        await incrementOtpAttempt(record.id);
        return res.status(401).json({ error: 'Incorrect verification code.' });
      }

      await markOtpUsed(record.id);
      const adminUser = await getUserByEmail(email);
      if (!adminUser || adminUser.role !== 'admin' || !adminUser.isActive) {
        return res.status(403).json({ error: 'Administrator account unavailable.' });
      }

      resetLoginRateLimit(req);
      const token = signSessionToken({
        userId: adminUser.id,
        uid: adminUser.uid,
        email: adminUser.email,
        name: adminUser.name,
        role: 'admin',
        otpVerified: true,
      });

      await logAudit({
        actorEmail: adminUser.email,
        actorRole: 'admin',
        action: 'ADMIN_OTP_VERIFIED',
        entityType: 'session',
        ipAddress: req.ip,
      });

      res.json({
        token,
        user: {
          id: adminUser.id,
          email: adminUser.email,
          name: adminUser.name,
          role: adminUser.role,
        },
      });
    } catch (error) {
      console.error('OTP verification failed:', error);
      res.status(500).json({ error: 'Failed to verify OTP code.' });
    }
  });

  // Driver Login
  app.post('/api/auth/driver/login', loginRateLimiter, async (req, res) => {
    try {
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Driver email and password are required.' });
      }

      const user = await getUserByEmail(email);
      if (!user || user.role !== 'driver' || !user.passwordHash || !user.isActive) {
        return res.status(401).json({ error: 'Invalid driver credentials.' });
      }

      const ok = await verifyPassword(password, user.passwordHash);
      if (!ok) {
        return res.status(401).json({ error: 'Invalid driver credentials.' });
      }

      resetLoginRateLimit(req);
      const token = signSessionToken({
        userId: user.id,
        uid: user.uid,
        email: user.email,
        name: user.name,
        role: 'driver',
      });

      await logAudit({
        actorEmail: user.email,
        actorRole: 'driver',
        action: 'DRIVER_LOGIN',
        entityType: 'session',
        ipAddress: req.ip,
      });

      res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      });
    } catch (error) {
      console.error('Driver login error:', error);
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  // Customer Registration
  app.post('/api/auth/customer/register', loginRateLimiter, async (req, res) => {
    try {
      const name = cleanString(req.body.name, 120);
      const companyName = cleanString(req.body.companyName, 160);
      const phone = cleanString(req.body.phone, 40);
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';

      if (!name || !isValidEmail(email) || password.length < 8) {
        return res.status(400).json({
          error: 'Name, valid email, and a password of at least 8 characters are required.',
        });
      }

      const existing = await getUserByEmail(email);
      if (existing) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }

      const passwordHash = await hashPassword(password);
      const [created] = await db
        .insert(users)
        .values({
          uid: `cust-${crypto.randomUUID()}`,
          email,
          name,
          companyName: companyName || null,
          phone: phone || null,
          role: 'customer',
          passwordHash,
        })
        .returning();

      const token = signSessionToken({
        userId: created.id,
        uid: created.uid,
        email: created.email,
        name: created.name,
        role: 'customer',
      });

      res.status(201).json({
        token,
        user: {
          id: created.id,
          email: created.email,
          name: created.name,
          companyName: created.companyName,
          phone: created.phone,
          role: created.role,
        },
      });
    } catch (error) {
      console.error('Customer registration failed:', error);
      res.status(500).json({ error: 'Unable to create customer account.' });
    }
  });

  // Customer Login
  app.post('/api/auth/customer/login', loginRateLimiter, async (req, res) => {
    try {
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const user = await getUserByEmail(email);
      if (!user || !user.passwordHash || !user.isActive) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const ok = await verifyPassword(password, user.passwordHash);
      if (!ok) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      resetLoginRateLimit(req);
      const token = signSessionToken({
        userId: user.id,
        uid: user.uid,
        email: user.email,
        name: user.name,
        role: user.role as 'admin' | 'driver' | 'customer',
      });

      res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          companyName: user.companyName,
          phone: user.phone,
          role: user.role,
        },
      });
    } catch (error) {
      console.error('Customer login error:', error);
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  // Current Authenticated Profile (works for Firebase Google Sign-In & Bearer sessions)
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const fullUser = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          companyName: users.companyName,
          phone: users.phone,
          role: users.role,
        })
        .from(users)
        .where(eq(users.id, req.user!.id))
        .limit(1);
      res.json({ user: fullUser[0] || req.user });
    } catch (error) {
      res.status(500).json({ error: 'Unable to load account profile.' });
    }
  });

  // Customer Dashboard Data
  app.get('/api/customer/dashboard', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userEmail = req.user!.email.toLowerCase();
      const [custBookings, custQuotes, custInvoices] = await Promise.all([
        db
          .select()
          .from(bookings)
          .where(or(eq(bookings.customerUserId, req.user!.id), eq(bookings.email, userEmail)))
          .orderBy(desc(bookings.createdAt)),
        db
          .select()
          .from(quotations)
          .where(eq(quotations.customerEmail, userEmail))
          .orderBy(desc(quotations.createdAt)),
        db
          .select()
          .from(invoices)
          .where(eq(invoices.customerEmail, userEmail))
          .orderBy(desc(invoices.createdAt)),
      ]);

      const bookingIds = custBookings.map((b) => b.id);
      const allTrips = await db.select().from(trips).orderBy(desc(trips.createdAt));
      const custTrips = allTrips
        .filter((t) => t.bookingId && bookingIds.includes(t.bookingId))
        .map((t) => ({
          id: t.id,
          tripRef: t.tripRef,
          bookingId: t.bookingId,
          pickupLocation: t.pickupLocation,
          deliveryLocation: t.deliveryLocation,
          containerSize: t.containerSize,
          containerNumber: t.containerNumber,
          scheduledDate: t.scheduledDate,
          status: t.status,
          podPhotoPath: t.podPhotoPath,
          podNotes: t.podNotes,
          deliveredAt: t.deliveredAt,
        }));

      res.json({
        bookings: custBookings,
        quotations: custQuotes,
        invoices: custInvoices,
        trips: custTrips,
      });
    } catch (error) {
      console.error('Customer dashboard fetch failed:', error);
      res.status(500).json({ error: 'Unable to load customer dashboard.' });
    }
  });

  // Customer respond to quotation (Accept / Reject)
  app.post('/api/customer/quotations/:id/respond', requireAuth, async (req: AuthRequest, res) => {
    try {
      const quoteId = parsePositiveId(req.params.id);
      if (!quoteId) return res.status(400).json({ error: 'Invalid quotation ID.' });
      const decision = req.body.status === 'Accepted' ? 'Accepted' : 'Rejected';
      const rows = await db.select().from(quotations).where(eq(quotations.id, quoteId)).limit(1);
      const quote = rows[0];
      if (!quote || quote.customerEmail.toLowerCase() !== req.user!.email.toLowerCase()) {
        return res.status(404).json({ error: 'Quotation not found.' });
      }

      const [updated] = await db
        .update(quotations)
        .set({ status: decision })
        .where(eq(quotations.id, quoteId))
        .returning();

      res.json({ quotation: updated });
    } catch (error) {
      res.status(500).json({ error: 'Unable to update quotation response.' });
    }
  });

  // Driver Dashboard: Only assigned trips, zero financial or other drivers' records
  app.get('/api/driver/trips', requireAuth, requireRole('driver'), async (req: AuthRequest, res) => {
    try {
      const driverRows = await db
        .select()
        .from(drivers)
        .where(eq(drivers.userId, req.user!.id))
        .limit(1);
      const driver = driverRows[0];
      if (!driver) {
        return res.json({ driver: null, trips: [] });
      }

      const driverTrips = await db
        .select({
          id: trips.id,
          tripRef: trips.tripRef,
          customerName: trips.customerName,
          pickupLocation: trips.pickupLocation,
          pickupLat: trips.pickupLat,
          pickupLng: trips.pickupLng,
          deliveryLocation: trips.deliveryLocation,
          deliveryLat: trips.deliveryLat,
          deliveryLng: trips.deliveryLng,
          containerSize: trips.containerSize,
          containerNumber: trips.containerNumber,
          scheduledDate: trips.scheduledDate,
          status: trips.status,
          podPhotoPath: trips.podPhotoPath,
          podNotes: trips.podNotes,
          deliveredAt: trips.deliveredAt,
        })
        .from(trips)
        .where(eq(trips.driverId, driver.id))
        .orderBy(desc(trips.createdAt));

      res.json({
        driver: {
          id: driver.id,
          fullName: driver.fullName,
          phone: driver.phone,
          status: driver.status,
        },
        trips: driverTrips,
      });
    } catch (error) {
      console.error('Driver trips error:', error);
      res.status(500).json({ error: 'Unable to load assigned trips.' });
    }
  });

  // Driver updates trip status and submits POD photo + notes
  app.patch(
    '/api/driver/trips/:id/status',
    requireAuth,
    requireRole('driver'),
    (req, res, next) => {
      podUpload.single('podPhoto')(req, res, (err) => {
        if (err) {
          return res.status(400).json({ error: err.message || 'Invalid POD photo upload' });
        }
        next();
      });
    },
    async (req: AuthRequest, res) => {
      try {
        const tripId = parsePositiveId(req.params.id);
        if (!tripId) return res.status(400).json({ error: 'Invalid trip ID.' });
        const allowedStatuses = ['Assigned', 'Reached Pickup', 'Loaded', 'In Transit', 'Delivered'];
        const nextStatus = cleanString(req.body.status, 40);
        if (!allowedStatuses.includes(nextStatus)) {
          return res.status(400).json({ error: 'Invalid trip milestone status.' });
        }

        const driverRows = await db
          .select()
          .from(drivers)
          .where(eq(drivers.userId, req.user!.id))
          .limit(1);
        const driver = driverRows[0];
        if (!driver) {
          return res.status(403).json({ error: 'Driver profile not found.' });
        }

        const tripRows = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
        const trip = tripRows[0];
        if (!trip || trip.driverId !== driver.id) {
          return res.status(404).json({ error: 'Assigned trip not found.' });
        }

        const podNotes = cleanString(req.body.podNotes, 1000);
        const updateData: Record<string, unknown> = {
          status: nextStatus,
          updatedAt: new Date(),
        };
        if (podNotes) updateData.podNotes = podNotes;
        if (req.file) updateData.podPhotoPath = req.file.filename;
        if (nextStatus === 'Delivered') updateData.deliveredAt = new Date();

        const [updated] = await db
          .update(trips)
          .set(updateData)
          .where(eq(trips.id, tripId))
          .returning();

        if (nextStatus === 'Delivered') {
          if (trip.fleetId) {
            await db.update(fleet).set({ status: 'Available' }).where(eq(fleet.id, trip.fleetId));
          }
          await db.update(drivers).set({ status: 'Available' }).where(eq(drivers.id, driver.id));
          if (trip.bookingId) {
            await db
              .update(bookings)
              .set({ status: 'Completed', updatedAt: new Date() })
              .where(eq(bookings.id, trip.bookingId));
          }

          const adminEmail = await getSettingValue(
            'admin_notification_email',
            process.env.OWNER_EMAIL || 'karansinghgmtpt@gmail.com'
          );
          let customerEmail: string | undefined;
          if (trip.bookingId) {
            const bRows = await db
              .select({ email: bookings.email })
              .from(bookings)
              .where(eq(bookings.id, trip.bookingId))
              .limit(1);
            customerEmail = bRows[0]?.email;
          }
          await sendTripCompletedEmail({
            adminEmail,
            customerEmail,
            tripRef: trip.tripRef,
            deliveryLocation: trip.deliveryLocation,
          });
        }

        if (trip.bookingId) {
          await notifyBookingSubscribers({
            bookingId: trip.bookingId,
            statusKey: `trip:${nextStatus}`,
            statusTitle: `Trip ${nextStatus}`,
            statusDetail:
              nextStatus === 'Delivered'
                ? `Your cargo has been delivered at ${trip.deliveryLocation}.`
                : `Your assigned shipment has reached milestone: ${nextStatus}.`,
            tripRef: trip.tripRef,
            containerNumber: trip.containerNumber,
            req,
          });
        }

        await logAudit({
          actorEmail: req.user!.email,
          actorRole: 'driver',
          action: 'UPDATE_TRIP_STATUS',
          entityType: 'trip',
          entityId: trip.tripRef,
          details: `Status -> ${nextStatus}`,
          ipAddress: req.ip,
        });

        res.json({ trip: updated });
      } catch (error) {
        console.error('Update trip status failed:', error);
        res.status(500).json({ error: 'Unable to update trip status.' });
      }
    }
  );

  // Authorized file downloads (booking docs & POD photos)
  app.get('/api/uploads/:folder/:filename', requireAuth, async (req: AuthRequest, res) => {
    try {
      const folder = req.params.folder;
      const filename = req.params.filename;
      if (folder !== 'bookings' && folder !== 'pod') {
        return res.status(400).json({ error: 'Invalid folder' });
      }

      const baseDir = folder === 'bookings' ? BOOKING_UPLOAD_DIR : POD_UPLOAD_DIR;
      const safePath = resolveSafeUploadPath(baseDir, filename);
      if (!safePath || !fs.existsSync(safePath)) {
        return res.status(404).json({ error: 'File not found' });
      }

      if (req.user!.role === 'admin') {
        return res.sendFile(safePath);
      }

      if (folder === 'bookings') {
        const rows = await db
          .select()
          .from(bookings)
          .where(eq(bookings.documentPath, filename))
          .limit(1);
        const b = rows[0];
        if (!b || b.email.toLowerCase() !== req.user!.email.toLowerCase()) {
          return res.status(403).json({ error: 'Forbidden' });
        }
        return res.sendFile(safePath);
      }

      // POD photo: check if driver or owning customer
      const tripRows = await db
        .select()
        .from(trips)
        .where(eq(trips.podPhotoPath, filename))
        .limit(1);
      const t = tripRows[0];
      if (!t) return res.status(404).json({ error: 'File not found' });

      if (req.user!.role === 'driver') {
        const dRows = await db
          .select()
          .from(drivers)
          .where(eq(drivers.userId, req.user!.id))
          .limit(1);
        if (dRows[0]?.id !== t.driverId) return res.status(403).json({ error: 'Forbidden' });
        return res.sendFile(safePath);
      }

      if (t.bookingId) {
        const bRows = await db.select().from(bookings).where(eq(bookings.id, t.bookingId)).limit(1);
        if (bRows[0]?.email.toLowerCase() === req.user!.email.toLowerCase()) {
          return res.sendFile(safePath);
        }
      }
      return res.status(403).json({ error: 'Forbidden' });
    } catch {
      res.status(500).json({ error: 'Unable to retrieve file.' });
    }
  });

  // ---------------- ADMIN ROUTES ----------------
  app.use('/api/admin', requireAuth, requireRole('admin'));

  app.get('/api/admin/overview', async (_req, res) => {
    try {
      const stats = await getAdminOverviewStats();
      const [recentBookings, recentLogs, allInvoices, allExpenses] = await Promise.all([
        db.select().from(bookings).orderBy(desc(bookings.createdAt)).limit(8),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(10),
        db.select().from(invoices),
        db.select().from(expenses),
      ]);

      // Build monthly revenue vs expense series from actual records
      const monthMap: Record<string, { month: string; revenue: number; expenses: number }> = {};
      for (const inv of allInvoices) {
        const m = inv.createdAt.toISOString().slice(0, 7);
        if (!monthMap[m]) monthMap[m] = { month: m, revenue: 0, expenses: 0 };
        monthMap[m].revenue += inv.paidAmountAed;
      }
      for (const exp of allExpenses) {
        const m = exp.expenseDate.slice(0, 7);
        if (!monthMap[m]) monthMap[m] = { month: m, revenue: 0, expenses: 0 };
        monthMap[m].expenses += exp.amountAed;
      }
      const financialSeries = Object.values(monthMap).sort((a, b) =>
        a.month.localeCompare(b.month)
      );

      res.json({ stats, recentBookings, recentLogs, financialSeries });
    } catch (error: any) {
      res.status(500).json({ error: error.message || 'Failed to load overview.' });
    }
  });

  // Customers list
  app.get('/api/admin/customers', async (_req, res) => {
    try {
      const [customerUsers, allBookings, allInvoices] = await Promise.all([
        db.select().from(users).where(eq(users.role, 'customer')).orderBy(desc(users.createdAt)),
        db.select().from(bookings),
        db.select().from(invoices),
      ]);
      const sanitized = customerUsers.map((u) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        companyName: u.companyName,
        phone: u.phone,
        isActive: u.isActive,
        createdAt: u.createdAt,
        bookingCount: allBookings.filter((b) => b.email.toLowerCase() === u.email.toLowerCase()).length,
        totalBilledAed: allInvoices
          .filter((i) => i.customerEmail.toLowerCase() === u.email.toLowerCase())
          .reduce((s, i) => s + i.totalAmountAed, 0),
      }));
      res.json({ customers: sanitized });
    } catch {
      res.status(500).json({ error: 'Failed to load customers.' });
    }
  });

  // Bookings CRUD
  app.get('/api/admin/bookings', async (_req, res) => {
    try {
      const rows = await db.select().from(bookings).orderBy(desc(bookings.createdAt));
      res.json({ bookings: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load bookings.' });
    }
  });

  app.patch('/api/admin/bookings/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid booking ID.' });
      const allowed = ['Pending Review', 'Quoted', 'Confirmed', 'Dispatched', 'Completed', 'Cancelled'];
      const status = cleanString(req.body.status, 40);
      if (!allowed.includes(status)) {
        return res.status(400).json({ error: 'Invalid booking status.' });
      }
      const [updated] = await db
        .update(bookings)
        .set({ status, updatedAt: new Date() })
        .where(eq(bookings.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Booking not found.' });

      await notifyBookingSubscribers({
        bookingId: updated.id,
        statusKey: `booking:${status}`,
        statusTitle: `Booking ${status}`,
        statusDetail: `Your booking request status has been updated by GMG TRANSPORT LLC dispatch to: ${status}.`,
        req,
      });

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'UPDATE_BOOKING_STATUS',
        entityType: 'booking',
        entityId: updated.bookingRef,
        details: `Status -> ${status}`,
        ipAddress: req.ip,
      });
      res.json({ booking: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update booking.' });
    }
  });

  // Fleet Management
  app.get('/api/admin/fleet', async (_req, res) => {
    try {
      await ensureInitialSeed();
      const rows = await db.select().from(fleet).orderBy(fleet.id);
      res.json({ fleet: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load fleet.' });
    }
  });

  app.post('/api/admin/fleet', async (req: AuthRequest, res) => {
    try {
      const unitCode = cleanString(req.body.unitCode, 40).toUpperCase();
      const title = cleanString(req.body.title, 160);
      const truckType = cleanString(req.body.truckType, 80);
      const containerCapacity = cleanString(req.body.containerCapacity, 60);
      const allowedFleetStatuses = ['Available', 'On Trip', 'Maintenance'];
      const rawStatus = cleanString(req.body.status, 40) || 'Available';
      const status = allowedFleetStatuses.includes(rawStatus) ? rawStatus : 'Available';
      const imageUrl =
        cleanString(req.body.imageUrl, 300) ||
        '/src/assets/images/fleet_container_chassis_1795545268962.jpg';
      const notes = cleanString(req.body.notes, 500);

      if (!unitCode || !title || !truckType || !containerCapacity) {
        return res.status(400).json({ error: 'Unit code, title, truck type, and capacity are required.' });
      }

      const [created] = await db
        .insert(fleet)
        .values({ unitCode, title, truckType, containerCapacity, status, imageUrl, notes })
        .returning();

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'CREATE_FLEET_UNIT',
        entityType: 'fleet',
        entityId: unitCode,
        ipAddress: req.ip,
      });
      res.status(201).json({ unit: created });
    } catch {
      res.status(500).json({ error: 'Failed to add fleet record.' });
    }
  });

  app.patch('/api/admin/fleet/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid fleet ID.' });
      const allowedFleetStatuses = ['Available', 'On Trip', 'Maintenance'];
      const nextStatus = cleanString(req.body.status, 40);
      if (!allowedFleetStatuses.includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid fleet availability status.' });
      }
      const [updated] = await db
        .update(fleet)
        .set({
          title: cleanString(req.body.title, 160),
          truckType: cleanString(req.body.truckType, 80),
          containerCapacity: cleanString(req.body.containerCapacity, 60),
          status: nextStatus,
          notes: cleanString(req.body.notes, 500) || null,
          updatedAt: new Date(),
        })
        .where(eq(fleet.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Fleet record not found.' });

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'UPDATE_FLEET_UNIT',
        entityType: 'fleet',
        entityId: updated.unitCode,
        details: `Status -> ${updated.status}`,
        ipAddress: req.ip,
      });
      res.json({ unit: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update fleet record.' });
    }
  });

  app.delete('/api/admin/fleet/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid fleet ID.' });
      const [deleted] = await db.delete(fleet).where(eq(fleet.id, id)).returning();
      if (!deleted) return res.status(404).json({ error: 'Fleet record not found.' });

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'DELETE_FLEET_UNIT',
        entityType: 'fleet',
        entityId: deleted.unitCode,
        ipAddress: req.ip,
      });
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Cannot delete fleet unit linked to active trips or drivers.' });
    }
  });

  // Driver Management (also provisions driver login credentials safely with scrypt)
  app.get('/api/admin/drivers', async (_req, res) => {
    try {
      const rows = await db.select().from(drivers).orderBy(desc(drivers.createdAt));
      res.json({ drivers: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load drivers.' });
    }
  });

  app.post('/api/admin/drivers', async (req: AuthRequest, res) => {
    try {
      const fullName = cleanString(req.body.fullName, 120);
      const phone = cleanString(req.body.phone, 40);
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const assignedTruckId = req.body.assignedTruckId ? Number(req.body.assignedTruckId) : null;
      const notes = cleanString(req.body.notes, 500);

      if (!fullName || !phone || !isValidEmail(email) || password.length < 8) {
        return res.status(400).json({
          error: 'Driver name, phone, valid email, and password (min 8 chars) are required.',
        });
      }

      const existingUser = await getUserByEmail(email);
      if (existingUser) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }

      const passwordHash = await hashPassword(password);
      const [newUser] = await db
        .insert(users)
        .values({
          uid: `drv-${crypto.randomUUID()}`,
          email,
          name: fullName,
          phone,
          role: 'driver',
          passwordHash,
        })
        .returning();

      const [created] = await db
        .insert(drivers)
        .values({
          userId: newUser.id,
          fullName,
          phone,
          email,
          assignedTruckId,
          status: 'Available',
          notes: notes || null,
        })
        .returning();

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'CREATE_DRIVER',
        entityType: 'driver',
        entityId: String(created.id),
        details: email,
        ipAddress: req.ip,
      });
      res.status(201).json({ driver: created });
    } catch {
      res.status(500).json({ error: 'Failed to create driver.' });
    }
  });

  app.patch('/api/admin/drivers/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid driver ID.' });
      const allowedDriverStatuses = ['Available', 'On Trip', 'Off Duty'];
      const nextStatus = cleanString(req.body.status, 40) || 'Available';
      if (!allowedDriverStatuses.includes(nextStatus)) {
        return res.status(400).json({ error: 'Invalid driver status.' });
      }
      const [updated] = await db
        .update(drivers)
        .set({
          fullName: cleanString(req.body.fullName, 120),
          phone: cleanString(req.body.phone, 40),
          assignedTruckId: req.body.assignedTruckId ? Number(req.body.assignedTruckId) : null,
          status: nextStatus,
          notes: cleanString(req.body.notes, 500) || null,
        })
        .where(eq(drivers.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Driver not found.' });
      res.json({ driver: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update driver.' });
    }
  });

  app.delete('/api/admin/drivers/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid driver ID.' });
      const [deleted] = await db.delete(drivers).where(eq(drivers.id, id)).returning();
      if (!deleted) return res.status(404).json({ error: 'Driver not found.' });
      if (deleted.userId) {
        await db.update(users).set({ isActive: false }).where(eq(users.id, deleted.userId));
      }
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Cannot delete driver with assigned trip history.' });
    }
  });

  // Trip Management
  app.get('/api/admin/trips', async (_req, res) => {
    try {
      const rows = await db.select().from(trips).orderBy(desc(trips.createdAt));
      res.json({ trips: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load trips.' });
    }
  });

  app.post('/api/admin/trips', async (req: AuthRequest, res) => {
    try {
      const bookingId = req.body.bookingId ? Number(req.body.bookingId) : null;
      const driverId = Number(req.body.driverId);
      const fleetId = req.body.fleetId ? Number(req.body.fleetId) : null;
      const customerName = cleanString(req.body.customerName, 120);
      const pickupLocation = cleanString(req.body.pickupLocation, 250);
      const deliveryLocation = cleanString(req.body.deliveryLocation, 250);
      const containerSize = cleanString(req.body.containerSize, 40);
      const containerNumber = cleanString(req.body.containerNumber, 60);
      const scheduledDate = cleanString(req.body.scheduledDate, 40);

      if (!driverId || !customerName || !pickupLocation || !deliveryLocation || !scheduledDate) {
        return res.status(400).json({ error: 'Driver, customer, locations, and date are required.' });
      }

      const driverRows = await db.select().from(drivers).where(eq(drivers.id, driverId)).limit(1);
      const driver = driverRows[0];
      if (!driver) return res.status(404).json({ error: 'Selected driver not found.' });

      const tripRef = `GMG-TRP-${crypto.randomInt(1000, 9999)}`;
      const [created] = await db
        .insert(trips)
        .values({
          tripRef,
          bookingId,
          driverId,
          fleetId,
          customerName,
          pickupLocation,
          pickupLat: req.body.pickupLat ? Number(req.body.pickupLat) : null,
          pickupLng: req.body.pickupLng ? Number(req.body.pickupLng) : null,
          deliveryLocation,
          deliveryLat: req.body.deliveryLat ? Number(req.body.deliveryLat) : null,
          deliveryLng: req.body.deliveryLng ? Number(req.body.deliveryLng) : null,
          containerSize: containerSize || '40ft',
          containerNumber: containerNumber || null,
          scheduledDate,
          status: 'Assigned',
        })
        .returning();

      await db.update(drivers).set({ status: 'On Trip' }).where(eq(drivers.id, driverId));
      if (fleetId) {
        await db.update(fleet).set({ status: 'On Trip' }).where(eq(fleet.id, fleetId));
      }
      if (bookingId) {
        await db
          .update(bookings)
          .set({ status: 'Dispatched', updatedAt: new Date() })
          .where(eq(bookings.id, bookingId));
      }

      await sendDriverAssignmentEmail({
        driverEmail: driver.email,
        driverName: driver.fullName,
        tripRef,
        pickupLocation,
        deliveryLocation,
        scheduledDate,
      });

      if (bookingId) {
        await notifyBookingSubscribers({
          bookingId,
          statusKey: 'trip:Assigned',
          statusTitle: 'Truck Dispatched & Trip Assigned',
          statusDetail: `A truck and driver have been assigned for scheduled loading on ${scheduledDate}.`,
          tripRef,
          containerNumber: containerNumber || null,
          req,
        });
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'ASSIGN_TRIP',
        entityType: 'trip',
        entityId: tripRef,
        details: `Driver: ${driver.fullName}`,
        ipAddress: req.ip,
      });

      res.status(201).json({ trip: created });
    } catch {
      res.status(500).json({ error: 'Failed to assign trip.' });
    }
  });

  app.patch('/api/admin/trips/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid trip ID.' });
      const allowedStatuses = ['Assigned', 'Reached Pickup', 'Loaded', 'In Transit', 'Delivered'];
      const status = cleanString(req.body.status, 40);
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid trip status.' });
      }
      const [updated] = await db
        .update(trips)
        .set({
          status,
          containerNumber: cleanString(req.body.containerNumber, 60) || null,
          updatedAt: new Date(),
          deliveredAt: status === 'Delivered' ? new Date() : undefined,
        })
        .where(eq(trips.id, id))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Trip not found.' });

      if (updated.bookingId) {
        if (status === 'Delivered') {
          await db
            .update(bookings)
            .set({ status: 'Completed', updatedAt: new Date() })
            .where(eq(bookings.id, updated.bookingId));
        }
        await notifyBookingSubscribers({
          bookingId: updated.bookingId,
          statusKey: `trip:${status}`,
          statusTitle: `Trip ${status}`,
          statusDetail:
            status === 'Delivered'
              ? `Your cargo has been delivered at ${updated.deliveryLocation}.`
              : `Your assigned shipment has reached milestone: ${status}.`,
          tripRef: updated.tripRef,
          containerNumber: updated.containerNumber,
          req,
        });
      }

      res.json({ trip: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update trip.' });
    }
  });

  // Quotations Management
  app.get('/api/admin/quotations', async (_req, res) => {
    try {
      const rows = await db.select().from(quotations).orderBy(desc(quotations.createdAt));
      res.json({ quotations: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load quotations.' });
    }
  });

  app.post('/api/admin/quotations', async (req: AuthRequest, res) => {
    try {
      const prefix = await getSettingValue('quote_prefix', 'GMG-QT');
      const vatEnabledDefault = (await getSettingValue('vat_enabled', 'true')) === 'true';
      const vatRateDefault = Number(await getSettingValue('vat_rate_percent', '5'));

      const customerName = cleanString(req.body.customerName, 120);
      const companyName = cleanString(req.body.companyName, 160);
      const customerEmail = cleanString(req.body.customerEmail, 160).toLowerCase();
      const pickupLocation = cleanString(req.body.pickupLocation, 250);
      const deliveryLocation = cleanString(req.body.deliveryLocation, 250);
      const serviceDescription = cleanString(req.body.serviceDescription, 600);
      const validUntil = cleanString(req.body.validUntil, 40);

      if (
        !customerName ||
        !companyName ||
        !isValidEmail(customerEmail) ||
        !pickupLocation ||
        !deliveryLocation ||
        !serviceDescription ||
        !validUntil
      ) {
        return res.status(400).json({ error: 'Please complete all required quotation fields.' });
      }

      const baseChargeAed = Number(req.body.baseChargeAed ?? 0);
      const additionalChargesAed = Number(req.body.additionalChargesAed ?? 0);
      const vatApplicable =
        typeof req.body.vatApplicable === 'boolean' ? req.body.vatApplicable : vatEnabledDefault;
      const vatRatePercent = vatApplicable
        ? Number(req.body.vatRatePercent ?? vatRateDefault)
        : 0;

      if (
        !Number.isFinite(baseChargeAed) ||
        baseChargeAed < 0 ||
        !Number.isFinite(additionalChargesAed) ||
        additionalChargesAed < 0 ||
        !Number.isFinite(vatRatePercent) ||
        vatRatePercent < 0 ||
        vatRatePercent > 100
      ) {
        return res.status(400).json({ error: 'Invalid monetary or VAT rate values.' });
      }

      const subtotal = baseChargeAed + additionalChargesAed;
      const vatAmountAed = Number(((subtotal * vatRatePercent) / 100).toFixed(2));
      const totalAmountAed = Number((subtotal + vatAmountAed).toFixed(2));

      const quoteNumber = `${prefix}-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;

      const [created] = await db
        .insert(quotations)
        .values({
          quoteNumber,
          bookingId: req.body.bookingId ? parsePositiveId(req.body.bookingId) : null,
          customerName,
          companyName,
          customerEmail,
          customerPhone: cleanString(req.body.customerPhone, 40) || null,
          pickupLocation,
          deliveryLocation,
          serviceDescription,
          baseChargeAed,
          additionalChargesAed,
          vatApplicable,
          vatRatePercent,
          vatAmountAed,
          totalAmountAed,
          validUntil,
          status: cleanString(req.body.status, 40) || 'Sent',
          notes: cleanString(req.body.notes, 1000) || null,
        })
        .returning();

      if (created.bookingId) {
        await db
          .update(bookings)
          .set({ status: 'Quoted', updatedAt: new Date() })
          .where(eq(bookings.id, created.bookingId));

        await notifyBookingSubscribers({
          bookingId: created.bookingId,
          statusKey: 'booking:Quoted',
          statusTitle: 'Quotation Issued',
          statusDetail: `Quotation ${quoteNumber} has been prepared for your transport request. Please sign in to the Customer Portal or contact dispatch to confirm.`,
          req,
        });
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'CREATE_QUOTATION',
        entityType: 'quotation',
        entityId: quoteNumber,
        details: `AED ${totalAmountAed}`,
        ipAddress: req.ip,
      });

      res.status(201).json({ quotation: created });
    } catch {
      res.status(500).json({ error: 'Failed to create quotation.' });
    }
  });

  app.post('/api/admin/quotations/:id/convert-invoice', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid quotation ID.' });
      const qRows = await db.select().from(quotations).where(eq(quotations.id, id)).limit(1);
      const q = qRows[0];
      if (!q) return res.status(404).json({ error: 'Quotation not found.' });

      const invPrefix = await getSettingValue('invoice_prefix', 'GMG-INV');
      const invoiceNumber = `${invPrefix}-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
      const dueDate =
        cleanString(req.body.dueDate, 40) ||
        new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

      const subtotalAed = Number((q.baseChargeAed + q.additionalChargesAed).toFixed(2));
      const [inv] = await db
        .insert(invoices)
        .values({
          invoiceNumber,
          quotationId: q.id,
          bookingId: q.bookingId,
          customerName: q.customerName,
          companyName: q.companyName,
          customerEmail: q.customerEmail,
          pickupLocation: q.pickupLocation,
          deliveryLocation: q.deliveryLocation,
          serviceDescription: q.serviceDescription,
          subtotalAed,
          vatAmountAed: q.vatAmountAed,
          totalAmountAed: q.totalAmountAed,
          paidAmountAed: 0,
          dueDate,
          status: 'Unpaid',
        })
        .returning();

      await db.update(quotations).set({ status: 'Invoiced' }).where(eq(quotations.id, q.id));

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'CONVERT_QUOTE_TO_INVOICE',
        entityType: 'invoice',
        entityId: invoiceNumber,
        ipAddress: req.ip,
      });

      res.status(201).json({ invoice: inv });
    } catch {
      res.status(500).json({ error: 'Failed to generate invoice from quotation.' });
    }
  });

  // Invoices & Payment Tracking
  app.get('/api/admin/invoices', async (_req, res) => {
    try {
      const [invRows, payRows] = await Promise.all([
        db.select().from(invoices).orderBy(desc(invoices.createdAt)),
        db.select().from(payments).orderBy(desc(payments.createdAt)),
      ]);
      res.json({ invoices: invRows, payments: payRows });
    } catch {
      res.status(500).json({ error: 'Failed to load invoices.' });
    }
  });

  app.post('/api/admin/invoices', async (req: AuthRequest, res) => {
    try {
      const invPrefix = await getSettingValue('invoice_prefix', 'GMG-INV');
      const vatEnabled = (await getSettingValue('vat_enabled', 'true')) === 'true';
      const vatRate = Number(await getSettingValue('vat_rate_percent', '5'));

      const customerName = cleanString(req.body.customerName, 120);
      const companyName = cleanString(req.body.companyName, 160);
      const customerEmail = cleanString(req.body.customerEmail, 160).toLowerCase();
      const pickupLocation = cleanString(req.body.pickupLocation, 250);
      const deliveryLocation = cleanString(req.body.deliveryLocation, 250);
      const serviceDescription = cleanString(req.body.serviceDescription, 600);
      const dueDate = cleanString(req.body.dueDate, 40);

      if (
        !customerName ||
        !companyName ||
        !isValidEmail(customerEmail) ||
        !pickupLocation ||
        !deliveryLocation ||
        !serviceDescription ||
        !dueDate
      ) {
        return res.status(400).json({ error: 'Please complete all required invoice fields.' });
      }

      const subtotalAed = Number(req.body.subtotalAed ?? 0);
      if (!Number.isFinite(subtotalAed) || subtotalAed < 0) {
        return res.status(400).json({ error: 'Invalid invoice subtotal amount.' });
      }
      const applyVat = typeof req.body.vatApplicable === 'boolean' ? req.body.vatApplicable : vatEnabled;
      const vatAmountAed = applyVat ? Number(((subtotalAed * vatRate) / 100).toFixed(2)) : 0;
      const totalAmountAed = Number((subtotalAed + vatAmountAed).toFixed(2));
      const invoiceNumber = `${invPrefix}-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;

      const [created] = await db
        .insert(invoices)
        .values({
          invoiceNumber,
          bookingId: req.body.bookingId ? parsePositiveId(req.body.bookingId) : null,
          customerName,
          companyName,
          customerEmail,
          pickupLocation,
          deliveryLocation,
          serviceDescription,
          subtotalAed,
          vatAmountAed,
          totalAmountAed,
          paidAmountAed: 0,
          dueDate,
          status: 'Unpaid',
        })
        .returning();

      res.status(201).json({ invoice: created });
    } catch {
      res.status(500).json({ error: 'Failed to create invoice.' });
    }
  });

  app.post('/api/admin/invoices/:id/payments', async (req: AuthRequest, res) => {
    try {
      const invoiceId = parsePositiveId(req.params.id);
      if (!invoiceId) return res.status(400).json({ error: 'Invalid invoice ID.' });
      const amountAed = Number(req.body.amountAed ?? 0);
      const paymentMethod = cleanString(req.body.paymentMethod, 60) || 'Bank Transfer';
      const referenceNo = cleanString(req.body.referenceNo, 120);
      const paymentDate =
        cleanString(req.body.paymentDate, 40) || new Date().toISOString().slice(0, 10);
      const notes = cleanString(req.body.notes, 400);

      if (!Number.isFinite(amountAed) || amountAed <= 0) {
        return res.status(400).json({ error: 'Payment amount must be greater than zero.' });
      }

      const invRows = await db.select().from(invoices).where(eq(invoices.id, invoiceId)).limit(1);
      const inv = invRows[0];
      if (!inv) return res.status(404).json({ error: 'Invoice not found.' });

      const [payment] = await db
        .insert(payments)
        .values({
          invoiceId,
          amountAed,
          paymentMethod,
          referenceNo: referenceNo || null,
          paymentDate,
          notes: notes || null,
        })
        .returning();

      const newPaid = Number((inv.paidAmountAed + amountAed).toFixed(2));
      const newStatus =
        newPaid >= inv.totalAmountAed ? 'Paid' : newPaid > 0 ? 'Partially Paid' : 'Unpaid';

      const [updatedInv] = await db
        .update(invoices)
        .set({ paidAmountAed: newPaid, status: newStatus })
        .where(eq(invoices.id, invoiceId))
        .returning();

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'RECORD_PAYMENT',
        entityType: 'invoice',
        entityId: inv.invoiceNumber,
        details: `AED ${amountAed} (${paymentMethod})`,
        ipAddress: req.ip,
      });

      res.status(201).json({ payment, invoice: updatedInv });
    } catch {
      res.status(500).json({ error: 'Failed to record payment.' });
    }
  });

  // Expenses
  app.get('/api/admin/expenses', async (_req, res) => {
    try {
      const rows = await db.select().from(expenses).orderBy(desc(expenses.createdAt));
      res.json({ expenses: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load expenses.' });
    }
  });

  app.post('/api/admin/expenses', async (req: AuthRequest, res) => {
    try {
      const category = cleanString(req.body.category, 80);
      const description = cleanString(req.body.description, 400);
      const amountAed = Number(req.body.amountAed ?? 0);
      const expenseDate =
        cleanString(req.body.expenseDate, 40) || new Date().toISOString().slice(0, 10);
      const fleetId = req.body.fleetId ? parsePositiveId(req.body.fleetId) : null;

      if (!category || !description || !Number.isFinite(amountAed) || amountAed <= 0) {
        return res.status(400).json({ error: 'Category, description, and positive amount required.' });
      }

      const [created] = await db
        .insert(expenses)
        .values({ category, description, amountAed, expenseDate, fleetId })
        .returning();
      res.status(201).json({ expense: created });
    } catch {
      res.status(500).json({ error: 'Failed to log expense.' });
    }
  });

  app.delete('/api/admin/expenses/:id', async (req, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid expense ID.' });
      await db.delete(expenses).where(eq(expenses.id, id));
      res.json({ success: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete expense.' });
    }
  });

  // Enquiries
  app.get('/api/admin/enquiries', async (_req, res) => {
    try {
      const rows = await db.select().from(enquiries).orderBy(desc(enquiries.createdAt));
      res.json({ enquiries: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load enquiries.' });
    }
  });

  app.patch('/api/admin/enquiries/:id', async (req, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid enquiry ID.' });
      const allowedEnquiryStatuses = ['New', 'In Progress', 'Quoted', 'Closed'];
      const status = cleanString(req.body.status, 40);
      if (!allowedEnquiryStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid enquiry status.' });
      }
      const [updated] = await db
        .update(enquiries)
        .set({ status })
        .where(eq(enquiries.id, id))
        .returning();
      res.json({ enquiry: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update enquiry.' });
    }
  });

  // Reports & Database Backup Export
  app.get('/api/admin/backup', async (req: AuthRequest, res) => {
    try {
      const [
        fleetRows,
        driverRows,
        bookingRows,
        tripRows,
        quoteRows,
        invoiceRows,
        paymentRows,
        expenseRows,
        enquiryRows,
        contentRows,
        settingRows,
      ] = await Promise.all([
        db.select().from(fleet),
        db.select().from(drivers),
        db.select().from(bookings),
        db.select().from(trips),
        db.select().from(quotations),
        db.select().from(invoices),
        db.select().from(payments),
        db.select().from(expenses),
        db.select().from(enquiries),
        db.select().from(siteContent),
        db.select().from(settings),
      ]);

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'EXPORT_DATABASE_BACKUP',
        entityType: 'system',
        ipAddress: req.ip,
      });

      res.setHeader('Content-Type', 'application/json');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="gmg-transport-backup-${new Date().toISOString().slice(0, 10)}.json"`
      );
      res.send(
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            company: 'GMG TRANSPORT LLC',
            tables: {
              fleet: fleetRows,
              drivers: driverRows,
              bookings: bookingRows,
              trips: tripRows,
              quotations: quoteRows,
              invoices: invoiceRows,
              payments: paymentRows,
              expenses: expenseRows,
              enquiries: enquiryRows,
              siteContent: contentRows,
              settings: settingRows,
            },
          },
          null,
          2
        )
      );
    } catch {
      res.status(500).json({ error: 'Failed to generate database backup.' });
    }
  });

  // Website Content Management
  app.get('/api/admin/content', async (_req, res) => {
    try {
      await ensureInitialSeed();
      const rows = await db.select().from(siteContent).orderBy(siteContent.id);
      res.json({ content: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load site content.' });
    }
  });

  app.put('/api/admin/content', async (req: AuthRequest, res) => {
    try {
      const items = Array.isArray(req.body.items) ? req.body.items : [];
      for (const item of items) {
        const key = cleanString(item.key, 80);
        const value = cleanString(item.value, 2000);
        if (key) {
          await db
            .update(siteContent)
            .set({ value, updatedAt: new Date() })
            .where(eq(siteContent.key, key));
        }
      }
      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'UPDATE_SITE_CONTENT',
        entityType: 'site_content',
        ipAddress: req.ip,
      });
      const rows = await db.select().from(siteContent).orderBy(siteContent.id);
      res.json({ content: rows });
    } catch {
      res.status(500).json({ error: 'Failed to update site content.' });
    }
  });

  // User Management
  app.get('/api/admin/users', async (_req, res) => {
    try {
      const rows = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          companyName: users.companyName,
          phone: users.phone,
          role: users.role,
          otpEnabled: users.otpEnabled,
          isActive: users.isActive,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt));
      res.json({ users: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load users.' });
    }
  });

  app.patch('/api/admin/users/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid user ID.' });
      const role = cleanString(req.body.role, 20);
      const isActive = Boolean(req.body.isActive);
      const otpEnabled = Boolean(req.body.otpEnabled);
      if (!['admin', 'driver', 'customer'].includes(role)) {
        return res.status(400).json({ error: 'Invalid role.' });
      }
      if (id === req.user!.id && (role !== 'admin' || !isActive)) {
        return res.status(400).json({ error: 'You cannot deactivate or demote your own admin account.' });
      }
      const [updated] = await db
        .update(users)
        .set({ role, isActive, otpEnabled })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          isActive: users.isActive,
          otpEnabled: users.otpEnabled,
        });
      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'UPDATE_USER_ACCESS',
        entityType: 'user',
        entityId: String(id),
        details: `role=${role}, active=${isActive}`,
        ipAddress: req.ip,
      });
      res.json({ user: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update user.' });
    }
  });

  // Settings
  app.get('/api/admin/settings', async (_req, res) => {
    try {
      await ensureInitialSeed();
      const rows = await db.select().from(settings).orderBy(settings.id);
      res.json({ settings: rows, smtpConfigured: isSmtpConfigured() });
    } catch {
      res.status(500).json({ error: 'Failed to load settings.' });
    }
  });

  app.put('/api/admin/settings', async (req: AuthRequest, res) => {
    try {
      const items = Array.isArray(req.body.items) ? req.body.items : [];
      for (const item of items) {
        const key = cleanString(item.key, 80);
        const value = cleanString(item.value, 500);
        if (key) {
          await db
            .insert(settings)
            .values({ key, value })
            .onConflictDoUpdate({
              target: settings.key,
              set: { value, updatedAt: new Date() },
            });
        }
      }
      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'UPDATE_SETTINGS',
        entityType: 'settings',
        ipAddress: req.ip,
      });
      const rows = await db.select().from(settings).orderBy(settings.id);
      res.json({ settings: rows });
    } catch {
      res.status(500).json({ error: 'Failed to update settings.' });
    }
  });

  // Audit Logs
  app.get('/api/admin/audit-logs', async (_req, res) => {
    try {
      const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
      res.json({ logs: rows });
    } catch {
      res.status(500).json({ error: 'Failed to load audit logs.' });
    }
  });

  // Vite middleware in dev or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GMG TRANSPORT LLC server running on port ${PORT}`);
  });
}

startServer();
