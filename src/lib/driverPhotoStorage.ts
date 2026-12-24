// Server-side-only cloud object storage helper for private driver photos.
// Stores zero files on Render's ephemeral local disk.
// Supports either:
//   1) Cloudinary (private "authenticated" delivery) via CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
//   2) Supabase Storage (private bucket) via SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, optional SUPABASE_DRIVER_PHOTOS_BUCKET

import crypto from 'crypto';

export type DriverPhotoProvider = 'cloudinary' | 'supabase';

export class DriverPhotoStorageNotConfiguredError extends Error {
  readonly status = 503;
  constructor() {
    super(
      'Cloud photo storage is not configured on the server. Add SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (with a private "driver-photos" bucket) or CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET in your Render Environment Variables.'
    );
    this.name = 'DriverPhotoStorageNotConfiguredError';
  }
}

export interface StoredDriverPhoto {
  provider: DriverPhotoProvider;
  storageKey: string;
  mimeType: string;
  bytes: number;
}

export interface DownloadedDriverPhoto {
  buffer: Buffer;
  contentType: string;
}

const ALLOWED_DRIVER_PHOTO_MIMES = new Map<string, string>([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

function normalizeSupabaseUrl(raw: string | undefined): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^[a-z0-9]{15,32}$/i.test(trimmed)) {
    return `https://${trimmed}.supabase.co`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || !parsed.hostname) return '';
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function getCloudinaryConfig() {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();
  const folder = (process.env.CLOUDINARY_DRIVER_PHOTOS_FOLDER || 'gmg-transport/drivers')
    .trim()
    .replace(/^\/+|\/+$/g, '');
  if (!cloudName || !apiKey || !apiSecret) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(cloudName)) return null;
  return { cloudName, apiKey, apiSecret, folder: folder || 'gmg-transport/drivers' };
}

function getSupabaseStorageConfig() {
  const url = normalizeSupabaseUrl(process.env.SUPABASE_URL);
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bucket = (process.env.SUPABASE_DRIVER_PHOTOS_BUCKET || 'driver-photos')
    .trim()
    .replace(/^\/+|\/+$/g, '');
  if (!url || !serviceRoleKey) return null;
  if (!/^[a-zA-Z0-9._-]+$/.test(bucket)) return null;
  return { url, serviceRoleKey, bucket };
}

export function getActiveDriverPhotoProvider(): DriverPhotoProvider | null {
  if (getCloudinaryConfig()) return 'cloudinary';
  if (getSupabaseStorageConfig()) return 'supabase';
  return null;
}

export function isDriverPhotoStorageConfigured(): boolean {
  return getActiveDriverPhotoProvider() !== null;
}

function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
  const sorted = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== '')
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('&');
  return crypto.createHash('sha1').update(`${sorted}${apiSecret}`).digest('hex');
}

function encodeStoragePath(objectPath: string): string {
  return objectPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function extForMime(mimeType: string): string {
  const ext = ALLOWED_DRIVER_PHOTO_MIMES.get(mimeType);
  if (!ext) {
    throw new Error('Only JPG, PNG, and WebP images are allowed.');
  }
  return ext;
}

export function sanitizeDriverForResponse<T extends Record<string, any> | null | undefined>(
  driver: T
): T {
  if (!driver || typeof driver !== 'object') return driver;
  const copy: Record<string, any> = { ...driver };
  delete copy.photoStorageKey;
  delete copy.photoStorageProvider;
  return copy as T;
}

export async function uploadDriverPhotoToCloud(params: {
  driverId: number;
  buffer: Buffer;
  mimeType: string;
}): Promise<StoredDriverPhoto> {
  const provider = getActiveDriverPhotoProvider();
  if (!provider) {
    throw new DriverPhotoStorageNotConfiguredError();
  }

  const ext = extForMime(params.mimeType);
  const safeId = Math.max(1, Math.floor(Number(params.driverId) || 0));
  const uniqueToken = crypto.randomUUID();

  if (provider === 'cloudinary') {
    const cfg = getCloudinaryConfig()!;
    const timestamp = Math.floor(Date.now() / 1000);
    const publicId = `driver-${safeId}-${uniqueToken}`;
    const signParams = {
      folder: cfg.folder,
      public_id: publicId,
      timestamp,
      type: 'authenticated',
    };
    const signature = signCloudinaryParams(signParams, cfg.apiSecret);

    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(params.buffer)], { type: params.mimeType }),
      `${publicId}.${ext}`
    );
    form.append('api_key', cfg.apiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', cfg.folder);
    form.append('public_id', publicId);
    form.append('type', 'authenticated');
    form.append('signature', signature);

    const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(20000),
    });
    const json = (await res.json().catch(() => ({}))) as {
      public_id?: string;
      format?: string;
      bytes?: number;
      error?: { message?: string };
    };
    if (!res.ok || !json.public_id) {
      throw new Error(json?.error?.message || `Cloudinary upload failed (HTTP ${res.status}).`);
    }
    const fmt = (json.format || ext).toLowerCase().replace(/[^a-z0-9]/g, '');
    return {
      provider: 'cloudinary',
      storageKey: `${json.public_id}.${fmt}`,
      mimeType: params.mimeType,
      bytes: Number(json.bytes || params.buffer.length),
    };
  }

  // Supabase Storage (private bucket)
  const cfg = getSupabaseStorageConfig()!;
  const objectPath = `drivers/${safeId}/${uniqueToken}.${ext}`;
  const res = await fetch(
    `${cfg.url}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${encodeStoragePath(objectPath)}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.serviceRoleKey}`,
        apikey: cfg.serviceRoleKey,
        'Content-Type': params.mimeType,
        'x-upsert': 'true',
      },
      body: new Uint8Array(params.buffer),
      signal: AbortSignal.timeout(20000),
    }
  );
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    const hint =
      res.status === 404 || /bucket.*not found/i.test(errText)
        ? ` Create a private Storage bucket named "${cfg.bucket}" in Supabase Dashboard -> Storage.`
        : '';
    throw new Error(`Supabase Storage upload failed (HTTP ${res.status}).${hint}`);
  }
  return {
    provider: 'supabase',
    storageKey: objectPath,
    mimeType: params.mimeType,
    bytes: params.buffer.length,
  };
}

export async function downloadDriverPhotoFromCloud(params: {
  provider: string | null | undefined;
  storageKey: string | null | undefined;
}): Promise<DownloadedDriverPhoto | null> {
  const provider = params.provider;
  const storageKey = (params.storageKey || '').trim();
  if (!provider || !storageKey) return null;

  if (provider === 'cloudinary') {
    const cfg = getCloudinaryConfig();
    if (!cfg) return null;
    const dotIdx = storageKey.lastIndexOf('.');
    const publicId = dotIdx > 0 ? storageKey.slice(0, dotIdx) : storageKey;
    const format = dotIdx > 0 ? storageKey.slice(dotIdx + 1).toLowerCase() : 'jpg';
    const timestamp = Math.floor(Date.now() / 1000);
    const signParams = {
      format,
      public_id: publicId,
      timestamp,
      type: 'authenticated',
    };
    const signature = signCloudinaryParams(signParams, cfg.apiSecret);
    const qs = new URLSearchParams({
      public_id: publicId,
      format,
      type: 'authenticated',
      timestamp: String(timestamp),
      api_key: cfg.apiKey,
      signature,
    });
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/download?${qs.toString()}`,
      { signal: AbortSignal.timeout(15000) }
    );
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    const safeMime =
      contentType.startsWith('image/png')
        ? 'image/png'
        : contentType.startsWith('image/webp')
          ? 'image/webp'
          : 'image/jpeg';
    const arrayBuf = await res.arrayBuffer();
    return { buffer: Buffer.from(arrayBuf), contentType: safeMime };
  }

  if (provider === 'supabase') {
    const cfg = getSupabaseStorageConfig();
    if (!cfg) return null;
    const res = await fetch(
      `${cfg.url}/storage/v1/object/authenticated/${encodeURIComponent(cfg.bucket)}/${encodeStoragePath(storageKey)}`,
      {
        headers: {
          Authorization: `Bearer ${cfg.serviceRoleKey}`,
          apikey: cfg.serviceRoleKey,
        },
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    const safeMime =
      contentType.startsWith('image/png')
        ? 'image/png'
        : contentType.startsWith('image/webp')
          ? 'image/webp'
          : 'image/jpeg';
    const arrayBuf = await res.arrayBuffer();
    return { buffer: Buffer.from(arrayBuf), contentType: safeMime };
  }

  return null;
}

export async function deleteDriverPhotoFromCloud(params: {
  provider: string | null | undefined;
  storageKey: string | null | undefined;
}): Promise<void> {
  const provider = params.provider;
  const storageKey = (params.storageKey || '').trim();
  if (!provider || !storageKey) return;

  try {
    if (provider === 'cloudinary') {
      const cfg = getCloudinaryConfig();
      if (!cfg) return;
      const dotIdx = storageKey.lastIndexOf('.');
      const publicId = dotIdx > 0 ? storageKey.slice(0, dotIdx) : storageKey;
      const timestamp = Math.floor(Date.now() / 1000);
      const signParams = {
        invalidate: 'true',
        public_id: publicId,
        timestamp,
        type: 'authenticated',
      };
      const signature = signCloudinaryParams(signParams, cfg.apiSecret);
      const form = new URLSearchParams({
        public_id: publicId,
        type: 'authenticated',
        invalidate: 'true',
        timestamp: String(timestamp),
        api_key: cfg.apiKey,
        signature,
      });
      await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/destroy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: AbortSignal.timeout(10000),
      });
      return;
    }

    if (provider === 'supabase') {
      const cfg = getSupabaseStorageConfig();
      if (!cfg) return;
      await fetch(
        `${cfg.url}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${encodeStoragePath(storageKey)}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${cfg.serviceRoleKey}`,
            apikey: cfg.serviceRoleKey,
          },
          signal: AbortSignal.timeout(10000),
        }
      );
    }
  } catch (err) {
    console.warn('[DriverPhotoStorage] Failed to delete previous cloud photo:', (err as any)?.message || err);
  }
}
