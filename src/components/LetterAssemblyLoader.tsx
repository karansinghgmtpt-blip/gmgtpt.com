import React from 'react';

interface LetterAssemblyLoaderProps {
  size?: 'sm' | 'md' | 'lg';
  theme?: 'light' | 'dark';
  text?: string;
  label?: string;
  className?: string;
}

const ASSEMBLY_VECTORS = [
  { x: '-20px', y: '-16px', rot: '-16deg' },
  { x: '8px', y: '18px', rot: '14deg' },
  { x: '18px', y: '-14px', rot: '12deg' },
  { x: '-14px', y: '16px', rot: '-11deg' },
  { x: '14px', y: '15px', rot: '9deg' },
  { x: '-18px', y: '-12px', rot: '-14deg' },
  { x: '12px', y: '-18px', rot: '15deg' },
];

export function LetterAssemblyLoader({
  size = 'md',
  theme = 'light',
  text,
  label,
  className = '',
}: LetterAssemblyLoaderProps) {
  const isDark = theme === 'dark';
  const word = text || (size === 'sm' ? 'GMG' : 'GMG TRANSPORT');
  const chars = Array.from(word);

  const textSizeClass =
    size === 'sm'
      ? 'text-xs font-extrabold tracking-[0.22em]'
      : size === 'lg'
      ? 'text-2xl sm:text-3xl font-extrabold tracking-[0.22em]'
      : 'text-base sm:text-lg font-extrabold tracking-[0.2em]';

  const baseTextColor = isDark ? 'text-white' : 'text-[#10243A]';
  const accentTextColor = isDark ? 'text-[#D6A83E]' : 'text-[#B88924]';
  const barBg = isDark
    ? 'bg-gradient-to-r from-[#D6A83E] via-[#F3D48B] to-[#38BDF8]'
    : 'bg-gradient-to-r from-[#10243A] via-[#D6A83E] to-[#10243A]';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`inline-flex flex-col items-center justify-center gap-2 select-none ${className}`}
    >
      <div className="relative inline-flex flex-col items-center pb-1.5">
        <div
          aria-hidden="true"
          className={`font-display uppercase leading-none flex items-center ${textSizeClass}`}
        >
          {chars.map((char, idx) => {
            if (char === ' ') {
              return <span key={idx} className={size === 'lg' ? 'w-3' : 'w-2'} />;
            }
            const vec = ASSEMBLY_VECTORS[idx % ASSEMBLY_VECTORS.length];
            const isGmgPrefix = word.startsWith('GMG') && idx < 3;

            return (
              <span
                key={idx}
                style={
                  {
                    '--gmg-lx': vec.x,
                    '--gmg-ly': vec.y,
                    '--gmg-lrot': vec.rot,
                    '--gmg-ldelay': `${idx * 38}ms`,
                  } as React.CSSProperties
                }
                className={`gmg-letter-glyph ${isGmgPrefix ? accentTextColor : baseTextColor}`}
              >
                {char}
              </span>
            );
          })}
        </div>

        <div
          aria-hidden="true"
          className={`gmg-letter-lockbar w-full ${size === 'sm' ? 'h-[1.5px] mt-1' : 'h-[2px] mt-1.5'} rounded-full ${barBg}`}
        />
      </div>

      {label ? (
        <span
          className={`text-xs font-medium tracking-wide ${
            isDark ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          {label}
        </span>
      ) : (
        <span className="sr-only">Loading</span>
      )}
    </div>
  );
}
