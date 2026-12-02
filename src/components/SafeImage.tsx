import React, { useState } from 'react';
import { Truck } from 'lucide-react';

export function SafeImage({
  src,
  alt,
  className = '',
  loading = 'lazy',
  fetchPriority,
}: {
  src: string;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  fetchPriority?: 'high' | 'low' | 'auto';
}) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#10243A] to-[#1D3B5C] text-slate-200 p-6 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Truck className="w-8 h-8 text-[#D6A83E] mb-2" />
        <span className="text-xs font-medium text-center text-slate-300">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
