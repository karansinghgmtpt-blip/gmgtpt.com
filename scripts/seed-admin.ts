import crypto from 'crypto';
import dotenv from 'dotenv';
import { eq, sql } from 'drizzle-orm';

dotenv.config();

import {
  db,
  ensureInitialSeed,
  getSettingValue,
  settings,
  syncAuthorizedAdminEmailsCache,
  users,
} from '../src/db/repository.ts';
import { hashPassword, readCleanEnvSecret } from '../src/lib/security.ts';
import { parseAdminEmailList, PRIMARY_OWNER_EMAIL } from '../src/lib/ownerAccess.ts';

async function seedAdmin() {
  const cliArgs = process.argv.slice(2);
  const emailArgIndex = cliArgs.findIndex((a) => a === '--email' || a === '-e');
  const cliEmail = emailArgIndex >= 0 ? cliArgs[emailArgIndex + 1] : undefined;

  const rawEmails = [
    cliEmail,
    process.env.ADMIN_EMAIL,
    process.env.ADMIN_EMAILS,
    process.env.AUTHORIZED_ADMIN_EMAILS,
    process.env.OWNER_EMAIL,
    process.env.OWNER_EMAILS,
  ]
    .filter(Boolean)
    .join(',');

  const targetEmails = parseAdminEmailList(rawEmails);
  if (targetEmails.length === 0) {
    console.error(
      'Missing admin email. Pass --email user@example.com or set ADMIN_EMAIL / AUTHORIZED_ADMIN_EMAILS.'
    );
    process.exit(1);
  }

  const password = readCleanEnvSecret('ADMIN_PASSWORD') || readCleanEnvSecret('ADMIN_PASSCODE');
  const name = process.env.ADMIN_NAME || 'GMG Operations Admin';

  if (password && password.length < 8) {
    console.error('ADMIN_PASSWORD must be at least 8 characters long when provided.');
    process.exit(1);
  }

  await ensureInitialSeed();
  const passwordHash = password ? await hashPassword(password) : null;

  for (const email of targetEmails) {
    const existing = await db
      .select()
      .from(users)
      .where(sql`lower(trim(${users.email})) = ${email.trim().toLowerCase()}`)
      .limit(1);

    if (existing[0]) {
      await db
        .update(users)
        .set({
          name: existing[0].name || name,
          role: 'admin',
          status: 'active',
          isActive: true,
          emailVerified: true,
          ...(passwordHash ? { passwordHash } : {}),
        })
        .where(eq(users.id, existing[0].id));
      console.log(`Authorized existing admin account for ${email}.`);
    } else {
      await db.insert(users).values({
        uid: `adm-${crypto.randomUUID()}`,
        email,
        name,
        role: 'admin',
        status: 'active',
        isActive: true,
        emailVerified: true,
        otpEnabled: Boolean(passwordHash),
        passwordHash,
      });
      console.log(
        `Seeded authorized admin account for ${email}${passwordHash ? ' (with password)' : ' (Google Sign-In / OAuth ready)'}.`
      );
    }
  }

  const existingSettingRaw = await getSettingValue('authorized_admin_emails', PRIMARY_OWNER_EMAIL);
  const mergedAllowlist = Array.from(
    new Set([PRIMARY_OWNER_EMAIL, ...parseAdminEmailList(existingSettingRaw), ...targetEmails])
  );
  await db
    .insert(settings)
    .values({ key: 'authorized_admin_emails', value: mergedAllowlist.join(', ') })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: mergedAllowlist.join(', '), updatedAt: new Date() },
    });

  await syncAuthorizedAdminEmailsCache();
  console.log(`Authorized admin email list updated: ${mergedAllowlist.join(', ')}`);
  process.exit(0);
}

seedAdmin().catch((err) => {
  console.error('Admin seed error:', err);
  process.exit(1);
});
