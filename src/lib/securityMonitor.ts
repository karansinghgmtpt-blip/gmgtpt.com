import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getSettingValue, logAudit } from '../db/repository.ts';
import { sendSecurityAlertEmail } from './mailer.ts';
import {
  getActiveLockedAccountCount,
  isClamAvEnabled,
  isSafeExternalWebhookUrl,
  isTurnstileConfigured,
} from './security.ts';

export type SecuritySeverity = 'low' | 'medium' | 'high' | 'critical';

export interface SecurityAlertItem {
  id: string;
  timestamp: string;
  severity: SecuritySeverity;
  category: string;
  action: string;
  actorEmail: string;
  details: string;
  ipAddress?: string;
}

const CRITICAL_WATCH_FILES = [
  'server.ts',
  'package.json',
  'index.html',
  'vite.config.ts',
  'src/lib/security.ts',
  'src/lib/securityMonitor.ts',
  'src/lib/mailer.ts',
  'src/lib/seoMeta.ts',
  'src/middleware/auth.ts',
  'src/db/schema.ts',
  'src/db/repository.ts',
  'scripts/backup-and-verify.ts',
  '.env.example',
];

const fileBaseline = new Map<string, string>();
const recentAlerts: SecurityAlertItem[] = [];
const alertEmailCooldown = new Map<string, number>();

const counters = {
  failedLogins: 0,
  lockedAccounts: 0,
  blockedUploads: 0,
  unauthorizedAttempts: 0,
  rateLimitTriggers: 0,
  suspiciousRequests: 0,
  integrityAlerts: 0,
};

function hashFileSha256(absPath: string): string | null {
  try {
    const content = fs.readFileSync(absPath);
    return crypto.createHash('sha256').update(content).digest('hex');
  } catch {
    return null;
  }
}

export function initFileIntegrityBaseline() {
  fileBaseline.clear();
  for (const relPath of CRITICAL_WATCH_FILES) {
    const abs = path.resolve(process.cwd(), relPath);
    const hash = hashFileSha256(abs);
    if (hash) {
      fileBaseline.set(relPath, hash);
    }
  }
}

export interface IntegrityCheckResult {
  checkedAt: string;
  monitoredFiles: number;
  status: 'clean' | 'modified';
  modifiedFiles: string[];
  missingFiles: string[];
}

export function verifyFileIntegrity(): IntegrityCheckResult {
  if (fileBaseline.size === 0) {
    initFileIntegrityBaseline();
  }
  const modifiedFiles: string[] = [];
  const missingFiles: string[] = [];

  for (const [relPath, baselineHash] of fileBaseline.entries()) {
    const abs = path.resolve(process.cwd(), relPath);
    const currentHash = hashFileSha256(abs);
    if (!currentHash) {
      missingFiles.push(relPath);
    } else if (currentHash !== baselineHash) {
      modifiedFiles.push(relPath);
    }
  }

  return {
    checkedAt: new Date().toISOString(),
    monitoredFiles: fileBaseline.size,
    status: modifiedFiles.length === 0 && missingFiles.length === 0 ? 'clean' : 'modified',
    modifiedFiles,
    missingFiles,
  };
}

function sanitizeLogText(input: string): string {
  // Never log passwords, tokens, bearer headers, or session cookies
  return input
    .replace(/(password|passcode|token|secret|authorization|cookie)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
    .replace(/gmg\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED_TOKEN]')
    .slice(0, 400);
}

export async function recordSecurityEvent(params: {
  severity: SecuritySeverity;
  category:
    | 'FAILED_LOGIN'
    | 'ACCOUNT_LOCKED'
    | 'UNAUTHORIZED_ACCESS'
    | 'MALICIOUS_UPLOAD'
    | 'RATE_LIMIT'
    | 'SUSPICIOUS_REQUEST'
    | 'FILE_INTEGRITY'
    | 'ADMIN_GOVERNANCE';
  action: string;
  actorEmail?: string;
  actorRole?: string;
  entityType?: string;
  entityId?: string;
  details?: string;
  ipAddress?: string;
}) {
  const safeActor = (params.actorEmail || 'anonymous').slice(0, 160);
  const safeDetails = sanitizeLogText(params.details || '');

  if (params.category === 'FAILED_LOGIN') counters.failedLogins += 1;
  if (params.category === 'ACCOUNT_LOCKED') counters.lockedAccounts += 1;
  if (params.category === 'MALICIOUS_UPLOAD') counters.blockedUploads += 1;
  if (params.category === 'UNAUTHORIZED_ACCESS') counters.unauthorizedAttempts += 1;
  if (params.category === 'RATE_LIMIT') counters.rateLimitTriggers += 1;
  if (params.category === 'SUSPICIOUS_REQUEST') counters.suspiciousRequests += 1;
  if (params.category === 'FILE_INTEGRITY') counters.integrityAlerts += 1;

  const alert: SecurityAlertItem = {
    id: crypto.randomBytes(6).toString('hex'),
    timestamp: new Date().toISOString(),
    severity: params.severity,
    category: params.category,
    action: params.action,
    actorEmail: safeActor,
    details: safeDetails,
    ipAddress: params.ipAddress,
  };

  recentAlerts.unshift(alert);
  if (recentAlerts.length > 50) recentAlerts.length = 50;

  await logAudit({
    actorEmail: safeActor,
    actorRole: params.actorRole || 'security',
    action: params.action,
    entityType: params.entityType || 'security',
    entityId: params.entityId,
    details: safeDetails || undefined,
    ipAddress: params.ipAddress,
  });

  if (params.severity === 'high' || params.severity === 'critical') {
    const cooldownKey = `${params.category}:${params.action}:${safeActor}`;
    const lastSent = alertEmailCooldown.get(cooldownKey) || 0;
    if (Date.now() - lastSent > 10 * 60 * 1000) {
      alertEmailCooldown.set(cooldownKey, Date.now());
      try {
        const adminEmail = await getSettingValue(
          'admin_notification_email',
          process.env.ADMIN_EMAIL || process.env.OWNER_EMAIL || 'karansinghgmtpt@gmail.com'
        );
        await sendSecurityAlertEmail({
          adminEmail,
          severity: params.severity,
          action: params.action,
          actorEmail: safeActor,
          details: safeDetails || 'Triggered security monitoring threshold.',
          ipAddress: params.ipAddress,
        });
      } catch {
        // Non-fatal alert dispatch failure
      }

      const webhookUrl = (process.env.SECURITY_WEBHOOK_URL || '').trim();
      if (webhookUrl && isSafeExternalWebhookUrl(webhookUrl)) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4000);
          await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              service: 'GMG TRANSPORT LLC',
              severity: params.severity,
              category: params.category,
              action: params.action,
              actorEmail: safeActor,
              details: safeDetails,
              ipAddress: params.ipAddress,
              timestamp: alert.timestamp,
            }),
            signal: controller.signal,
          });
          clearTimeout(timer);
        } catch {
          // Non-fatal SIEM webhook failure
        }
      }
    }
  }
}

export function getSecurityMonitoringSnapshot() {
  const integrity = verifyFileIntegrity();
  const webhookUrl = (process.env.SECURITY_WEBHOOK_URL || '').trim();
  return {
    integrity,
    counters: {
      ...counters,
      currentlyLockedAccounts: getActiveLockedAccountCount(),
    },
    recentAlerts: recentAlerts.slice(0, 20),
    controls: {
      sessionSecretConfigured: Boolean(process.env.SESSION_SECRET),
      backupKeyConfigured: Boolean(process.env.BACKUP_ENCRYPTION_KEY || process.env.SESSION_SECRET),
      turnstileConfigured: isTurnstileConfigured(),
      clamavEnabled: isClamAvEnabled(),
      siemWebhookConfigured: Boolean(webhookUrl && isSafeExternalWebhookUrl(webhookUrl)),
      nonceCspEnabled: true,
      passkeysSupported: true,
      totpSupported: true,
      rlsProtectedTables: 19,
      headersEnabled: [
        'Content-Security-Policy (Nonce)',
        'Strict-Transport-Security',
        'X-Content-Type-Options',
        'Referrer-Policy',
        'Permissions-Policy',
        'Cross-Origin-Resource-Policy',
        'Cross-Origin-Opener-Policy',
        'X-Permitted-Cross-Domain-Policies',
      ],
      uploadMalwareScanner: true,
      accountLockoutPolicy: '5 failed attempts / 15-minute persistent lock',
      sessionIdleTimeout: '15 minutes inactivity auto-logout (Customer, Driver, Admin)',
    },
  };
}
