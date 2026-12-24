import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const blobUrlCache = new Map<string, string>();
const inFlightCache = new Map<string, Promise<string | null>>();

function getInitials(name?: string | null): string {
  const cleaned = String(name || '').trim();
  if (!cleaned) return '';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export function clearDriverAvatarCache(photoUrl?: string | null) {
  if (!photoUrl) return;
  const cached = blobUrlCache.get(photoUrl);
  if (cached) {
    URL.revokeObjectURL(cached);
    blobUrlCache.delete(photoUrl);
  }
}

export interface DriverAvatarProps {
  name?: string | null;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<DriverAvatarProps['size']>, string> = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

const ICON_SIZES: Record<NonNullable<DriverAvatarProps['size']>, string> = {
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
  xl: 'w-8 h-8',
};

/**
 * Renders a driver's private photo using authenticated fetch (cookie + Bearer token),
 * falling back cleanly to a default initials/icon avatar when no photo exists.
 */
export function DriverAvatar({
  name,
  photoUrl,
  size = 'md',
  className = '',
}: DriverAvatarProps) {
  const { apiFetch } = useAuth();
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    if (!photoUrl) return null;
    if (photoUrl.startsWith('blob:') || photoUrl.startsWith('data:')) return photoUrl;
    return blobUrlCache.get(photoUrl) || null;
  });
  const [loadFailed, setLoadFailed] = useState(false);

  const initials = useMemo(() => getInitials(name), [name]);

  useEffect(() => {
    let active = true;
    setLoadFailed(false);

    if (!photoUrl) {
      setResolvedUrl(null);
      return;
    }

    if (photoUrl.startsWith('blob:') || photoUrl.startsWith('data:')) {
      setResolvedUrl(photoUrl);
      return;
    }

    const cached = blobUrlCache.get(photoUrl);
    if (cached) {
      setResolvedUrl(cached);
      return;
    }

    setResolvedUrl(null);

    let pending = inFlightCache.get(photoUrl);
    if (!pending) {
      pending = (async () => {
        try {
          const res = await apiFetch(photoUrl);
          if (!res.ok) return null;
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (!ct.startsWith('image/')) return null;
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          blobUrlCache.set(photoUrl, objUrl);
          return objUrl;
        } catch {
          return null;
        } finally {
          inFlightCache.delete(photoUrl);
        }
      })();
      inFlightCache.set(photoUrl, pending);
    }

    void pending.then((url) => {
      if (active) {
        setResolvedUrl(url);
      }
    });

    return () => {
      active = false;
    };
  }, [photoUrl, apiFetch]);

  const showImg = Boolean(resolvedUrl) && !loadFailed;

  return (
    <div
      className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden shrink-0 border border-slate-200 bg-[#10243A] text-[#F3D48B] flex items-center justify-center font-display font-bold select-none ${className}`}
      aria-label={name ? `${name} photo` : 'Driver avatar'}
    >
      {showImg ? (
        <img
          src={resolvedUrl!}
          alt={name || 'Driver photo'}
          className="w-full h-full object-cover"
          onError={() => setLoadFailed(true)}
        />
      ) : initials ? (
        <span>{initials}</span>
      ) : (
        <User className={ICON_SIZES[size]} />
      )}
    </div>
  );
}
