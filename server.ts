import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { and, desc, eq, ne, or } from 'drizzle-orm';

dotenv.config();

import {
  auditLogs,
  bookingAlerts,
  bookings,
  createAdminOtp,
  db,
  drivers,
  driversProfile,
  enquiries,
  ensureInitialSeed,
  expenses,
  fleet,
  getAdminOverviewStats,
  getLatestActiveOtp,
  getPublicSiteData,
  getSettingValue,
  getUserByEmail,
  getUserById,
  getUserByPhone,
  hasAnyClaimedAdmin,
  incrementOtpAttempt,
  invoices,
  logAudit,
  markOtpUsed,
  passwordResets,
  payments,
  quotations,
  settings,
  siteContent,
  trips,
  users,
} from './src/db/repository.ts';
import {
  apiRateLimiter,
  checkAccountLockout,
  checkResendCooldown,
  cleanString,
  clearSessionCookie,
  constantTimeEqualStrings,
  decryptBackupPayload,
  defaultTtlForRole,
  encryptBackupPayload,
  hashOtp,
  hashPassword,
  hashResetToken,
  inspectUploadedFileOnDisk,
  isSafeImageOrAssetUrl,
  isStrongPassword,
  isValidEmail,
  loginRateLimiter,
  markResendCooldown,
  passwordVersionTag,
  publicWriteRateLimiter,
  recordFailedLoginAttempt,
  resetLoginRateLimit,
  resolveSafeUploadPath,
  revokeSessionToken,
  setSessionCookie,
  sha256Hex,
  signActionChallengeToken,
  signSessionToken,
  trackRateLimiter,
  verifyActionChallengeToken,
  verifyPassword,
} from './src/lib/security.ts';
import {
  getSecurityMonitoringSnapshot,
  initFileIntegrityBaseline,
  recordSecurityEvent,
} from './src/lib/securityMonitor.ts';
import {
  getSmtpDetailedIssue,
  getSmtpDiagnosticSnapshot,
  getSmtpValidationIssue,
  isSmtpConfigured,
  logAuthSmtpPreflight,
  sendAdminOtpEmail,
  sendBookingAlertSubscribedEmail,
  sendBookingEmails,
  sendBookingStatusUpdateEmail,
  sendCustomerWelcomeEmail,
  sendDriverAssignmentEmail,
  sendDriverRegistrationPendingEmail,
  sendDriverStatusEmail,
  sendEnquiryNotification,
  sendPasswordResetEmail,
  sendTripCompletedEmail,
  setSmtpAuditLogger,
  verifySmtpConnection,
} from './src/lib/mailer.ts';
import {
  AuthRequest,
  extractToken,
  optionalAuth,
  requireAuth,
  requireRole,
} from './src/middleware/auth.ts';
import {
  DEFAULT_PUBLIC_ORIGIN,
  renderSeoMetaBlock,
  resolveSeoForPath,
} from './src/lib/seoMeta.ts';

const PORT = 3000;
const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');
const BOOKING_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'bookings');
const POD_UPLOAD_DIR = path.join(UPLOAD_ROOT, 'pod');

function parsePositiveId(val: unknown): number | null {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function getAppBaseUrl(req?: express.Request): string {
  if (req) {
    const rawForwardedHost = Array.isArray(req.headers['x-forwarded-host'])
      ? req.headers['x-forwarded-host'][0]
      : req.headers['x-forwarded-host'];
    const rawHost = (rawForwardedHost || req.get('host') || '').split(',')[0].trim();
    if (
      rawHost &&
      /^[a-z0-9.-]+(:\d+)?$/i.test(rawHost) &&
      !/^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(rawHost)
    ) {
      const rawProto = Array.isArray(req.headers['x-forwarded-proto'])
        ? req.headers['x-forwarded-proto'][0]
        : req.headers['x-forwarded-proto'];
      const proto =
        (rawProto || '').split(',')[0].trim().toLowerCase() === 'http'
          ? 'http'
          : (rawProto || '').split(',')[0].trim().toLowerCase() === 'https'
            ? 'https'
            : 'https';
      return `${proto}://${rawHost}`;
    }
  }
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  return DEFAULT_PUBLIC_ORIGIN;
}

function injectRouteSeoMeta(html: string, req: express.Request) {
  const seoMeta = resolveSeoForPath(req.path, getAppBaseUrl(req));
  const renderedBlock = `<!-- SEO_META_START -->\n    ${renderSeoMetaBlock(seoMeta)}\n    <!-- SEO_META_END -->`;
  const updatedHtml = /<!-- SEO_META_START -->[\s\S]*?<!-- SEO_META_END -->/.test(html)
    ? html.replace(/<!-- SEO_META_START -->[\s\S]*?<!-- SEO_META_END -->/, renderedBlock)
    : html.replace('</head>', `    ${renderedBlock}\n  </head>`);
  return { html: updatedHtml, seoMeta };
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
  initFileIntegrityBaseline();
  setSmtpAuditLogger(async (params) => {
    await logAudit(params);
  });

  // Security Headers (CSP, HSTS, MIME-sniffing, Permissions-Policy, Referrer-Policy)
  // Note: frame-ancestors allows AI Studio preview parent frames while blocking arbitrary third-party clickjacking.
  app.use((req, res, next) => {
    const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
    if (isHttps) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://maps.googleapis.com https://apis.google.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https://maps.gstatic.com https://maps.googleapis.com https://lh3.googleusercontent.com",
        "connect-src 'self' ws: wss: https://maps.googleapis.com https://routes.googleapis.com https://places.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.googleapis.com https://*.firebaseio.com",
        "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com",
      ].join('; ')
    );
    next();
  });

  // Strict CORS origin validation (reject untrusted cross-origin API requests)
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const hostHeader = ((req.headers['x-forwarded-host'] || req.headers.host || '') as string)
        .split(',')[0]
        .trim()
        .toLowerCase();
      let allowed = false;
      try {
        const parsedOrigin = new URL(origin);
        const appUrl = (process.env.APP_URL || '').trim();
        const appHost = appUrl && /^https?:\/\//i.test(appUrl) ? new URL(appUrl).host.toLowerCase() : '';
        const originHost = parsedOrigin.host.toLowerCase();
        if (originHost === hostHeader || (appHost && originHost === appHost)) {
          allowed = true;
        }
      } catch {
        allowed = false;
      }

      if (!allowed) {
        void recordSecurityEvent({
          severity: 'medium',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'CORS_ORIGIN_BLOCKED',
          entityType: 'http',
          entityId: req.originalUrl,
          details: `Untrusted Origin rejected`,
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Forbidden: Cross-origin request denied.' });
      }

      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });

  // Suspicious path-traversal / null-byte probe blocker + global API flood rate limiter
  app.use('/api', (req, res, next) => {
    const rawUrl = req.originalUrl || '';
    let decodedPath = '';
    try {
      decodedPath = decodeURIComponent(rawUrl.split('?')[0] || '');
    } catch {
      return res.status(400).json({ error: 'Invalid request path.' });
    }
    if (
      rawUrl.includes('\0') ||
      /%00/i.test(rawUrl) ||
      /(^|[\\/])\.\.([\\/]|$)/.test(decodedPath)
    ) {
      void recordSecurityEvent({
        severity: 'high',
        category: 'SUSPICIOUS_REQUEST',
        action: 'PATH_PROBE_BLOCKED',
        entityType: 'http',
        entityId: rawUrl.slice(0, 120),
        details: 'Blocked directory traversal or null-byte probe',
        ipAddress: req.ip,
      });
      return res.status(400).json({ error: 'Invalid request path.' });
    }
    next();
  }, apiRateLimiter);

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
    publicWriteRateLimiter,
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
      const cleanupUploadedFile = () => {
        if (req.file?.path && fs.existsSync(req.file.path)) {
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            // Ignore cleanup failure
          }
        }
      };

      try {
        await ensureInitialSeed();
        if (req.file) {
          const inspection = inspectUploadedFileOnDisk(req.file.path, req.file.originalname, true);
          if (!inspection.safe) {
            cleanupUploadedFile();
            await recordSecurityEvent({
              severity: 'high',
              category: 'MALICIOUS_UPLOAD',
              action: 'BOOKING_UPLOAD_BLOCKED',
              actorEmail: req.user?.email || cleanString(req.body?.email, 160) || 'guest',
              actorRole: req.user?.role || 'guest',
              entityType: 'upload',
              entityId: req.file.originalname.slice(0, 80),
              details: inspection.reason || 'File failed security inspection',
              ipAddress: req.ip,
            });
            return res.status(400).json({ error: inspection.reason || 'Uploaded file failed security verification.' });
          }
        }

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
          cleanupUploadedFile();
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
  app.post('/api/bookings/track/alerts', trackRateLimiter, publicWriteRateLimiter, async (req, res) => {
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
  app.post('/api/enquiries', publicWriteRateLimiter, async (req, res) => {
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
      const envPasscodeConfigured = Boolean(
        process.env.ADMIN_PASSCODE || process.env.ADMIN_PASSWORD
      );
      const claimed = await hasAnyClaimedAdmin();
      const smtpIssueDetail = getSmtpDetailedIssue();
      res.json({
        needsAdminClaim: !envPasscodeConfigured && !claimed,
        smtpConfigured: isSmtpConfigured(),
        smtpIssue: getSmtpValidationIssue(),
        smtpCategory: smtpIssueDetail?.category ?? 'none',
      });
    } catch (error) {
      console.error('Setup status check failed:', error);
      res.status(500).json({ error: 'Unable to verify setup state.' });
    }
  });

  // First-run atomic owner/admin claim (locked once claimed or if ADMIN_PASSCODE/ADMIN_PASSWORD is set)
  app.post('/api/auth/admin/claim', loginRateLimiter, async (req, res) => {
    try {
      await ensureInitialSeed();
      if (process.env.ADMIN_PASSCODE || process.env.ADMIN_PASSWORD) {
        return res.status(409).json({
          error: 'Administrator credentials are managed via server environment configuration.',
        });
      }
      const alreadyClaimed = await hasAnyClaimedAdmin();
      if (alreadyClaimed) {
        return res.status(409).json({
          error: 'Administrator account has already been claimed. Please sign in.',
        });
      }

      const email = cleanString(req.body.email, 160).toLowerCase();
      const name = cleanString(req.body.name, 120) || 'Operations Owner';
      const password = typeof req.body.password === 'string' ? req.body.password : '';

      if (!isValidEmail(email) || !isStrongPassword(password)) {
        return res.status(400).json({
          error:
            'Provide a valid owner email and a strong password (min 8 chars with uppercase, lowercase, and a number).',
        });
      }

      const passwordHash = await hashPassword(password);
      const existing = await getUserByEmail(email);

      let adminUser;
      if (existing) {
        const [updated] = await db
          .update(users)
          .set({ role: 'admin', status: 'active', passwordHash, name, isActive: true })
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
            status: 'active',
            isActive: true,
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
        pv: passwordVersionTag(adminUser.passwordHash),
      });
      setSessionCookie(res, token, defaultTtlForRole('admin'));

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
          status: adminUser.status,
        },
      });
    } catch (error) {
      console.error('Admin claim failed:', error);
      res.status(500).json({ error: 'Unable to complete administrator setup.' });
    }
  });

  // Admin Login (Strict Admin role check + Password/Passcode + Email OTP when SMTP is configured)
  app.post('/api/auth/admin/login', loginRateLimiter, async (req, res) => {
    try {
      await ensureInitialSeed();
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';

      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const lockState = checkAccountLockout(email);
      if (lockState.locked) {
        res.setHeader('Retry-After', String(lockState.retryAfterSec));
        return res.status(423).json({
          error: `Administrator account temporarily locked due to repeated failed attempts. Try again in ${Math.ceil(
            lockState.retryAfterSec / 60
          )} minute(s).`,
        });
      }

      const existingUser = await getUserByEmail(email);
      if (existingUser && existingUser.role !== 'admin') {
        await recordSecurityEvent({
          severity: 'medium',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'CROSS_PORTAL_ADMIN_LOGIN_BLOCKED',
          actorEmail: email,
          actorRole: existingUser.role,
          ipAddress: req.ip,
        });
        return res.status(401).json({
          error: 'Access denied: Only administrator accounts can sign in through the Admin Portal.',
        });
      }

      const envPasscode = process.env.ADMIN_PASSCODE || process.env.ADMIN_PASSWORD;
      let authenticated = false;
      let adminUser = existingUser;

      if (existingUser && existingUser.role === 'admin' && existingUser.passwordHash) {
        authenticated = await verifyPassword(password, existingUser.passwordHash);
      }

      if (!authenticated && envPasscode) {
        const expectedOwner = (
          process.env.ADMIN_EMAIL ||
          process.env.OWNER_EMAIL ||
          'karansinghgmtpt@gmail.com'
        ).toLowerCase();
        const isAllowedAdmin =
          email === expectedOwner || (existingUser && existingUser.role === 'admin');
        if (isAllowedAdmin && constantTimeEqualStrings(password, envPasscode)) {
          authenticated = true;
        }
        if (authenticated && !adminUser) {
          const passwordHash = await hashPassword(envPasscode);
          const [created] = await db
            .insert(users)
            .values({
              uid: `adm-${crypto.randomUUID()}`,
              email,
              name: process.env.ADMIN_NAME || 'GMG Operations Admin',
              role: 'admin',
              status: 'active',
              isActive: true,
              otpEnabled: false,
              passwordHash,
            })
            .returning();
          adminUser = created;
        }
      }

      if (!authenticated || !adminUser) {
        const lockInfo = recordFailedLoginAttempt(email);
        await recordSecurityEvent({
          severity: lockInfo.justLocked ? 'high' : 'medium',
          category: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'FAILED_LOGIN',
          action: lockInfo.justLocked ? 'ADMIN_ACCOUNT_LOCKED' : 'ADMIN_LOGIN_FAILED',
          actorEmail: email,
          actorRole: 'admin',
          details: `Failed attempts: ${lockInfo.failures}`,
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Invalid administrator credentials.' });
      }

      if (adminUser.status === 'blocked' || !adminUser.isActive) {
        return res.status(401).json({
          error: 'This administrator account has been disabled or blocked.',
        });
      }

      let authSmtpDiagnostic = null;
      if (adminUser.otpEnabled) {
        if (isSmtpConfigured()) {
          const otpCode = String(crypto.randomInt(100000, 999999));
          const otpHash = hashOtp(otpCode, adminUser.email);
          const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
          const otpRecord = await createAdminOtp(adminUser.email, otpHash, expiresAt);
          const mailResult = await sendAdminOtpEmail({
            email: adminUser.email,
            otp: otpCode,
            flow: 'ADMIN_OTP',
          });

          if (!mailResult.sent) {
            if (otpRecord?.id) {
              await markOtpUsed(otpRecord.id);
            }
            await recordSecurityEvent({
              severity: 'high',
              category: 'ADMIN_GOVERNANCE',
              action: 'ADMIN_OTP_DELIVERY_FAILED',
              actorEmail: adminUser.email,
              actorRole: 'admin',
              details: `[${mailResult.category || 'unknown'}] ${mailResult.reason || 'SMTP delivery failed'}`,
              ipAddress: req.ip,
            });
            return res.status(500).json({
              error: `${mailResult.reason || 'Unable to send OTP email.'} Update SMTP_PASS in Secrets or sign in with Owner Google Sign-In.`,
              emailDeliveryFailed: true,
              smtpDiagnostic: mailResult.diagnostic || null,
            });
          }

          markResendCooldown(`admin-otp:${adminUser.email}`, 60);
          const otpChallengeToken = signActionChallengeToken(
            { email: adminUser.email, role: 'admin', purpose: 'admin-otp-resend' },
            600
          );

          return res.json({
            requiresOtp: true,
            email: adminUser.email,
            otpChallengeToken,
            cooldownSeconds: 60,
            smtpDiagnostic: mailResult.diagnostic || null,
            message: 'A 6-digit verification code has been sent to your administrator email.',
          });
        }

        // Log preflight diagnostic when OTP is enabled on account but SMTP transport is invalid/unconfigured
        authSmtpDiagnostic = logAuthSmtpPreflight('ADMIN_OTP_PREFLIGHT', adminUser.email);
      }

      resetLoginRateLimit(req);
      const token = signSessionToken({
        userId: adminUser.id,
        uid: adminUser.uid,
        email: adminUser.email,
        name: adminUser.name,
        role: 'admin',
        otpVerified: true,
        pv: passwordVersionTag(adminUser.passwordHash),
      });
      setSessionCookie(res, token, defaultTtlForRole('admin'));

      await logAudit({
        actorEmail: adminUser.email,
        actorRole: 'admin',
        action: 'ADMIN_LOGIN',
        entityType: 'session',
        ipAddress: req.ip,
      });

      res.json({
        token,
        smtpDiagnostic: authSmtpDiagnostic,
        user: {
          id: adminUser.id,
          email: adminUser.email,
          name: adminUser.name,
          phone: adminUser.phone,
          role: adminUser.role,
          status: adminUser.status,
        },
      });
    } catch (error) {
      console.error('Admin login error:', error);
      res.status(500).json({ error: 'Authentication service error.' });
    }
  });

  // Resend Admin Login Email OTP (Challenge-token authenticated + 60s server cooldown + SMTP diagnostics)
  app.post('/api/auth/admin/resend-otp', loginRateLimiter, async (req, res) => {
    try {
      const otpChallengeToken = cleanString(req.body.otpChallengeToken, 800);
      const challenge = verifyActionChallengeToken(otpChallengeToken, 'admin-otp-resend');
      if (!challenge) {
        return res.status(401).json({
          error: 'OTP challenge expired. Please go back and sign in again to request a new code.',
        });
      }

      const cooldown = checkResendCooldown(`admin-otp:${challenge.email}`, 60);
      if (!cooldown.allowed) {
        res.setHeader('Retry-After', String(cooldown.retryAfterSec));
        return res.status(429).json({
          error: `Please wait ${cooldown.retryAfterSec}s before requesting another verification code.`,
          retryAfterSec: cooldown.retryAfterSec,
        });
      }

      const adminUser = await getUserByEmail(challenge.email);
      if (!adminUser || adminUser.role !== 'admin' || !adminUser.isActive || adminUser.status !== 'active') {
        return res.status(401).json({ error: 'Administrator account unavailable.' });
      }

      const otpCode = String(crypto.randomInt(100000, 999999));
      const otpHash = hashOtp(otpCode, adminUser.email);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      const otpRecord = await createAdminOtp(adminUser.email, otpHash, expiresAt);
      const mailResult = await sendAdminOtpEmail({
        email: adminUser.email,
        otp: otpCode,
        flow: 'ADMIN_OTP_RESEND',
      });

      if (!mailResult.sent) {
        if (otpRecord?.id) await markOtpUsed(otpRecord.id);
        return res.status(500).json({
          error: mailResult.reason || 'Unable to resend OTP email.',
          smtpDiagnostic: mailResult.diagnostic || null,
        });
      }

      markResendCooldown(`admin-otp:${adminUser.email}`, 60);
      res.json({
        sent: true,
        cooldownSeconds: 60,
        smtpDiagnostic: mailResult.diagnostic || null,
        message: 'A new 6-digit verification code has been sent to your email.',
      });
    } catch (error) {
      console.error('Admin OTP resend error:', error);
      res.status(500).json({ error: 'Unable to resend verification code.' });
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

      const lockState = checkAccountLockout(email);
      if (lockState.locked) {
        res.setHeader('Retry-After', String(lockState.retryAfterSec));
        return res.status(423).json({
          error: `Account temporarily locked. Try again in ${Math.ceil(lockState.retryAfterSec / 60)} minute(s).`,
        });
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
        recordFailedLoginAttempt(email);
        await recordSecurityEvent({
          severity: 'medium',
          category: 'FAILED_LOGIN',
          action: 'ADMIN_OTP_FAILED',
          actorEmail: email,
          actorRole: 'admin',
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Incorrect verification code.' });
      }

      await markOtpUsed(record.id);
      const adminUser = await getUserByEmail(email);
      if (
        !adminUser ||
        adminUser.role !== 'admin' ||
        !adminUser.isActive ||
        adminUser.status !== 'active'
      ) {
        return res.status(401).json({ error: 'Administrator account unavailable.' });
      }

      resetLoginRateLimit(req);
      const token = signSessionToken({
        userId: adminUser.id,
        uid: adminUser.uid,
        email: adminUser.email,
        name: adminUser.name,
        role: 'admin',
        otpVerified: true,
        pv: passwordVersionTag(adminUser.passwordHash),
      });
      setSessionCookie(res, token, defaultTtlForRole('admin'));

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
          phone: adminUser.phone,
          role: adminUser.role,
          status: adminUser.status,
        },
      });
    } catch (error) {
      console.error('OTP verification failed:', error);
      res.status(500).json({ error: 'Failed to verify OTP code.' });
    }
  });

  // Driver Public Sign Up (starts as 'pending', requires Admin approval before login)
  app.post('/api/auth/driver/signup', loginRateLimiter, async (req, res) => {
    try {
      const fullName = cleanString(req.body.fullName || req.body.name, 120);
      const email = cleanString(req.body.email, 160).toLowerCase();
      const phone = cleanString(req.body.phone, 40);
      const licenseNumber = cleanString(req.body.licenseNumber, 80).toUpperCase();
      const vehicleType = cleanString(req.body.vehicleType, 80);
      const vehicleNumber = cleanString(req.body.vehicleNumber, 60).toUpperCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const confirmPassword =
        typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (
        !fullName ||
        !isValidEmail(email) ||
        !phone ||
        !licenseNumber ||
        !vehicleType ||
        !vehicleNumber
      ) {
        return res.status(400).json({
          error:
            'Full name, valid email, phone number, driving license number, vehicle type, and vehicle number are all required.',
        });
      }

      if (!isStrongPassword(password)) {
        return res.status(400).json({
          error:
            'Password must be at least 8 characters and include uppercase, lowercase, and a number.',
        });
      }

      if (password !== confirmPassword) {
        return res.status(400).json({ error: 'Password and confirm password do not match.' });
      }

      const [existingEmail, existingPhone, existingLicense] = await Promise.all([
        getUserByEmail(email),
        getUserByPhone(phone),
        db
          .select({ id: driversProfile.id })
          .from(driversProfile)
          .where(eq(driversProfile.licenseNumber, licenseNumber))
          .limit(1),
      ]);

      if (existingEmail) {
        return res.status(409).json({ error: 'An account with this email address already exists.' });
      }
      if (existingPhone) {
        return res.status(409).json({ error: 'An account with this phone number already exists.' });
      }
      if (existingLicense[0]) {
        return res.status(409).json({ error: 'This driving license number is already registered.' });
      }

      const passwordHash = await hashPassword(password);
      const [createdUser] = await db
        .insert(users)
        .values({
          uid: `drv-${crypto.randomUUID()}`,
          email,
          name: fullName,
          phone,
          role: 'driver',
          status: 'pending',
          isActive: false,
          otpEnabled: false,
          passwordHash,
        })
        .returning();

      await db.insert(driversProfile).values({
        userId: createdUser.id,
        licenseNumber,
        vehicleType,
        vehicleNumber,
      });

      await db.insert(drivers).values({
        userId: createdUser.id,
        fullName,
        phone,
        email,
        status: 'Pending Approval',
        notes: `${vehicleType} · Plate ${vehicleNumber} · License ${licenseNumber}`,
      });

      await logAudit({
        actorEmail: email,
        actorRole: 'driver',
        action: 'DRIVER_SIGNUP_PENDING',
        entityType: 'user',
        entityId: String(createdUser.id),
        details: `License ${licenseNumber} (${vehicleType})`,
        ipAddress: req.ip,
      });

      const mailResult = await sendDriverRegistrationPendingEmail({
        email,
        fullName,
        flow: 'DRIVER_SIGNUP_CONFIRMATION',
      });
      markResendCooldown(`confirm:${email}`, 60);
      const confirmationToken = signActionChallengeToken(
        { email, name: fullName, role: 'driver', purpose: 'resend-confirmation' },
        900
      );

      res.status(201).json({
        pendingApproval: true,
        confirmationToken,
        cooldownSeconds: 60,
        smtpDiagnostic: mailResult.diagnostic || null,
        message:
          'Driver registration received. Your account status is Pending Approval and will unlock as soon as an administrator approves it.',
      });
    } catch (error) {
      console.error('Driver signup error:', error);
      res.status(500).json({ error: 'Unable to submit driver registration.' });
    }
  });

  // Driver Login (strict Driver role check + pending/blocked enforcement)
  app.post('/api/auth/driver/login', loginRateLimiter, async (req, res) => {
    try {
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Driver email and password are required.' });
      }

      const lockState = checkAccountLockout(email);
      if (lockState.locked) {
        res.setHeader('Retry-After', String(lockState.retryAfterSec));
        return res.status(423).json({
          error: `Account temporarily locked due to failed login attempts. Try again in ${Math.ceil(
            lockState.retryAfterSec / 60
          )} minute(s).`,
        });
      }

      const user = await getUserByEmail(email);
      if (!user || !user.passwordHash) {
        const lockInfo = recordFailedLoginAttempt(email);
        await recordSecurityEvent({
          severity: lockInfo.justLocked ? 'high' : 'low',
          category: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'FAILED_LOGIN',
          action: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'DRIVER_LOGIN_FAILED',
          actorEmail: email,
          actorRole: 'driver',
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Invalid driver credentials.' });
      }

      if (user.role !== 'driver') {
        await recordSecurityEvent({
          severity: 'low',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'CROSS_PORTAL_DRIVER_LOGIN_BLOCKED',
          actorEmail: email,
          actorRole: user.role,
          ipAddress: req.ip,
        });
        return res.status(401).json({
          error: 'Access denied: Please sign in through the Customer or Admin portal for this account.',
        });
      }

      const ok = await verifyPassword(password, user.passwordHash);
      if (!ok) {
        const lockInfo = recordFailedLoginAttempt(email);
        await recordSecurityEvent({
          severity: lockInfo.justLocked ? 'high' : 'low',
          category: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'FAILED_LOGIN',
          action: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'DRIVER_LOGIN_FAILED',
          actorEmail: email,
          actorRole: 'driver',
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Invalid driver credentials.' });
      }

      if (user.status === 'pending') {
        return res.status(422).json({
          error:
            'Your driver account is still pending administrator approval. Please check back once approved.',
        });
      }

      if (user.status === 'blocked' || !user.isActive) {
        return res.status(401).json({
          error: 'Your driver account has been blocked or deactivated. Please contact administration.',
        });
      }

      resetLoginRateLimit(req);
      const token = signSessionToken({
        userId: user.id,
        uid: user.uid,
        email: user.email,
        name: user.name,
        role: 'driver',
        pv: passwordVersionTag(user.passwordHash),
      });
      setSessionCookie(res, token, defaultTtlForRole('driver'));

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
          phone: user.phone,
          role: user.role,
          status: user.status,
        },
      });
    } catch (error) {
      console.error('Driver login error:', error);
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  // Customer Sign Up (/signup and legacy /register alias)
  const handleCustomerSignup = async (req: express.Request, res: express.Response) => {
    try {
      const name = cleanString(req.body.fullName || req.body.name, 120);
      const companyName = cleanString(req.body.companyName, 160);
      const phone = cleanString(req.body.phone, 40);
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const confirmPassword =
        typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (!name || !isValidEmail(email) || !phone) {
        return res.status(400).json({
          error: 'Full name, valid email address, and phone number are required.',
        });
      }

      if (!isStrongPassword(password)) {
        return res.status(400).json({
          error:
            'Password must be at least 8 characters and include uppercase, lowercase, and a number.',
        });
      }

      if (password !== confirmPassword) {
        return res.status(400).json({ error: 'Password and confirm password do not match.' });
      }

      const [existingEmail, existingPhone] = await Promise.all([
        getUserByEmail(email),
        getUserByPhone(phone),
      ]);
      if (existingEmail) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      if (existingPhone) {
        return res.status(409).json({ error: 'An account with this phone number already exists.' });
      }

      const passwordHash = await hashPassword(password);
      const [created] = await db
        .insert(users)
        .values({
          uid: `cust-${crypto.randomUUID()}`,
          email,
          name,
          companyName: companyName || null,
          phone,
          role: 'customer',
          status: 'active',
          isActive: true,
          otpEnabled: false,
          passwordHash,
        })
        .returning();

      const token = signSessionToken({
        userId: created.id,
        uid: created.uid,
        email: created.email,
        name: created.name,
        role: 'customer',
        pv: passwordVersionTag(created.passwordHash),
      });
      setSessionCookie(res, token, defaultTtlForRole('customer'));

      await logAudit({
        actorEmail: created.email,
        actorRole: 'customer',
        action: 'CUSTOMER_SIGNUP',
        entityType: 'user',
        entityId: String(created.id),
        ipAddress: req.ip,
      });

      const mailResult = await sendCustomerWelcomeEmail({
        email: created.email,
        fullName: created.name,
        flow: 'CUSTOMER_SIGNUP_WELCOME',
      });
      markResendCooldown(`confirm:${created.email}`, 60);
      const confirmationToken = signActionChallengeToken(
        { email: created.email, name: created.name, role: 'customer', purpose: 'resend-confirmation' },
        900
      );

      res.status(201).json({
        token,
        confirmationToken,
        cooldownSeconds: 60,
        smtpDiagnostic: mailResult.diagnostic || null,
        user: {
          id: created.id,
          email: created.email,
          name: created.name,
          companyName: created.companyName,
          phone: created.phone,
          role: created.role,
          status: created.status,
        },
      });
    } catch (error) {
      console.error('Customer registration failed:', error);
      res.status(500).json({ error: 'Unable to create customer account.' });
    }
  };

  app.post('/api/auth/customer/signup', loginRateLimiter, handleCustomerSignup);
  app.post('/api/auth/customer/register', loginRateLimiter, handleCustomerSignup);

  // Resend Signup Confirmation / Welcome Email (Challenge-token or authenticated + 60s server cooldown)
  app.post('/api/auth/resend-confirmation', loginRateLimiter, optionalAuth, async (req: AuthRequest, res) => {
    try {
      const confirmationToken = cleanString(req.body.confirmationToken, 800);
      const challenge = confirmationToken
        ? verifyActionChallengeToken(confirmationToken, 'resend-confirmation')
        : null;

      const targetEmail = challenge?.email || req.user?.email;
      const targetName = challenge?.name || req.user?.name || 'Customer';
      const targetRole = challenge?.role || req.user?.role;

      if (!targetEmail || !targetRole) {
        return res.status(401).json({
          error: 'Confirmation session expired. Please sign in or re-submit your registration.',
        });
      }

      const cooldown = checkResendCooldown(`confirm:${targetEmail}`, 60);
      if (!cooldown.allowed) {
        res.setHeader('Retry-After', String(cooldown.retryAfterSec));
        return res.status(429).json({
          error: `Please wait ${cooldown.retryAfterSec}s before resending the confirmation email.`,
          retryAfterSec: cooldown.retryAfterSec,
        });
      }

      const mailResult =
        targetRole === 'driver'
          ? await sendDriverRegistrationPendingEmail({
              email: targetEmail,
              fullName: targetName,
              flow: 'RESEND_DRIVER_CONFIRMATION',
            })
          : await sendCustomerWelcomeEmail({
              email: targetEmail,
              fullName: targetName,
              flow: 'RESEND_CUSTOMER_WELCOME',
            });

      markResendCooldown(`confirm:${targetEmail}`, 60);
      res.status(mailResult.sent ? 200 : 502).json({
        sent: mailResult.sent,
        cooldownSeconds: 60,
        smtpDiagnostic: mailResult.diagnostic || null,
        message: mailResult.sent
          ? `Confirmation email re-sent to ${targetEmail}.`
          : mailResult.reason || 'Unable to deliver confirmation email.',
        error: mailResult.sent ? undefined : mailResult.reason || 'Unable to deliver confirmation email.',
      });
    } catch (error) {
      console.error('Resend confirmation error:', error);
      res.status(500).json({ error: 'Unable to resend confirmation email.' });
    }
  });

  // Customer Login (strict Customer role check)
  app.post('/api/auth/customer/login', loginRateLimiter, async (req, res) => {
    try {
      const email = cleanString(req.body.email, 160).toLowerCase();
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      if (!isValidEmail(email) || !password) {
        return res.status(400).json({ error: 'Email and password are required.' });
      }

      const lockState = checkAccountLockout(email);
      if (lockState.locked) {
        res.setHeader('Retry-After', String(lockState.retryAfterSec));
        return res.status(423).json({
          error: `Account temporarily locked due to repeated failed attempts. Try again in ${Math.ceil(
            lockState.retryAfterSec / 60
          )} minute(s).`,
        });
      }

      const user = await getUserByEmail(email);
      if (!user || !user.passwordHash) {
        const lockInfo = recordFailedLoginAttempt(email);
        await recordSecurityEvent({
          severity: lockInfo.justLocked ? 'high' : 'low',
          category: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'FAILED_LOGIN',
          action: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'CUSTOMER_LOGIN_FAILED',
          actorEmail: email,
          actorRole: 'customer',
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      if (user.role !== 'customer') {
        await recordSecurityEvent({
          severity: 'low',
          category: 'UNAUTHORIZED_ACCESS',
          action: 'CROSS_PORTAL_CUSTOMER_LOGIN_BLOCKED',
          actorEmail: email,
          actorRole: user.role,
          ipAddress: req.ip,
        });
        return res.status(401).json({
          error: 'Access denied: Please use the Driver or Admin portal to sign in with this account.',
        });
      }

      const ok = await verifyPassword(password, user.passwordHash);
      if (!ok) {
        const lockInfo = recordFailedLoginAttempt(email);
        await recordSecurityEvent({
          severity: lockInfo.justLocked ? 'high' : 'low',
          category: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'FAILED_LOGIN',
          action: lockInfo.justLocked ? 'ACCOUNT_LOCKED' : 'CUSTOMER_LOGIN_FAILED',
          actorEmail: email,
          actorRole: 'customer',
          ipAddress: req.ip,
        });
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      if (user.status === 'blocked' || !user.isActive) {
        return res.status(401).json({
          error: 'Your customer account has been blocked or deactivated. Please contact support.',
        });
      }

      resetLoginRateLimit(req);
      const token = signSessionToken({
        userId: user.id,
        uid: user.uid,
        email: user.email,
        name: user.name,
        role: 'customer',
        pv: passwordVersionTag(user.passwordHash),
      });
      setSessionCookie(res, token, defaultTtlForRole('customer'));

      res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          companyName: user.companyName,
          phone: user.phone,
          role: user.role,
          status: user.status,
        },
      });
    } catch (error) {
      console.error('Customer login error:', error);
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  // Logout (revokes session token & clears HttpOnly session cookie)
  app.post('/api/auth/logout', (req, res) => {
    const { token } = extractToken(req);
    revokeSessionToken(token);
    clearSessionCookie(res);
    res.json({ success: true });
  });

  // Forgot Password (issues reset link via SMTP with 60s resend cooldown; never leaks account existence)
  app.post('/api/auth/forgot-password', loginRateLimiter, async (req, res) => {
    try {
      const email = cleanString(req.body.email, 160).toLowerCase();
      const portalRole = cleanString(req.body.portalRole, 20);
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }

      const cooldownKey = `forgot:${req.ip || 'unknown'}:${email}`;
      const cooldown = checkResendCooldown(cooldownKey, 60);
      if (!cooldown.allowed) {
        res.setHeader('Retry-After', String(cooldown.retryAfterSec));
        return res.status(429).json({
          error: `Please wait ${cooldown.retryAfterSec}s before requesting another password reset email.`,
          retryAfterSec: cooldown.retryAfterSec,
        });
      }

      const genericMsg =
        'If an active account matches that email address, a password reset link has been sent.';
      const user = await getUserByEmail(email);

      let mailResult: Awaited<ReturnType<typeof sendPasswordResetEmail>> | null = null;
      if (
        user &&
        user.isActive &&
        user.status === 'active' &&
        (!portalRole || user.role === portalRole)
      ) {
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashResetToken(rawToken);
        const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

        await db.insert(passwordResets).values({
          userId: user.id,
          email: user.email,
          role: user.role,
          tokenHash,
          expiresAt,
          used: false,
        });

        const resetUrl = `${getAppBaseUrl(req)}/reset-password?token=${encodeURIComponent(
          rawToken
        )}&portal=${encodeURIComponent(user.role)}`;

        mailResult = await sendPasswordResetEmail({
          email: user.email,
          name: user.name,
          role: user.role,
          resetUrl,
          flow: `FORGOT_PASSWORD_${user.role.toUpperCase()}`,
        });

        await logAudit({
          actorEmail: user.email,
          actorRole: user.role,
          action: 'FORGOT_PASSWORD_REQUEST',
          entityType: 'user',
          entityId: String(user.id),
          ipAddress: req.ip,
        });
      }

      markResendCooldown(cooldownKey, 60);

      // Build non-enumerating transport diagnostic (never reveals whether email exists in users table)
      const transportIssue = getSmtpDetailedIssue();
      const nonEnumeratingDiagnostic = transportIssue
        ? {
            sent: false,
            category: transportIssue.category,
            smtpCode: transportIssue.smtpCode,
            responseCode: transportIssue.responseCode,
            summary: transportIssue.reason,
          }
        : mailResult && !mailResult.sent
        ? {
            sent: false,
            category: mailResult.category || 'unknown',
            smtpCode: mailResult.diagnostic?.smtpCode,
            responseCode: mailResult.diagnostic?.responseCode,
            summary: mailResult.reason || 'Mail delivery failed.',
          }
        : {
            sent: true,
            category: 'none' as const,
            summary: 'SMTP transport ready and reset request processed.',
          };

      res.json({
        success: true,
        smtpConfigured: isSmtpConfigured(),
        cooldownSeconds: 60,
        smtpDiagnostic: nonEnumeratingDiagnostic,
        message: genericMsg,
      });
    } catch (error) {
      console.error('Forgot password error:', error);
      res.status(500).json({ error: 'Unable to process password reset request.' });
    }
  });

  // Complete Password Reset
  app.post('/api/auth/reset-password', loginRateLimiter, async (req, res) => {
    try {
      const token = cleanString(req.body.token, 200);
      const password = typeof req.body.password === 'string' ? req.body.password : '';
      const confirmPassword =
        typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (!/^[a-f0-9]{64}$/i.test(token)) {
        return res.status(400).json({ error: 'Invalid or malformed password reset token.' });
      }
      if (!isStrongPassword(password)) {
        return res.status(400).json({
          error:
            'New password must be at least 8 characters and include uppercase, lowercase, and a number.',
        });
      }
      if (password !== confirmPassword) {
        return res.status(400).json({ error: 'Password and confirm password do not match.' });
      }

      const tokenHash = hashResetToken(token);
      const rows = await db
        .select()
        .from(passwordResets)
        .where(eq(passwordResets.tokenHash, tokenHash))
        .limit(1);
      const record = rows[0];

      if (!record || record.used || record.expiresAt < new Date()) {
        return res.status(400).json({ error: 'This password reset link has expired or was already used.' });
      }

      const passwordHash = await hashPassword(password);
      await db
        .update(users)
        .set({ passwordHash })
        .where(eq(users.id, record.userId));

      await db
        .update(passwordResets)
        .set({ used: true })
        .where(eq(passwordResets.userId, record.userId));

      await logAudit({
        actorEmail: record.email,
        actorRole: record.role,
        action: 'RESET_PASSWORD_COMPLETED',
        entityType: 'user',
        entityId: String(record.userId),
        ipAddress: req.ip,
      });

      res.json({
        success: true,
        portal: record.role,
        message: 'Your password has been updated. You can now sign in with your new password.',
      });
    } catch (error) {
      console.error('Reset password error:', error);
      res.status(500).json({ error: 'Unable to reset password.' });
    }
  });

  // Change Password (Self-Service for logged-in Customer, Driver, or Admin)
  app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
    try {
      const currentPassword =
        typeof req.body.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body.newPassword === 'string' ? req.body.newPassword : '';
      const confirmPassword =
        typeof req.body.confirmPassword === 'string' ? req.body.confirmPassword : '';

      if (!isStrongPassword(newPassword)) {
        return res.status(400).json({
          error:
            'New password must be at least 8 characters and include uppercase, lowercase, and a number.',
        });
      }
      if (newPassword !== confirmPassword) {
        return res.status(400).json({ error: 'New password and confirmation do not match.' });
      }

      const dbUser = await getUserById(req.user!.id);
      if (!dbUser) {
        return res.status(404).json({ error: 'User account not found.' });
      }

      if (dbUser.passwordHash) {
        if (!currentPassword) {
          return res.status(400).json({ error: 'Current password is required.' });
        }
        const ok = await verifyPassword(currentPassword, dbUser.passwordHash);
        if (!ok) {
          return res.status(401).json({ error: 'Current password is incorrect.' });
        }
      }

      const passwordHash = await hashPassword(newPassword);
      await db.update(users).set({ passwordHash }).where(eq(users.id, req.user!.id));

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'CHANGE_PASSWORD',
        entityType: 'user',
        entityId: String(req.user!.id),
        ipAddress: req.ip,
      });

      res.json({ success: true, message: 'Password updated successfully.' });
    } catch (error) {
      console.error('Change password error:', error);
      res.status(500).json({ error: 'Unable to change password.' });
    }
  });

  // Current Authenticated Profile (works for HttpOnly Cookie, Bearer Token, & Firebase Google Sign-In)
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
          status: users.status,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, req.user!.id))
        .limit(1);
      res.json({ user: fullUser[0] || req.user });
    } catch (error) {
      res.status(500).json({ error: 'Unable to load account profile.' });
    }
  });

  // Customer Self-Service Profile (Strictly scoped to req.user.id)
  app.get(
    '/api/customer/profile',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        const rows = await db
          .select({
            id: users.id,
            email: users.email,
            name: users.name,
            companyName: users.companyName,
            phone: users.phone,
            role: users.role,
            status: users.status,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(eq(users.id, req.user!.id))
          .limit(1);
        if (!rows[0]) return res.status(404).json({ error: 'Profile not found.' });
        res.json({ profile: rows[0] });
      } catch {
        res.status(500).json({ error: 'Unable to load customer profile.' });
      }
    }
  );

  app.patch(
    '/api/customer/profile',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
      try {
        const name = cleanString(req.body.name || req.body.fullName, 120);
        const phone = cleanString(req.body.phone, 40);
        const companyName = cleanString(req.body.companyName, 160);

        if (!name || !phone) {
          return res.status(400).json({ error: 'Full name and phone number are required.' });
        }

        const phoneConflict = await getUserByPhone(phone, req.user!.id);
        if (phoneConflict) {
          return res.status(409).json({ error: 'This phone number is already used by another account.' });
        }

        const [updated] = await db
          .update(users)
          .set({ name, phone, companyName: companyName || null })
          .where(eq(users.id, req.user!.id))
          .returning({
            id: users.id,
            email: users.email,
            name: users.name,
            companyName: users.companyName,
            phone: users.phone,
            role: users.role,
            status: users.status,
          });

        res.json({ profile: updated, user: updated, message: 'Profile updated successfully.' });
      } catch {
        res.status(500).json({ error: 'Unable to update customer profile.' });
      }
    }
  );

  // Customer Dashboard Data (Strictly Customer Role & Own Data)
  app.get(
    '/api/customer/dashboard',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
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
    }
  );

  // Customer respond to quotation (Accept / Reject)
  app.post(
    '/api/customer/quotations/:id/respond',
    requireAuth,
    requireRole('customer'),
    async (req: AuthRequest, res) => {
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
    }
  );

  // Driver Self-Service Profile (Strictly scoped to req.user.id)
  app.get(
    '/api/driver/profile',
    requireAuth,
    requireRole('driver'),
    async (req: AuthRequest, res) => {
      try {
        const [userRows, profileRows, driverRows] = await Promise.all([
          db
            .select({
              id: users.id,
              email: users.email,
              name: users.name,
              phone: users.phone,
              role: users.role,
              status: users.status,
              createdAt: users.createdAt,
            })
            .from(users)
            .where(eq(users.id, req.user!.id))
            .limit(1),
          db
            .select()
            .from(driversProfile)
            .where(eq(driversProfile.userId, req.user!.id))
            .limit(1),
          db.select().from(drivers).where(eq(drivers.userId, req.user!.id)).limit(1),
        ]);
        if (!userRows[0]) return res.status(404).json({ error: 'Driver profile not found.' });
        res.json({
          user: userRows[0],
          driverProfile: profileRows[0] || null,
          driver: driverRows[0] || null,
        });
      } catch {
        res.status(500).json({ error: 'Unable to load driver profile.' });
      }
    }
  );

  app.patch(
    '/api/driver/profile',
    requireAuth,
    requireRole('driver'),
    async (req: AuthRequest, res) => {
      try {
        const name = cleanString(req.body.name || req.body.fullName, 120);
        const phone = cleanString(req.body.phone, 40);
        const licenseNumber = cleanString(req.body.licenseNumber, 80).toUpperCase();
        const vehicleType = cleanString(req.body.vehicleType, 80);
        const vehicleNumber = cleanString(req.body.vehicleNumber, 60).toUpperCase();

        if (!name || !phone || !licenseNumber || !vehicleType || !vehicleNumber) {
          return res.status(400).json({
            error:
              'Full name, phone number, driving license number, vehicle type, and vehicle number are required.',
          });
        }

        const [phoneConflict, licenseConflict] = await Promise.all([
          getUserByPhone(phone, req.user!.id),
          db
            .select({ id: driversProfile.id })
            .from(driversProfile)
            .where(
              and(
                eq(driversProfile.licenseNumber, licenseNumber),
                ne(driversProfile.userId, req.user!.id)
              )
            )
            .limit(1),
        ]);

        if (phoneConflict) {
          return res.status(409).json({ error: 'This phone number is already used by another account.' });
        }
        if (licenseConflict[0]) {
          return res.status(409).json({ error: 'This driving license number is already registered.' });
        }

        const [updatedUser] = await db
          .update(users)
          .set({ name, phone })
          .where(eq(users.id, req.user!.id))
          .returning({
            id: users.id,
            email: users.email,
            name: users.name,
            phone: users.phone,
            role: users.role,
            status: users.status,
          });

        await db
          .insert(driversProfile)
          .values({
            userId: req.user!.id,
            licenseNumber,
            vehicleType,
            vehicleNumber,
          })
          .onConflictDoUpdate({
            target: driversProfile.userId,
            set: {
              licenseNumber,
              vehicleType,
              vehicleNumber,
              updatedAt: new Date(),
            },
          });

        await db
          .update(drivers)
          .set({ fullName: name, phone })
          .where(eq(drivers.userId, req.user!.id));

        const profileRows = await db
          .select()
          .from(driversProfile)
          .where(eq(driversProfile.userId, req.user!.id))
          .limit(1);

        res.json({
          user: updatedUser,
          driverProfile: profileRows[0] || null,
          message: 'Driver profile and vehicle details updated.',
        });
      } catch (error) {
        console.error('Driver profile update error:', error);
        res.status(500).json({ error: 'Unable to update driver profile.' });
      }
    }
  );

  // Driver Dashboard: Only assigned trips, zero financial or other drivers' records
  app.get('/api/driver/trips', requireAuth, requireRole('driver'), async (req: AuthRequest, res) => {
    try {
      const [driverRows, profileRows] = await Promise.all([
        db.select().from(drivers).where(eq(drivers.userId, req.user!.id)).limit(1),
        db.select().from(driversProfile).where(eq(driversProfile.userId, req.user!.id)).limit(1),
      ]);
      const driver = driverRows[0];
      if (!driver) {
        return res.json({ driver: null, driverProfile: profileRows[0] || null, trips: [] });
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
        driverProfile: profileRows[0] || null,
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
      const cleanupPodFile = () => {
        if (req.file?.path && fs.existsSync(req.file.path)) {
          try {
            fs.unlinkSync(req.file.path);
          } catch {
            // Ignore cleanup failure
          }
        }
      };

      try {
        if (req.file) {
          const inspection = inspectUploadedFileOnDisk(req.file.path, req.file.originalname, false);
          if (!inspection.safe) {
            cleanupPodFile();
            await recordSecurityEvent({
              severity: 'high',
              category: 'MALICIOUS_UPLOAD',
              action: 'POD_UPLOAD_BLOCKED',
              actorEmail: req.user!.email,
              actorRole: 'driver',
              entityType: 'upload',
              entityId: req.file.originalname.slice(0, 80),
              details: inspection.reason || 'POD upload rejected by scanner',
              ipAddress: req.ip,
            });
            return res.status(400).json({ error: inspection.reason || 'POD image failed security verification.' });
          }
        }

        const tripId = parsePositiveId(req.params.id);
        if (!tripId) {
          cleanupPodFile();
          return res.status(400).json({ error: 'Invalid trip ID.' });
        }
        const allowedStatuses = ['Assigned', 'Reached Pickup', 'Loaded', 'In Transit', 'Delivered'];
        const nextStatus = cleanString(req.body.status, 40);
        if (!allowedStatuses.includes(nextStatus)) {
          cleanupPodFile();
          return res.status(400).json({ error: 'Invalid trip milestone status.' });
        }

        const driverRows = await db
          .select()
          .from(drivers)
          .where(eq(drivers.userId, req.user!.id))
          .limit(1);
        const driver = driverRows[0];
        if (!driver) {
          cleanupPodFile();
          return res.status(404).json({ error: 'Driver profile not found.' });
        }

        const tripRows = await db.select().from(trips).where(eq(trips.id, tripId)).limit(1);
        const trip = tripRows[0];
        if (!trip || trip.driverId !== driver.id) {
          cleanupPodFile();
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

      const sendHardenedFile = () => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${path.basename(filename).replace(/[^a-zA-Z0-9._-]/g, '_')}"`
        );
        return res.sendFile(safePath);
      };

      if (req.user!.role === 'admin') {
        return sendHardenedFile();
      }

      if (folder === 'bookings') {
        const rows = await db
          .select()
          .from(bookings)
          .where(eq(bookings.documentPath, filename))
          .limit(1);
        const b = rows[0];
        if (!b || b.email.toLowerCase() !== req.user!.email.toLowerCase()) {
          return res.status(401).json({ error: 'Forbidden' });
        }
        return sendHardenedFile();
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
        if (dRows[0]?.id !== t.driverId) return res.status(401).json({ error: 'Forbidden' });
        return sendHardenedFile();
      }

      if (t.bookingId) {
        const bRows = await db.select().from(bookings).where(eq(bookings.id, t.bookingId)).limit(1);
        if (bRows[0]?.email.toLowerCase() === req.user!.email.toLowerCase()) {
          return sendHardenedFile();
        }
      }
      return res.status(401).json({ error: 'Forbidden' });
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
        role: u.role,
        status: u.status,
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
      const rawImageUrl = cleanString(req.body.imageUrl, 300);
      const imageUrl =
        rawImageUrl && isSafeImageOrAssetUrl(rawImageUrl)
          ? rawImageUrl
          : '/src/assets/images/fleet_container_chassis_1795545268962.jpg';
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
      const licenseNumber = cleanString(req.body.licenseNumber, 80).toUpperCase();
      const vehicleType = cleanString(req.body.vehicleType, 80);
      const vehicleNumber = cleanString(req.body.vehicleNumber, 60).toUpperCase();
      const assignedTruckId = req.body.assignedTruckId ? Number(req.body.assignedTruckId) : null;
      const notes = cleanString(req.body.notes, 500);

      if (!fullName || !phone || !isValidEmail(email) || !isStrongPassword(password)) {
        return res.status(400).json({
          error:
            'Driver name, phone, valid email, and strong password (min 8 chars, upper, lower, digit) are required.',
        });
      }

      const [existingUser, existingPhone] = await Promise.all([
        getUserByEmail(email),
        getUserByPhone(phone),
      ]);
      if (existingUser) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }
      if (existingPhone) {
        return res.status(409).json({ error: 'An account with this phone number already exists.' });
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
          status: 'active',
          isActive: true,
          otpEnabled: false,
          passwordHash,
        })
        .returning();

      if (licenseNumber && vehicleType && vehicleNumber) {
        await db.insert(driversProfile).values({
          userId: newUser.id,
          licenseNumber,
          vehicleType,
          vehicleNumber,
        });
      }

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

  // Reports & Database Backup Export (supports JSON with SHA-256 checksum & AES-256-GCM encrypted export)
  app.get('/api/admin/backup', async (req: AuthRequest, res) => {
    try {
      const format = cleanString(req.query.format, 20).toLowerCase();
      const [
        userRows,
        driverProfileRows,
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
        db
          .select({
            id: users.id,
            uid: users.uid,
            email: users.email,
            name: users.name,
            companyName: users.companyName,
            phone: users.phone,
            role: users.role,
            status: users.status,
            isActive: users.isActive,
            createdAt: users.createdAt,
          })
          .from(users),
        db.select().from(driversProfile),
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

      const tablesPayload = {
        users: userRows,
        driversProfile: driverProfileRows,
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
      };

      const exportedAt = new Date().toISOString();
      const integritySha256 = sha256Hex(JSON.stringify(tablesPayload));
      const fullPayload = JSON.stringify(
        {
          exportedAt,
          company: 'GMG TRANSPORT LLC',
          integritySha256,
          tables: tablesPayload,
        },
        null,
        2
      );

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: format === 'encrypted' ? 'EXPORT_ENCRYPTED_BACKUP' : 'EXPORT_DATABASE_BACKUP',
        entityType: 'system',
        details: `sha256=${integritySha256.slice(0, 16)}`,
        ipAddress: req.ip,
      });

      const dateSlug = exportedAt.slice(0, 10);
      res.setHeader('Content-Type', 'application/json');
      if (format === 'encrypted') {
        const envelope = encryptBackupPayload(fullPayload);
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="gmg-transport-backup-${dateSlug}.enc.json"`
        );
        return res.send(JSON.stringify(envelope, null, 2));
      }

      res.setHeader(
        'Content-Disposition',
        `attachment; filename="gmg-transport-backup-${dateSlug}.json"`
      );
      res.send(fullPayload);
    } catch {
      res.status(500).json({ error: 'Failed to generate database backup.' });
    }
  });

  // Non-destructive Backup Integrity & Decryption Verification
  app.post('/api/admin/backup/verify', async (req: AuthRequest, res) => {
    try {
      const payload = req.body;
      if (!payload || typeof payload !== 'object') {
        return res.status(400).json({ error: 'Provide a valid backup JSON payload.' });
      }

      let decoded: any = payload;
      let encrypted = false;
      if (payload.format === 'gmg-encrypted-backup-v1') {
        encrypted = true;
        const result = decryptBackupPayload(payload);
        if (!result.valid || !result.plaintext) {
          return res.status(400).json({ valid: false, error: result.error });
        }
        decoded = JSON.parse(result.plaintext);
      }

      if (!decoded?.tables || typeof decoded.tables !== 'object') {
        return res.status(400).json({ valid: false, error: 'Missing backup tables structure.' });
      }

      if (decoded.integritySha256) {
        const computed = sha256Hex(JSON.stringify(decoded.tables));
        if (computed !== decoded.integritySha256) {
          return res.status(400).json({
            valid: false,
            error: 'Backup table checksum mismatch; data may be corrupted or tampered with.',
          });
        }
      }

      const tableCounts = Object.fromEntries(
        Object.entries(decoded.tables).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0])
      );

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'VERIFY_BACKUP_INTEGRITY',
        entityType: 'system',
        details: `encrypted=${encrypted}`,
        ipAddress: req.ip,
      });

      res.json({
        valid: true,
        encrypted,
        exportedAt: decoded.exportedAt || null,
        integritySha256: decoded.integritySha256 || null,
        tableCounts,
      });
    } catch {
      res.status(400).json({ valid: false, error: 'Unable to parse or verify backup payload.' });
    }
  });

  // Security Monitoring & File Integrity Status
  app.get('/api/admin/security-status', async (_req, res) => {
    try {
      const snapshot = getSecurityMonitoringSnapshot();
      res.json(snapshot);
    } catch {
      res.status(500).json({ error: 'Unable to compute security monitoring status.' });
    }
  });

  // SMTP Authentication Diagnostic Logs & Live Connection Probe
  app.get('/api/admin/smtp-diagnostics', async (_req, res) => {
    try {
      res.json(getSmtpDiagnosticSnapshot());
    } catch {
      res.status(500).json({ error: 'Unable to load SMTP diagnostic logs.' });
    }
  });

  app.post('/api/admin/smtp-diagnostic', async (_req, res) => {
    try {
      const probe = await verifySmtpConnection('ADMIN_LIVE_SMTP_PROBE');
      const snapshot = getSmtpDiagnosticSnapshot();
      res.json({ probe, ...snapshot });
    } catch {
      res.status(500).json({ error: 'Unable to execute SMTP diagnostic probe.' });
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

  // Admin Directory: Unified Customers & Drivers with license/vehicle details, search, status filter, counts
  app.get('/api/admin/directory', async (req, res) => {
    try {
      const roleFilter = cleanString(req.query.role, 20);
      const statusFilter = cleanString(req.query.status, 20);
      const q = cleanString(req.query.q, 120).toLowerCase();

      const [allUsers, allProfiles, allDrivers, allBookings, allInvoices] = await Promise.all([
        db
          .select({
            id: users.id,
            email: users.email,
            name: users.name,
            companyName: users.companyName,
            phone: users.phone,
            role: users.role,
            status: users.status,
            otpEnabled: users.otpEnabled,
            isActive: users.isActive,
            createdAt: users.createdAt,
          })
          .from(users)
          .orderBy(desc(users.createdAt)),
        db.select().from(driversProfile),
        db.select().from(drivers),
        db.select().from(bookings),
        db.select().from(invoices),
      ]);

      const profileByUserId = new Map(allProfiles.map((p) => [p.userId, p]));
      const driverByUserId = new Map(allDrivers.map((d) => [d.userId, d]));

      const allCustomers = allUsers.filter((u) => u.role === 'customer');
      const allDriverUsers = allUsers.filter((u) => u.role === 'driver');

      const counts = {
        totalCustomers: allCustomers.length,
        totalDrivers: allDriverUsers.length,
        pendingDrivers: allDriverUsers.filter((u) => u.status === 'pending').length,
        blockedUsers: allUsers.filter((u) => u.status === 'blocked' || !u.isActive).length,
      };

      const enrichUser = (u: (typeof allUsers)[number]) => {
        const dp = profileByUserId.get(u.id);
        const drv = driverByUserId.get(u.id);
        return {
          ...u,
          licenseNumber: dp?.licenseNumber || null,
          vehicleType: dp?.vehicleType || null,
          vehicleNumber: dp?.vehicleNumber || null,
          fleetStatus: drv?.status || null,
          bookingCount:
            u.role === 'customer'
              ? allBookings.filter((b) => b.email.toLowerCase() === u.email.toLowerCase()).length
              : 0,
          totalBilledAed:
            u.role === 'customer'
              ? allInvoices
                  .filter((i) => i.customerEmail.toLowerCase() === u.email.toLowerCase())
                  .reduce((s, i) => s + i.totalAmountAed, 0)
              : 0,
        };
      };

      const matchesFilter = (item: ReturnType<typeof enrichUser>) => {
        if (roleFilter && item.role !== roleFilter) return false;
        if (statusFilter && statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (q) {
          const hay = [
            item.name,
            item.email,
            item.phone || '',
            item.companyName || '',
            item.licenseNumber || '',
            item.vehicleNumber || '',
            item.vehicleType || '',
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      };

      res.json({
        counts,
        customers: allCustomers.map(enrichUser).filter(matchesFilter),
        drivers: allDriverUsers.map(enrichUser).filter(matchesFilter),
      });
    } catch (err) {
      console.error('Directory fetch failed:', err);
      res.status(500).json({ error: 'Failed to load user directory.' });
    }
  });

  // Admin Single User Detail
  app.get('/api/admin/users/:id', async (req, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid user ID.' });

      const userRows = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          companyName: users.companyName,
          phone: users.phone,
          role: users.role,
          status: users.status,
          otpEnabled: users.otpEnabled,
          isActive: users.isActive,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.id, id))
        .limit(1);

      const u = userRows[0];
      if (!u) return res.status(404).json({ error: 'User not found.' });

      const [profileRows, driverRows, bookingRows] = await Promise.all([
        db.select().from(driversProfile).where(eq(driversProfile.userId, id)).limit(1),
        db.select().from(drivers).where(eq(drivers.userId, id)).limit(1),
        db
          .select({ id: bookings.id })
          .from(bookings)
          .where(or(eq(bookings.customerUserId, id), eq(bookings.email, u.email))),
      ]);

      res.json({
        user: {
          ...u,
          driverProfile: profileRows[0] || null,
          driver: driverRows[0] || null,
          bookingCount: bookingRows.length,
        },
      });
    } catch {
      res.status(500).json({ error: 'Failed to load user details.' });
    }
  });

  // Admin User Status Action: Approve / Reject / Block / Unblock
  app.patch('/api/admin/users/:id/status', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid user ID.' });

      const action = cleanString(req.body.action, 20).toLowerCase();
      if (!['approve', 'reject', 'block', 'unblock'].includes(action)) {
        return res.status(400).json({ error: 'Action must be approve, reject, block, or unblock.' });
      }

      if (id === req.user!.id && (action === 'reject' || action === 'block')) {
        return res.status(400).json({ error: 'You cannot block your own administrator account.' });
      }

      const target = await getUserById(id);
      if (!target) return res.status(404).json({ error: 'User not found.' });

      const nextStatus: 'active' | 'blocked' =
        action === 'approve' || action === 'unblock' ? 'active' : 'blocked';
      const nextActive = nextStatus === 'active';

      const [updated] = await db
        .update(users)
        .set({ status: nextStatus, isActive: nextActive })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          email: users.email,
          name: users.name,
          phone: users.phone,
          role: users.role,
          status: users.status,
          isActive: users.isActive,
        });

      if (target.role === 'driver') {
        const existingDriver = await db
          .select()
          .from(drivers)
          .where(eq(drivers.userId, id))
          .limit(1);
        if (existingDriver[0]) {
          await db
            .update(drivers)
            .set({ status: nextActive ? 'Available' : 'Blocked' })
            .where(eq(drivers.id, existingDriver[0].id));
        } else if (nextActive) {
          await db.insert(drivers).values({
            userId: id,
            fullName: target.name,
            phone: target.phone || 'N/A',
            email: target.email,
            status: 'Available',
          });
        }

        await sendDriverStatusEmail({
          email: target.email,
          fullName: target.name,
          status: nextStatus,
        });
      }

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: `USER_${action.toUpperCase()}`,
        entityType: 'user',
        entityId: String(id),
        details: `${target.email} -> status=${nextStatus}`,
        ipAddress: req.ip,
      });

      res.json({ user: updated });
    } catch (error) {
      console.error('Update user status error:', error);
      res.status(500).json({ error: 'Failed to update user status.' });
    }
  });

  // Admin Delete User
  app.delete('/api/admin/users/:id', async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveId(req.params.id);
      if (!id) return res.status(400).json({ error: 'Invalid user ID.' });
      if (id === req.user!.id) {
        return res.status(400).json({ error: 'You cannot delete your own administrator account.' });
      }

      const target = await getUserById(id);
      if (!target) return res.status(404).json({ error: 'User not found.' });

      await db.update(bookings).set({ customerUserId: null }).where(eq(bookings.customerUserId, id));

      const linkedDrivers = await db.select().from(drivers).where(eq(drivers.userId, id));
      for (const drv of linkedDrivers) {
        const drvTrips = await db
          .select({ id: trips.id })
          .from(trips)
          .where(eq(trips.driverId, drv.id))
          .limit(1);
        if (drvTrips.length > 0) {
          await db
            .update(drivers)
            .set({ userId: null, status: 'Deleted User' })
            .where(eq(drivers.id, drv.id));
        } else {
          await db.delete(drivers).where(eq(drivers.id, drv.id));
        }
      }

      await db.delete(driversProfile).where(eq(driversProfile.userId, id));
      await db.delete(passwordResets).where(eq(passwordResets.userId, id));
      await db.delete(users).where(eq(users.id, id));

      await logAudit({
        actorEmail: req.user!.email,
        actorRole: 'admin',
        action: 'DELETE_USER',
        entityType: 'user',
        entityId: String(id),
        details: `${target.email} (${target.role})`,
        ipAddress: req.ip,
      });

      res.json({ success: true });
    } catch (error) {
      console.error('Delete user error:', error);
      res.status(500).json({ error: 'Failed to delete user.' });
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
          status: users.status,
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
      const status = isActive ? 'active' : 'blocked';
      if (!['admin', 'driver', 'customer'].includes(role)) {
        return res.status(400).json({ error: 'Invalid role.' });
      }
      if (id === req.user!.id && (role !== 'admin' || !isActive)) {
        return res.status(400).json({ error: 'You cannot deactivate or demote your own admin account.' });
      }
      const [updated] = await db
        .update(users)
        .set({ role, isActive, status, otpEnabled })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          status: users.status,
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
      res.json({
        settings: rows,
        smtpConfigured: isSmtpConfigured(),
        smtpIssue: getSmtpValidationIssue(),
      });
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

  // Never allow unmatched /api/* routes or middleware errors to fall through to Vite/HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(
    '/api',
    (
      err: any,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (res.headersSent) return;
      if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
        return res.status(400).json({ error: 'Invalid JSON request body.' });
      }
      if (err instanceof multer.MulterError) {
        return res.status(400).json({ error: err.message || 'File upload failed.' });
      }
      const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 500;
      res.status(status).json({ error: err?.message || 'Internal server error.' });
    }
  );

  // Public Open Graph preview images (accessible without login, cross-origin safe for social scrapers)
  const ogImagesDir = path.resolve(process.cwd(), 'public/assets/og');
  app.use(
    '/assets/og',
    (_req, res, next) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=3600');
      next();
    },
    express.static(ogImagesDir, {
      fallthrough: true,
      maxAge: '1d',
      etag: true,
      lastModified: true,
    })
  );

  // Vite middleware in dev or static dist in production
  const shouldServeRouteHtml = (reqPath: string): boolean => {
    if (
      reqPath.startsWith('/api') ||
      reqPath.startsWith('/assets/') ||
      reqPath.startsWith('/uploads/') ||
      reqPath.startsWith('/@') ||
      reqPath.startsWith('/src/') ||
      reqPath.startsWith('/node_modules/')
    ) {
      return false;
    }
    const lastSegment = reqPath.split('/').pop() || '';
    return !/\.[a-z0-9]{1,8}$/i.test(lastSegment);
  };

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.get('*', async (req, res, next) => {
      if (!shouldServeRouteHtml(req.path)) {
        return next();
      }
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        const rawTemplate = fs.readFileSync(indexPath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const { html, seoMeta } = injectRouteSeoMeta(transformed, req);
        res.status(200);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader(
          'Cache-Control',
          seoMeta.isPublicPage
            ? 'public, max-age=300, must-revalidate'
            : 'no-store, max-age=0'
        );
        res.end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    const distIndexPath = path.join(distPath, 'index.html');
    const cachedDistTemplate = fs.existsSync(distIndexPath)
      ? fs.readFileSync(distIndexPath, 'utf-8')
      : '';

    app.use(express.static(distPath, { index: false }));
    app.get('*', (req, res) => {
      const template = cachedDistTemplate || fs.readFileSync(distIndexPath, 'utf-8');
      const { html, seoMeta } = injectRouteSeoMeta(template, req);
      res.status(200);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader(
        'Cache-Control',
        seoMeta.isPublicPage
          ? 'public, max-age=300, must-revalidate'
          : 'no-store, max-age=0'
      );
      res.end(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GMG TRANSPORT LLC server running on port ${PORT}`);
  });
}

startServer();
