import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, MapPin, Plus, X } from 'lucide-react';
import { resolveApiUrl } from '../lib/http';

export interface SavedLocationSuggestion {
  id: number;
  name: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  category: string;
  useCount?: number;
}

export function useSavedLocationSuggestions(query: string, open: boolean) {
  const [locations, setLocations] = useState<SavedLocationSuggestion[]>([]);

  useEffect(() => {
    if (!open && locations.length > 0) return;

    const controller = new AbortController();
    const timer = window.setTimeout(
      async () => {
        try {
          const url = String(
            resolveApiUrl(`/api/locations?q=${encodeURIComponent(query.trim())}&limit=20`)
          );
          const res = await fetch(url, { signal: controller.signal });
          if (!res.ok) return;
          const data = (await res.json()) as { locations?: SavedLocationSuggestion[] };
          if (Array.isArray(data.locations)) {
            setLocations(data.locations);
          }
        } catch {
          // Non-fatal fallback: caller still retains typed value and any presets
        }
      },
      query.trim() ? 160 : 0
    );

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, open]);

  return locations;
}

export interface QuickPickShortcut {
  label: string;
  lat?: number | null;
  lng?: number | null;
}

export function LocationAutocompleteInput({
  id,
  label,
  value,
  placeholder,
  required = true,
  isRtl = false,
  error = null,
  isValid = false,
  quickPicks = [],
  onChange,
  onBlur,
  inputClassName = '',
  wrapperClassName = '',
}: {
  id?: string;
  label?: string;
  value: string;
  placeholder: string;
  required?: boolean;
  isRtl?: boolean;
  error?: string | null;
  isValid?: boolean;
  quickPicks?: QuickPickShortcut[];
  onChange: (text: string, lat: number | null, lng: number | null) => void;
  onBlur?: () => void;
  inputClassName?: string;
  wrapperClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const savedSuggestions = useSavedLocationSuggestions(value, open);

  useEffect(() => {
    const handleDocMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleDocMouseDown);
    return () => document.removeEventListener('mousedown', handleDocMouseDown);
  }, []);

  const trimmed = value.trim().replace(/\s+/g, ' ');
  const exactMatch = useMemo(
    () => savedSuggestions.some((s) => s.name.trim().toLowerCase() === trimmed.toLowerCase()),
    [savedSuggestions, trimmed]
  );

  const customSaved = useMemo(
    () => savedSuggestions.filter((s) => s.category === 'custom'),
    [savedSuggestions]
  );
  const presetSaved = useMemo(
    () => savedSuggestions.filter((s) => s.category !== 'custom'),
    [savedSuggestions]
  );

  const hasError = Boolean(error);

  return (
    <div ref={containerRef} className={`relative ${wrapperClassName}`}>
      {label && (
        <label htmlFor={id} className="block text-xs font-semibold text-[#10243A] mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          required={required}
          value={value}
          aria-invalid={hasError || undefined}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            onBlur?.();
          }}
          onChange={(e) => {
            onChange(e.target.value, null, null);
            setOpen(true);
          }}
          placeholder={placeholder}
          className={`w-full min-h-[42px] px-3 py-2 text-sm border rounded-md bg-white focus:ring-2 focus:outline-none ${
            isRtl ? 'pl-9' : 'pr-9'
          } ${
            hasError
              ? 'border-rose-500 focus:ring-rose-200'
              : isValid && trimmed
              ? 'border-emerald-500 focus:ring-[#D6A83E]'
              : 'border-slate-300 focus:ring-[#D6A83E] focus:border-[#D6A83E]'
          } ${inputClassName}`}
        />

        {value.length > 0 && (
          <button
            type="button"
            aria-label={isRtl ? 'مسح الموقع' : 'Clear location'}
            title={isRtl ? 'مسح' : 'Clear'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange('', null, null);
              setOpen(true);
              inputRef.current?.focus();
            }}
            className={`absolute top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-[#10243A] hover:bg-slate-100 transition-colors cursor-pointer ${
              isRtl ? 'left-1.5' : 'right-1.5'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {hasError && (
        <p role="alert" className="mt-1 text-xs text-rose-600">
          {error}
        </p>
      )}

      {open && (savedSuggestions.length > 0 || trimmed.length >= 3) && (
        <ul className="absolute z-40 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl max-h-56 overflow-auto py-1">
          {trimmed.length >= 3 && !exactMatch && (
            <li>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(trimmed, null, null);
                  setOpen(false);
                }}
                className="w-full min-h-[38px] text-left px-3 py-2 text-xs text-[#10243A] font-semibold bg-[#F8FAFC] hover:bg-[#F2F5F8] flex items-center gap-2 border-b border-slate-100 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#D6A83E] shrink-0" />
                <span className="truncate">
                  {isRtl ? `استخدام الموقع: "${trimmed}"` : `Keep typed location: "${trimmed}"`}
                </span>
              </button>
            </li>
          )}

          {customSaved.length > 0 && (
            <li className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {isRtl ? 'المواقع المحفوظة' : 'Saved Locations'}
            </li>
          )}
          {customSaved.map((item) => (
            <li key={`saved-${item.id}-${item.name}`}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(item.name, item.lat ?? null, item.lng ?? null);
                  setOpen(false);
                }}
                className="w-full min-h-[38px] text-left px-3 py-2 text-xs text-slate-700 hover:bg-[#F2F5F8] flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Bookmark className="w-3.5 h-3.5 text-[#D6A83E] shrink-0" />
                  <span className="truncate font-medium">{item.name}</span>
                </span>
                <span className="text-[10px] text-slate-400 shrink-0">Saved</span>
              </button>
            </li>
          ))}

          {presetSaved.length > 0 && (
            <li className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {isRtl ? 'مناطق وموانئ شائعة' : 'UAE Hubs & Oman Ports'}
            </li>
          )}
          {presetSaved.map((item) => (
            <li key={`preset-${item.id}-${item.name}`}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onChange(item.name, item.lat ?? null, item.lng ?? null);
                  setOpen(false);
                }}
                className="w-full min-h-[38px] text-left px-3 py-2 text-xs text-slate-700 hover:bg-[#F2F5F8] flex items-center gap-2 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-[#10243A]/60 shrink-0" />
                <span className="truncate">{item.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {quickPicks.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {quickPicks.map((item) => {
            const active = value.trim() === item.label;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  onChange(item.label, item.lat ?? null, item.lng ?? null);
                  setOpen(false);
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-medium border cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#10243A] text-[#D6A83E] border-[#10243A]'
                    : 'bg-[#F2F5F8] text-slate-700 border-slate-200 hover:border-[#D6A83E]'
                }`}
              >
                {item.label.split(',')[0]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
