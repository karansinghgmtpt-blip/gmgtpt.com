# GMG TRANSPORT LLC — UAE Container & Freight Logistics Platform

Web platform, customer booking portal, driver trip & POD portal, and 14-module operations administration dashboard for **GMG TRANSPORT LLC** (United Arab Emirates, established 2022).

## Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, jsPDF, `@vis.gl/react-google-maps`
- **Backend**: Node.js + Express (`server.ts`, port `3000`)
- **Database**: Cloud SQL PostgreSQL via `pg` + Drizzle ORM (`src/db/schema.ts`), plus portable SQL DDL in `database/schema.sql`
- **Authentication**: Server-signed HttpOnly session cookies (`gmg_session`) + Bearer token fallback, `crypto.scrypt` password hashing, strict role-based portals (`/customer/*`, `/driver/*`, `/admin/*`), login rate limiting, Forgot/Reset Password flow, and Firebase Google Sign-In for customers.

## Local Development & Environment Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (see `.env.example`):
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME`: Credentials for the default Administrator account seeded into PostgreSQL (never created via public signup).
   - `SESSION_SECRET`: Signing key for HttpOnly session cookies and password-reset tokens.
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Optional SMTP credentials for Forgot/Reset Password links, driver approval notifications, admin Email OTP codes, and shipment status updates.
   - `VITE_GOOGLE_MAPS_API_KEY`: Browser key for Maps JavaScript API, Places API (New), and Routes API (restrict by HTTP referrer in production).
   - `WHATSAPP_NUMBER`: Optional UAE business WhatsApp number (e.g. `97150...`).
3. Push schema & seed the default Admin account:
   ```bash
   npm run db:push
   npm run seed:admin
   ```
4. Start the server:
   ```bash
   npm run dev
   ```
5. Build for production:
   ```bash
   npm run build
   npm start
   ```

## Role Portals & Access Rules
- **Customer Portal**: `/customer/signup`, `/customer/login`, `/customer/dashboard` — customers register with email, phone, and strong password, and can view/edit only their own profile, bookings, quotes, and invoices.
- **Driver Portal**: `/driver/signup`, `/driver/login`, `/driver/dashboard` — drivers submit driving license number, vehicle type, and plate number; accounts start in `pending` status until approved by an Admin.
- **Admin Portal**: `/admin/login`, `/admin/dashboard` — no public signup; Admins manage all customers and drivers (search, filter, inspect details, approve/reject/block/unblock, delete), dispatch trips, and manage fleet/billing.

## Security Practices
- All database queries use Drizzle ORM parameterized statements (`database/schema.sql` & `src/db/schema.ts`).
- Passwords use per-user 16-byte random salts with `crypto.scrypt` and `crypto.timingSafeEqual`.
- Session cookies use `httpOnly: true`, `sameSite: 'lax'`, `secure` in production/HTTPS, and CSRF checks (`X-Requested-With` / same-origin).
- Uploaded booking documents and Proof-of-Delivery photos are stored outside public static directories and served exclusively through `/api/uploads/:folder/:filename` with path confinement and RBAC ownership checks.
- Every submitted truck booking defaults strictly to `Pending Review` until confirmed by an administrator.

## Security Monitoring, Encrypted Backups & Disaster Recovery
- **Account Lockout & Token Revocation**: Accounts temporarily lock for 15 minutes after 5 failed login attempts. Password changes, resets, and logouts immediately revoke prior session tokens.
- **Upload & Email Protection**: Booking documents and POD photos undergo magic-byte inspection, executable/polyglot script detection, and active PDF script rejection before storage. Outbound transactional emails escape all user-supplied fields and strip header line breaks.
- **File Integrity & Security Telemetry**: `src/lib/securityMonitor.ts` builds a SHA-256 baseline of critical server/auth files at startup and logs security events without auto-deleting source files. Admins can inspect integrity status and alerts under **Settings** in the Admin Console.
- **Encrypted Backups & Verification**: Set `BACKUP_ENCRYPTION_KEY` in environment secrets (falls back to derived `SESSION_SECRET` if unset). Run `npm run backup:verify` to generate an AES-256-GCM encrypted backup snapshot in `.backups/snapshots/` and verify its decryption and SHA-256 checksum, or download/verify backups via **Reports & Enquiries** in `/admin/dashboard`.

