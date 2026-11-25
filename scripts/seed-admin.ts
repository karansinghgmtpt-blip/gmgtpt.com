import crypto from 'crypto';
import dotenv from 'dotenv';
import { eq } from 'drizzle-orm';

dotenv.config();

import { db, users } from '../src/db/repository.ts';
import { hashPassword } from '../src/lib/security.ts';

async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || process.env.OWNER_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSCODE || '';
  const name = process.env.ADMIN_NAME || 'GMG Operations Admin';

  if (!email || !password) {
    console.error(
      'Missing ADMIN_EMAIL/OWNER_EMAIL or ADMIN_PASSWORD/ADMIN_PASSCODE environment variables.'
    );
    process.exit(1);
  }

  if (password.length < 8) {
    console.error('ADMIN_PASSWORD must be at least 8 characters long.');
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (existing[0]) {
    await db
      .update(users)
      .set({
        name,
        role: 'admin',
        status: 'active',
        isActive: true,
        passwordHash,
      })
      .where(eq(users.id, existing[0].id));
    console.log(`Updated default admin account for ${email}.`);
  } else {
    await db.insert(users).values({
      uid: `adm-${crypto.randomUUID()}`,
      email,
      name,
      role: 'admin',
      status: 'active',
      isActive: true,
      otpEnabled: false,
      passwordHash,
    });
    console.log(`Seeded default admin account for ${email}.`);
  }

  process.exit(0);
}

seedAdmin().catch((err) => {
  console.error('Admin seed error:', err);
  process.exit(1);
});
