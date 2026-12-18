import { BadgeCheck, Building2, MapPin, ShieldCheck, User } from 'lucide-react';

interface LiveProfilePreviewCardProps {
  fullName: string;
  companyName: string;
  email: string;
  avatarUrl: string | null;
  uploadProgress: number; // 0..1
  uploadPhase: 'idle' | 'uploading' | 'complete' | 'error';
  shimmerKey: number;
  isAccountCreated?: boolean;
}

export function LiveProfilePreviewCard({
  fullName,
  companyName,
  email,
  avatarUrl,
  uploadProgress,
  uploadPhase,
  shimmerKey,
  isAccountCreated = false,
}: LiveProfilePreviewCardProps) {
  const displayName = fullName.trim() || 'Layla Al Mansoori';
  const displayCompany = companyName.trim() || 'Horizon Freight & Trading LLC';
  const displayHandle = email.trim()
    ? email.trim().toLowerCase()
    : 'dispatch@horizonfreight.ae';

  const avatarOpacity =
    uploadPhase === 'complete'
      ? 1
      : uploadPhase === 'uploading' && avatarUrl
      ? Math.max(0.18, Math.min(1, uploadProgress))
      : avatarUrl
      ? 1
      : 0;

  const isVerified = uploadPhase === 'complete' || isAccountCreated;

  return (
    <aside
      aria-label="Live profile preview"
      className={[
        'gmg-card-shimmer bg-white/95 backdrop-blur-md border border-slate-200/90 rounded-lg p-6 text-[#10243A] transition-shadow duration-300',
        shimmerKey > 0 ? 'gmg-card-shimmer-active' : '',
        isAccountCreated
          ? 'gmg-card-bloom shadow-[0_24px_60px_-15px_rgba(16,36,58,0.28)] border-[#D6A83E]/60'
          : 'shadow-[0_18px_42px_-16px_rgba(16,36,58,0.18)]',
      ].join(' ')}
    >
      <div className="flex items-center justify-between pb-4 border-b border-slate-200/80">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#9A7421]">
            Live Member Card
          </p>
          <h2 className="font-display font-bold text-base text-[#10243A] mt-0.5">
            GMG Client Profile Preview
          </h2>
        </div>
        <span className="text-[11px] font-mono text-slate-500">UAE PORTAL</span>
      </div>

      <div className="pt-5 flex items-center gap-4">
        <div className="relative w-16 h-16 shrink-0">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#E9EEF4] to-[#DCE4EE] border border-slate-200 flex items-center justify-center overflow-hidden">
            <User className="w-7 h-7 text-slate-400" />
            {avatarUrl && (
              <img
                src={avatarUrl}
                alt={`${displayName} preview`}
                style={{ opacity: avatarOpacity }}
                className="absolute inset-0 w-full h-full rounded-full object-cover transition-opacity duration-150"
              />
            )}
          </div>

          {isVerified && (
            <div
              title="Photo verified"
              className="gmg-verified-pop absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#10243A] text-[#D6A83E] border-2 border-white flex items-center justify-center shadow-sm"
            >
              <BadgeCheck className="w-3.5 h-3.5" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="font-display font-bold text-lg text-[#10243A] truncate">
              {displayName}
            </p>
            {isVerified && (
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 gmg-verified-pop" />
            )}
          </div>
          <p className="text-xs text-slate-600 flex items-center gap-1.5 truncate mt-0.5">
            <Building2 className="w-3.5 h-3.5 text-[#D6A83E] shrink-0" />
            <span className="truncate">{displayCompany}</span>
          </p>
          <p className="text-[11px] font-mono text-slate-500 truncate mt-1">
            {displayHandle}
          </p>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-200/80 grid grid-cols-3 gap-3 text-left">
        <div>
          <p className="text-[11px] text-slate-500">Bookings</p>
          <p className="font-display font-bold text-base text-[#10243A] tabular-nums mt-0.5">
            {isAccountCreated ? 'Ready' : '0'}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Hubs</p>
          <p className="font-display font-bold text-base text-[#10243A] tabular-nums mt-0.5">
            7 Emirates
          </p>
        </div>
        <div>
          <p className="text-[11px] text-slate-500">Photo</p>
          <p
            className={[
              'font-display font-bold text-base tabular-nums mt-0.5',
              uploadPhase === 'complete'
                ? 'text-emerald-700'
                : uploadPhase === 'uploading'
                ? 'text-[#10243A]'
                : 'text-slate-500',
            ].join(' ')}
          >
            {uploadPhase === 'complete'
              ? 'Verified'
              : uploadPhase === 'uploading'
              ? `${Math.round(uploadProgress * 100)}%`
              : 'Pending'}
          </p>
        </div>
      </div>

      <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#D6A83E]" />
          Dubai · Jebel Ali · Khalifa Port
        </span>
        <span className="font-mono">
          {uploadPhase === 'complete' ? '512×512 READY' : 'PROFILE CARD'}
        </span>
      </div>
    </aside>
  );
}
