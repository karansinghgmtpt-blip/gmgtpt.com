import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function cleanEnvVal(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function getDatabaseUrlFromEnv(): string {
  return (
    cleanEnvVal(process.env.DATABASE_URL) ||
    cleanEnvVal(process.env.POSTGRES_URL) ||
    cleanEnvVal(process.env.POSTGRESQL_URL) ||
    cleanEnvVal(process.env.SUPABASE_DB_URL)
  );
}

export function hasDatabaseConfig(): boolean {
  return Boolean(cleanEnvVal(process.env.SQL_HOST) || getDatabaseUrlFromEnv());
}

export function describeDbConnectionError(error: unknown): string {
  if (!hasDatabaseConfig()) {
    return 'No PostgreSQL database is connected on this backend server. Add DATABASE_URL (from Render PostgreSQL, Neon, or Supabase) in your backend Environment Variables and redeploy.';
  }

  const msg = String((error as any)?.message || error || '').toLowerCase();
  const code = String((error as any)?.code || '').toUpperCase();

  if (msg.includes('database_not_configured')) {
    return 'No PostgreSQL database is connected on this backend server. Add DATABASE_URL in your backend Environment Variables and redeploy.';
  }
  if (code === 'ECONNREFUSED' || msg.includes('econnrefused')) {
    return 'Database connection was refused by the configured host. Verify DATABASE_URL / SQL_HOST and make sure the PostgreSQL instance is running.';
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || msg.includes('getaddrinfo')) {
    return 'Configured database hostname could not be resolved (DNS error). Check DATABASE_URL / SQL_HOST in your backend Environment Variables.';
  }
  if (code === '28P01' || code === '28000' || msg.includes('password authentication failed')) {
    return 'Database authentication failed. Check the username/password in DATABASE_URL or SQL_USER/SQL_PASSWORD.';
  }
  if (code === '3D000' || (msg.includes('database') && msg.includes('does not exist'))) {
    return 'Configured PostgreSQL database name does not exist. Check DATABASE_URL or SQL_DB_NAME.';
  }
  if (msg.includes('ssl') || msg.includes('certificate') || msg.includes('pg_hba.conf')) {
    return 'Database SSL handshake failed. Ensure DATABASE_URL points to a valid SSL-enabled Postgres endpoint or adjust SQL_SSL.';
  }
  if (code === 'ETIMEDOUT' || msg.includes('timeout')) {
    return 'Database connection timed out. Verify network access / firewall rules and that the PostgreSQL server is awake.';
  }
  return 'Database connection failed on this backend server. Verify DATABASE_URL and backend logs.';
}

function resolveSslConfig(databaseUrl?: string) {
  const caCert = cleanEnvVal(process.env.SQL_CA_CERT);
  if (caCert) {
    return { ca: caCert, rejectUnauthorized: true };
  }
  if (!databaseUrl) {
    return process.env.SQL_SSL === 'true' ? { rejectUnauthorized: true } : undefined;
  }
  if (process.env.SQL_SSL === 'false') {
    return undefined;
  }
  try {
    const parsed = new URL(databaseUrl);
    const host = parsed.hostname.toLowerCase();
    const sslMode = parsed.searchParams.get('sslmode')?.toLowerCase();
    if (
      sslMode === 'disable' ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      (!host.includes('.') && sslMode !== 'require' && process.env.SQL_SSL !== 'true')
    ) {
      return undefined;
    }
  } catch {
    if (
      databaseUrl.includes('localhost') ||
      databaseUrl.includes('127.0.0.1') ||
      databaseUrl.includes('sslmode=disable')
    ) {
      return undefined;
    }
  }
  return { rejectUnauthorized: true };
}

function buildPoolConfig() {
  const sqlHost = cleanEnvVal(process.env.SQL_HOST);
  const databaseUrl = getDatabaseUrlFromEnv();

  if (sqlHost) {
    return {
      host: sqlHost,
      port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : 5432,
      user: cleanEnvVal(process.env.SQL_USER),
      password: cleanEnvVal(process.env.SQL_PASSWORD),
      database: cleanEnvVal(process.env.SQL_DB_NAME),
      ssl: resolveSslConfig(),
      max: 10,
      connectionTimeoutMillis: 8000,
    };
  }

  if (databaseUrl) {
    return {
      connectionString: databaseUrl,
      ssl: resolveSslConfig(databaseUrl),
      max: 10,
      connectionTimeoutMillis: 8000,
    };
  }

  return {
    host: '127.0.0.1',
    port: 5432,
    max: 5,
    connectionTimeoutMillis: 3000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
export { pool };
