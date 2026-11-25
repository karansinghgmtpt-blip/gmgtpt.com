# GMG TRANSPORT LLC — UAE Container & Freight Logistics Platform

Web platform, customer booking portal, driver trip & POD portal, and 14-module operations administration dashboard for **GMG TRANSPORT LLC** (United Arab Emirates, established 2022).

## Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, jsPDF, `@vis.gl/react-google-maps`
- **Backend**: Node.js + Express (`server.ts`, port `3000`)
- **Database**: Cloud SQL PostgreSQL via `pg` + Drizzle ORM (`src/db/schema.ts`), plus portable SQL DDL in `database/schema.sql`
- **Authentication**: Firebase Auth (Google Sign-In) + server-signed HMAC session tokens, `crypto.scrypt` password hashing, and Email OTP challenge when SMTP is configured

## Local Development & Environment Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (see `.env.example`):
   - `VITE_GOOGLE_MAPS_API_KEY`: Browser key for Maps JavaScript API, Places API (New), and Routes API (restrict by HTTP referrer in production).
   - `ADMIN_PASSCODE` / `OWNER_EMAIL` / `SESSION_SECRET`: Optional server-managed admin passcode & session signing key. If `ADMIN_PASSCODE` is unset, the first visitor on `/login` -> **Admin Portal** can claim the initial administrator account atomically once.
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Optional SMTP credentials for admin Email OTP verification and automated booking/trip notifications.
   - `WHATSAPP_NUMBER`: Optional UAE business WhatsApp number (e.g. `97150...`).
3. Start the server:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   npm start
   ```

## Security Practices
- All database queries use Drizzle ORM parameterized statements.
- Passwords use per-user 16-byte random salts with `crypto.scrypt` and `crypto.timingSafeEqual`.
- Uploaded booking documents and Proof-of-Delivery photos are stored outside public static directories and served exclusively through `/api/uploads/:folder/:filename` with path confinement and RBAC ownership checks.
- Every submitted truck booking defaults strictly to `Pending Review` until confirmed by an administrator.
