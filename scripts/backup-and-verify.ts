import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import {
  bookings,
  db,
  drivers,
  driversProfile,
  enquiries,
  expenses,
  fleet,
  invoices,
  payments,
  quotations,
  settings,
  siteContent,
  trips,
  users,
} from '../src/db/repository.ts';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  sha256Hex,
} from '../src/lib/security.ts';

async function runBackupAndVerify() {
  const backupRoot = path.resolve(process.cwd(), '.backups', 'snapshots');
  fs.mkdirSync(backupRoot, { recursive: true });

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

  // Manifest of critical website application files
  const watchFiles = [
    'server.ts',
    'package.json',
    'index.html',
    'database/schema.sql',
    'src/lib/security.ts',
    'src/lib/securityMonitor.ts',
    'src/middleware/auth.ts',
    'src/db/schema.ts',
    'src/db/repository.ts',
  ];
  const fileManifest: Array<{ path: string; sha256: string; bytes: number }> = [];
  for (const rel of watchFiles) {
    const abs = path.resolve(process.cwd(), rel);
    if (fs.existsSync(abs)) {
      const buf = fs.readFileSync(abs);
      fileManifest.push({ path: rel, sha256: sha256Hex(buf), bytes: buf.length });
    }
  }

  const snapshotPayload = {
    exportedAt: new Date().toISOString(),
    company: 'GMG TRANSPORT LLC',
    schemaVersion: 'v2-rbac-hardened',
    fileManifest,
    tables: {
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
    },
  };

  const jsonBody = JSON.stringify(snapshotPayload, null, 2);
  const encryptedEnvelope = encryptBackupPayload(jsonBody);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = path.join(backupRoot, `gmg-snapshot-${stamp}.enc.json`);
  fs.writeFileSync(outPath, JSON.stringify(encryptedEnvelope, null, 2), 'utf8');

  // Automated non-destructive restore verification test
  const readBack = JSON.parse(fs.readFileSync(outPath, 'utf8'));
  const verified = decryptBackupPayload(readBack);
  if (!verified.valid || !verified.plaintext) {
    throw new Error(`Backup verification failed: ${verified.error}`);
  }
  const parsed = JSON.parse(verified.plaintext);
  if (parsed.company !== 'GMG TRANSPORT LLC' || !parsed.tables?.fleet) {
    throw new Error('Backup structure verification failed.');
  }

  console.log(
    JSON.stringify(
      {
        status: 'VERIFIED',
        snapshotPath: path.relative(process.cwd(), outPath),
        integritySha256: encryptedEnvelope.integritySha256,
        algorithm: encryptedEnvelope.algorithm,
        filesHashed: fileManifest.length,
        tableCounts: Object.fromEntries(
          Object.entries(parsed.tables).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0])
        ),
      },
      null,
      2
    )
  );
}

runBackupAndVerify()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
