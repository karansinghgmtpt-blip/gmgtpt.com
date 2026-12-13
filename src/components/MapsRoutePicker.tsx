/// <reference types="google.maps" />
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AlertCircle, ArrowLeftRight, Bookmark, CheckCircle2, MapPin, Navigation, Plus, X } from 'lucide-react';
import {
  BOOKING_TIMING,
  EASE_OUT,
  makePopoverVariants,
  makeStaggerListVariants,
  rtlDir,
} from '../config/bookingAnimations';
import { AnimatedRouteLine } from './BookingMotionParts';
import { useSavedLocationSuggestions, type SavedLocationSuggestion } from './LocationAutocompleteInput';

export interface RouteSelection {
  pickupLocation: string;
  pickupLat: number | null;
  pickupLng: number | null;
  deliveryLocation: string;
  deliveryLat: number | null;
  deliveryLng: number | null;
  estimatedDistanceKm: number | null;
  estimatedDurationMin: number | null;
  routeSource: 'google-routes' | 'manual';
}

export const UAE_HUBS = [
  { label: 'Jebel Ali Port (Gate 7 / Terminal 2), Dubai', lat: 25.0044, lng: 55.0605 },
  { label: 'Dubai Industrial City, Dubai', lat: 24.8533, lng: 55.0706 },
  { label: 'Al Quoz Industrial Area, Dubai', lat: 25.1342, lng: 55.2314 },
  { label: 'KIZAD (Khalifa Industrial Zone), Abu Dhabi', lat: 24.7694, lng: 54.6852 },
  { label: 'Mussafah Industrial Area, Abu Dhabi', lat: 24.3552, lng: 54.5028 },
  { label: 'Sharjah Industrial Area 6, Sharjah', lat: 25.3025, lng: 55.4192 },
  { label: 'Ajman Industrial Area, Ajman', lat: 25.3888, lng: 55.4796 },
  { label: 'Al Hamra Industrial Zone, Ras Al Khaimah', lat: 25.6915, lng: 55.7889 },
  { label: 'Port of Fujairah, Fujairah', lat: 25.1636, lng: 56.3578 },
  { label: 'Umm Al Quwain Industrial Area, UAQ', lat: 25.5245, lng: 55.5736 },
];

export const OMAN_PORT_HUBS = [
  { label: 'Muscat Port (Port Sultan Qaboos Yard), Oman', lat: 23.6267, lng: 58.5698 },
  { label: 'Salalah Port (Port Yard), Oman', lat: 16.9531, lng: 54.0067 },
  { label: 'Sohar Port (Port Yard), Oman', lat: 24.5131, lng: 56.6094 },
  { label: 'Duqm Port (Port Yard), Oman', lat: 19.6712, lng: 57.7058 },
];

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

/** Fallback road estimate between UAE coordinates when Google Routes isn't loaded. */
function estimateCorridorDistance(
  lat1: number | null,
  lng1: number | null,
  lat2: number | null,
  lng2: number | null
): { km: number; mins: number } | null {
  if (lat1 === null || lng1 === null || lat2 === null || lng2 === null) return null;
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const roadKm = Math.max(8, Number((R * c * 1.24).toFixed(1)));
  const truckMins = Math.max(18, Math.round((roadKm / 68) * 60 + 12));
  return { km: roadKm, mins: truckMins };
}

function useAutocompleteSuggestions(input: string) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);

  useEffect(() => {
    if (!placesLib || !input || input.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
    if (!sessionTokenRef.current) {
      sessionTokenRef.current = new AutocompleteSessionToken();
    }

    let cancelled = false;
    AutocompleteSuggestion.fetchAutocompleteSuggestions({
      input,
      includedRegionCodes: ['ae', 'om'],
      sessionToken: sessionTokenRef.current,
    })
      .then((res: { suggestions?: google.maps.places.AutocompleteSuggestion[] }) => {
        if (!cancelled) setSuggestions(res.suggestions || []);
      })
      .catch((err: unknown) => {
        console.error('Autocomplete suggestion error:', err);
        if (String(err).includes('RESOURCE_EXHAUSTED') || String(err).includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, input]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    setSuggestions([]);
  }, []);

  return { suggestions, resetSession };
}

/* ---------------------------------------------------------------------------
   Animated Location Field (Clear (x) button + Saved Locations + Hubs/Places)
   --------------------------------------------------------------------------- */
function AnimatedLocationInput({
  label,
  value,
  placeholder,
  required = true,
  isRtl = false,
  swapKey,
  error = null,
  isValid = false,
  onBlurField,
  onChangeText,
  onClearField,
  onSelectPreset,
  extraSuggestions = [],
  onSelectExtra,
}: {
  label: string;
  value: string;
  placeholder: string;
  required?: boolean;
  isRtl?: boolean;
  swapKey: number;
  error?: string | null;
  isValid?: boolean;
  onBlurField?: () => void;
  onChangeText: (val: string) => void;
  onClearField: () => void;
  onSelectPreset: (hub: { label: string; lat: number | null; lng: number | null }) => void;
  extraSuggestions?: google.maps.places.AutocompleteSuggestion[];
  onSelectExtra?: (suggestion: google.maps.places.AutocompleteSuggestion) => void;
}) {
  const reduced = Boolean(useReducedMotion());
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const savedLocations = useSavedLocationSuggestions(value, open);

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, []);

  const hasError = Boolean(error);
  const showValid = !hasError && isValid && Boolean(value.trim());
  const trimmedValue = value.trim().replace(/\s+/g, ' ');

  const savedCustom = useMemo(
    () => savedLocations.filter((loc) => loc.category === 'custom'),
    [savedLocations]
  );

  const combinedPresets = useMemo(() => {
    const fallbackAll = [...UAE_HUBS, ...OMAN_PORT_HUBS];
    const presetList: Array<{ label: string; lat: number | null; lng: number | null }> =
      savedLocations.length > 0
        ? savedLocations
            .filter((loc) => loc.category !== 'custom')
            .map((loc: SavedLocationSuggestion) => ({
              label: loc.name,
              lat: loc.lat ?? null,
              lng: loc.lng ?? null,
            }))
        : fallbackAll;

    const q = trimmedValue.toLowerCase();
    if (!q) return presetList.slice(0, 10);
    const matches = presetList.filter((h) => h.label.toLowerCase().includes(q));
    return matches;
  }, [savedLocations, trimmedValue]);

  const exactMatchExists = useMemo(() => {
    if (!trimmedValue) return true;
    const lower = trimmedValue.toLowerCase();
    return (
      savedLocations.some((s) => s.name.trim().toLowerCase() === lower) ||
      UAE_HUBS.some((h) => h.label.trim().toLowerCase() === lower) ||
      OMAN_PORT_HUBS.some((h) => h.label.trim().toLowerCase() === lower)
    );
  }, [savedLocations, trimmedValue]);

  const showClear = value.length > 0;
  const showStatusIcon = hasError || showValid;

  const dropdownVariants = makePopoverVariants(reduced);
  const listVariants = makeStaggerListVariants(reduced, 0.035);
  const itemVariants = {
    hidden: reduced ? { opacity: 1 } : { opacity: 0, x: -6 * rtlDir(isRtl) },
    visible: {
      opacity: 1,
      x: 0,
      transition: { duration: reduced ? 0 : BOOKING_TIMING.fast, ease: EASE_OUT },
    },
  };

  return (
    <div ref={containerRef} className="relative">
      {/* Lift + Border-Glow container on focus */}
      <motion.div
        animate={
          reduced
            ? undefined
            : {
                y: focused ? -2 : 0,
              }
        }
        transition={{ duration: 0.2, ease: EASE_OUT }}
        className={`relative rounded-md border bg-white transition-shadow duration-200 ${
          hasError
            ? 'border-rose-500 shadow-[0_6px_18px_-10px_rgba(244,63,94,0.45),0_0_0_3px_rgba(244,63,94,0.14)]'
            : focused
            ? 'border-[#D6A83E] shadow-[0_8px_22px_-10px_rgba(214,168,62,0.55),0_0_0_3px_rgba(214,168,62,0.16)]'
            : showValid
            ? 'border-emerald-500'
            : 'border-slate-300'
        }`}
      >
        <MapPin
          className={`w-4 h-4 absolute top-4 pointer-events-none transition-colors ${
            hasError
              ? 'text-rose-500'
              : focused
              ? 'text-[#D6A83E]'
              : showValid
              ? 'text-emerald-600'
              : 'text-slate-400'
          } ${isRtl ? 'right-3' : 'left-3'}`}
        />

        {/* Compact Top Field Label (always clear above placeholder & typed value) */}
        <label
          className={`pointer-events-none absolute top-1.5 text-[10px] font-semibold leading-none ${
            hasError
              ? 'text-rose-700'
              : focused
              ? 'text-[#10243A]'
              : 'text-slate-500'
          } ${isRtl ? 'right-9' : 'left-9'}`}
        >
          {label}
        </label>

        {/* Cross-fade text input on swap */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.input
            ref={inputRef}
            key={swapKey}
            type="text"
            required={required}
            value={value}
            aria-invalid={hasError || undefined}
            placeholder={placeholder}
            onFocus={() => {
              setFocused(true);
              setOpen(true);
            }}
            onBlur={() => {
              setFocused(false);
              onBlurField?.();
            }}
            onChange={(e) => {
              onChangeText(e.target.value);
              setOpen(true);
            }}
            initial={reduced ? { opacity: 1 } : { opacity: 0.45 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0.45 }}
            transition={{ duration: 0.18 }}
            className={`w-full min-h-[52px] pt-5 pb-1.5 text-sm text-[#10243A] placeholder:text-slate-400 bg-transparent focus:outline-none ${
              isRtl
                ? `pr-9 ${showClear && showStatusIcon ? 'pl-14' : showClear || showStatusIcon ? 'pl-10' : 'pl-3'}`
                : `pl-9 ${showClear && showStatusIcon ? 'pr-14' : showClear || showStatusIcon ? 'pr-10' : 'pr-3'}`
            }`}
          />
        </AnimatePresence>

        {showClear && (
          <button
            type="button"
            aria-label={isRtl ? 'مسح الموقع' : 'Clear location'}
            title={isRtl ? 'مسح' : 'Clear'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onClearField();
              setOpen(true);
              inputRef.current?.focus();
            }}
            className={`absolute top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-[#10243A] hover:bg-slate-100 transition-colors cursor-pointer ${
              isRtl
                ? showStatusIcon
                  ? 'left-8'
                  : 'left-2'
                : showStatusIcon
                ? 'right-8'
                : 'right-2'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {showStatusIcon && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 ${
              isRtl ? 'left-3' : 'right-3'
            }`}
          >
            {hasError ? (
              <AlertCircle className="w-4 h-4 text-rose-500" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            )}
          </span>
        )}
      </motion.div>

      {hasError && (
        <p role="alert" className="mt-1.5 text-xs text-rose-600 flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      )}

      {/* Suggestions Dropdown (Keep typed + Google Places + Saved Locations + Hubs/Ports) */}
      <AnimatePresence>
        {open &&
          (extraSuggestions.length > 0 ||
            savedCustom.length > 0 ||
            combinedPresets.length > 0 ||
            (trimmedValue.length >= 3 && !exactMatchExists)) && (
            <motion.ul
              variants={dropdownVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              style={{ transformOrigin: isRtl ? 'top right' : 'top left' }}
              className="absolute z-30 mt-1.5 w-full bg-white border border-slate-200 rounded-lg shadow-xl max-h-60 overflow-auto py-1"
            >
              <motion.div variants={listVariants} initial="hidden" animate="visible">
                {trimmedValue.length >= 3 && !exactMatchExists && (
                  <motion.li key="keep-typed" variants={itemVariants}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onChangeText(trimmedValue);
                        setOpen(false);
                        setFocused(false);
                        onBlurField?.();
                      }}
                      className="w-full min-h-[40px] text-left px-3 py-2 text-xs font-semibold text-[#10243A] bg-[#F8FAFC] hover:bg-[#F2F5F8] border-b border-slate-100 flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#D6A83E] shrink-0" />
                      <span className="truncate">
                        {isRtl
                          ? `استخدام الموقع: "${trimmedValue}"`
                          : `Keep typed location: "${trimmedValue}"`}
                      </span>
                    </button>
                  </motion.li>
                )}

                {extraSuggestions.map((s, idx) => (
                  <motion.li key={`gp-${idx}`} variants={itemVariants}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onSelectExtra?.(s);
                        setOpen(false);
                        setFocused(false);
                      }}
                      className="w-full min-h-[40px] text-left px-3 py-2 text-xs text-slate-700 hover:bg-[#F2F5F8] flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#D6A83E] shrink-0" />
                      <span className="truncate">{s.placePrediction?.text.text}</span>
                    </button>
                  </motion.li>
                ))}

                {savedCustom.length > 0 && (
                  <li className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {isRtl ? 'المواقع المحفوظة' : 'Saved Locations'}
                  </li>
                )}
                {savedCustom.map((loc) => (
                  <motion.li key={`custom-${loc.id}-${loc.name}`} variants={itemVariants}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onSelectPreset({
                          label: loc.name,
                          lat: loc.lat ?? null,
                          lng: loc.lng ?? null,
                        });
                        setOpen(false);
                        setFocused(false);
                      }}
                      className="w-full min-h-[40px] text-left px-3 py-2 text-xs text-slate-700 hover:bg-[#F2F5F8] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Bookmark className="w-3.5 h-3.5 text-[#D6A83E] shrink-0" />
                        <span className="truncate font-medium">{loc.name}</span>
                      </span>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {isRtl ? 'محفوظ' : 'Saved'}
                      </span>
                    </button>
                  </motion.li>
                ))}

                {combinedPresets.length > 0 && (
                  <li className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {isRtl ? 'مناطق وموانئ الإمارات وعُمان' : 'UAE Hubs & Oman Ports'}
                  </li>
                )}
                {combinedPresets.map((hub) => (
                  <motion.li key={hub.label} variants={itemVariants}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onSelectPreset(hub);
                        setOpen(false);
                        setFocused(false);
                      }}
                      className="w-full min-h-[40px] text-left px-3 py-2 text-xs text-slate-700 hover:bg-[#F2F5F8] flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#10243A]/60 shrink-0" />
                      <span className="truncate">{hub.label}</span>
                    </button>
                  </motion.li>
                ))}
              </motion.div>
            </motion.ul>
          )}
      </AnimatePresence>
    </div>
  );
}

function GooglePlacesLocationWrapper({
  label,
  value,
  placeholder,
  isRtl,
  swapKey,
  error = null,
  isValid = false,
  onBlurField,
  onSelect,
}: {
  label: string;
  value: string;
  placeholder: string;
  isRtl: boolean;
  swapKey: number;
  error?: string | null;
  isValid?: boolean;
  onBlurField?: () => void;
  onSelect: (text: string, lat: number | null, lng: number | null) => void;
}) {
  const { suggestions, resetSession } = useAutocompleteSuggestions(value);

  const handlePickGoogle = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
    if (!suggestion.placePrediction) return;
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['formattedAddress', 'displayName', 'location'],
      });
      const text =
        place.formattedAddress ||
        place.displayName ||
        suggestion.placePrediction.text.text;
      const lat = place.location ? place.location.lat() : null;
      const lng = place.location ? place.location.lng() : null;
      resetSession();
      onSelect(text, lat, lng);
      onBlurField?.();
    } catch (err) {
      console.error('Place fetchFields error:', err);
    }
  };

  return (
    <AnimatedLocationInput
      label={label}
      value={value}
      placeholder={placeholder}
      isRtl={isRtl}
      swapKey={swapKey}
      error={error}
      isValid={isValid}
      onBlurField={onBlurField}
      onChangeText={(txt) => onSelect(txt, null, null)}
      onClearField={() => {
        resetSession();
        onSelect('', null, null);
      }}
      onSelectPreset={(hub) => {
        resetSession();
        onSelect(hub.label, hub.lat, hub.lng);
        onBlurField?.();
      }}
      extraSuggestions={suggestions}
      onSelectExtra={(s) => void handlePickGoogle(s)}
    />
  );
}

function RouteLayer({
  pickupLat,
  pickupLng,
  deliveryLat,
  deliveryLng,
  onRouteComputed,
}: {
  pickupLat: number | null;
  pickupLng: number | null;
  deliveryLat: number | null;
  deliveryLng: number | null;
  onRouteComputed: (distanceKm: number | null, durationMin: number | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const callbackRef = useRef(onRouteComputed);
  callbackRef.current = onRouteComputed;

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (
      !map ||
      !routesLib ||
      pickupLat === null ||
      pickupLng === null ||
      deliveryLat === null ||
      deliveryLng === null
    ) {
      return;
    }

    let cancelled = false;
    const request: google.maps.routes.ComputeRoutesRequest = {
      origin: { lat: pickupLat, lng: pickupLng },
      destination: { lat: deliveryLat, lng: deliveryLng },
      travelMode: routesLib.TravelMode.DRIVING,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    (routesLib.Route as any)
      .computeRoutes(request)
      .then(({ routes }: { routes: any[] }) => {
        if (cancelled) return;
        const primary = routes?.[0];
        if (!primary) {
          callbackRef.current(null, null);
          return;
        }

        if (typeof primary.createPolylines === 'function') {
          const lines: google.maps.Polyline[] = primary.createPolylines();
          lines.forEach((line) => {
            line.setOptions({ strokeColor: '#10243A', strokeWeight: 5 });
            line.setMap(map);
          });
          polylinesRef.current = lines;
        }

        if (primary.viewport) {
          map.fitBounds(primary.viewport);
        }

        const km = primary.distanceMeters
          ? Number((primary.distanceMeters / 1000).toFixed(1))
          : null;
        const mins = primary.durationMillis
          ? Math.round(primary.durationMillis / 60000)
          : null;
        callbackRef.current(km, mins);
      })
      .catch((err: unknown) => {
        console.error('Routes computeRoutes error:', err);
        if (String(err).includes('RESOURCE_EXHAUSTED') || String(err).includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        callbackRef.current(null, null);
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, routesLib, pickupLat, pickupLng, deliveryLat, deliveryLng]);

  return null;
}

export function MapsRoutePicker({
  value,
  onChange,
  isRtl = false,
  labels,
  pickupError = null,
  deliveryError = null,
  pickupValid = false,
  deliveryValid = false,
  showQuickPicks = true,
  onPickupBlur,
  onDeliveryBlur,
}: {
  value: RouteSelection;
  onChange: React.Dispatch<React.SetStateAction<RouteSelection>> | ((next: RouteSelection) => void);
  isRtl?: boolean;
  labels?: {
    pickup?: string;
    delivery?: string;
    swap?: string;
  };
  pickupError?: string | null;
  deliveryError?: string | null;
  pickupValid?: boolean;
  deliveryValid?: boolean;
  showQuickPicks?: boolean;
  onPickupBlur?: () => void;
  onDeliveryBlur?: () => void;
}) {
  const reduced = Boolean(useReducedMotion());
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [swapCount, setSwapCount] = useState(0);

  const pickupLabel =
    labels?.pickup || (isRtl ? 'موقع التحميل *' : 'Pickup Location *');
  const deliveryLabel =
    labels?.delivery || (isRtl ? 'موقع التسليم *' : 'Delivery Location *');
  const swapLabel = labels?.swap || (isRtl ? 'تبديل المواقع' : 'Swap locations');
  const pickupPlaceholder = isRtl ? 'أدخل موقع التحميل' : 'Enter pickup location';
  const deliveryPlaceholder = isRtl ? 'أدخل موقع التسليم' : 'Enter delivery location';

  const computeWithFallback = (
    pLat: number | null,
    pLng: number | null,
    dLat: number | null,
    dLng: number | null
  ) => {
    const est = estimateCorridorDistance(pLat, pLng, dLat, dLng);
    return {
      estimatedDistanceKm: est ? est.km : null,
      estimatedDurationMin: est ? est.mins : null,
    };
  };

  const handlePickup = (text: string, lat: number | null, lng: number | null) => {
    const cur = valueRef.current;
    const est = computeWithFallback(lat, lng, cur.deliveryLat, cur.deliveryLng);
    onChangeRef.current({
      ...cur,
      pickupLocation: text,
      pickupLat: lat,
      pickupLng: lng,
      estimatedDistanceKm: est.estimatedDistanceKm,
      estimatedDurationMin: est.estimatedDurationMin,
      routeSource: 'manual',
    });
  };

  const handleDelivery = (text: string, lat: number | null, lng: number | null) => {
    const cur = valueRef.current;
    const est = computeWithFallback(cur.pickupLat, cur.pickupLng, lat, lng);
    onChangeRef.current({
      ...cur,
      deliveryLocation: text,
      deliveryLat: lat,
      deliveryLng: lng,
      estimatedDistanceKm: est.estimatedDistanceKm,
      estimatedDurationMin: est.estimatedDurationMin,
      routeSource: 'manual',
    });
  };

  const handleSwap = () => {
    const cur = valueRef.current;
    setSwapCount((c) => c + 1);
    const est = computeWithFallback(
      cur.deliveryLat,
      cur.deliveryLng,
      cur.pickupLat,
      cur.pickupLng
    );
    onChangeRef.current({
      pickupLocation: cur.deliveryLocation,
      pickupLat: cur.deliveryLat,
      pickupLng: cur.deliveryLng,
      deliveryLocation: cur.pickupLocation,
      deliveryLat: cur.pickupLat,
      deliveryLng: cur.pickupLng,
      estimatedDistanceKm: cur.estimatedDistanceKm ?? est.estimatedDistanceKm,
      estimatedDurationMin: cur.estimatedDurationMin ?? est.estimatedDurationMin,
      routeSource: cur.routeSource,
    });
  };

  const handleRouteComputed = useCallback(
    (distanceKm: number | null, durationMin: number | null) => {
      const cur = valueRef.current;
      const fallback = estimateCorridorDistance(
        cur.pickupLat,
        cur.pickupLng,
        cur.deliveryLat,
        cur.deliveryLng
      );
      onChangeRef.current({
        ...cur,
        estimatedDistanceKm: distanceKm ?? fallback?.km ?? null,
        estimatedDurationMin: durationMin ?? fallback?.mins ?? null,
        routeSource: distanceKm !== null ? 'google-routes' : 'manual',
      });
    },
    []
  );

  const pickupPos =
    value.pickupLat !== null && value.pickupLng !== null
      ? { lat: value.pickupLat, lng: value.pickupLng }
      : null;
  const deliveryPos =
    value.deliveryLat !== null && value.deliveryLng !== null
      ? { lat: value.deliveryLat, lng: value.deliveryLng }
      : null;

  const swapButton = (
    <div className="flex items-center justify-center md:self-center">
      <motion.button
        type="button"
        onClick={handleSwap}
        title={swapLabel}
        aria-label={swapLabel}
        animate={reduced ? undefined : { rotate: swapCount * (isRtl ? -180 : 180) }}
        transition={{ duration: 0.35, ease: EASE_OUT }}
        whileTap={reduced ? undefined : { scale: 0.92 }}
        className="w-11 h-11 rounded-full border border-slate-300 bg-[#F2F5F8] hover:border-[#D6A83E] hover:bg-white text-[#10243A] flex items-center justify-center shadow-xs transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D6A83E]"
      >
        <ArrowLeftRight className="w-4 h-4" />
      </motion.button>
    </div>
  );

  const quickPicksRow = showQuickPicks ? (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold text-slate-500">
          {isRtl ? 'اختصار التحميل:' : 'Quick pickup:'}
        </span>
        {UAE_HUBS.slice(0, 4).map((hub) => (
          <button
            key={`qp-p-${hub.label}`}
            type="button"
            onClick={() => {
              handlePickup(hub.label, hub.lat, hub.lng);
              onPickupBlur?.();
            }}
            className={`px-2 py-0.5 rounded border cursor-pointer transition-colors ${
              value.pickupLocation === hub.label
                ? 'bg-[#10243A] text-[#D6A83E] border-[#10243A]'
                : 'bg-[#F2F5F8] text-slate-700 border-slate-200 hover:border-[#D6A83E]'
            }`}
          >
            {hub.label.split(',')[0].split(' (')[0]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold text-slate-500">
          {isRtl ? 'اختصار التسليم:' : 'Quick delivery:'}
        </span>
        {[...OMAN_PORT_HUBS.slice(0, 2), UAE_HUBS[3], UAE_HUBS[0]].map((hub) => (
          <button
            key={`qp-d-${hub.label}`}
            type="button"
            onClick={() => {
              handleDelivery(hub.label, hub.lat, hub.lng);
              onDeliveryBlur?.();
            }}
            className={`px-2 py-0.5 rounded border cursor-pointer transition-colors ${
              value.deliveryLocation === hub.label
                ? 'bg-[#10243A] text-[#D6A83E] border-[#10243A]'
                : 'bg-[#F2F5F8] text-slate-700 border-slate-200 hover:border-[#D6A83E]'
            }`}
          >
            {hub.label.split(',')[0].split(' (')[0]}
          </button>
        ))}
      </div>
    </div>
  ) : null;

  if (!MAPS_API_KEY) {
    return (
      <div className="space-y-3.5">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-start">
          <AnimatedLocationInput
            label={pickupLabel}
            value={value.pickupLocation}
            placeholder={pickupPlaceholder}
            isRtl={isRtl}
            swapKey={swapCount}
            error={pickupError}
            isValid={pickupValid}
            onBlurField={onPickupBlur}
            onChangeText={(txt) => handlePickup(txt, null, null)}
            onClearField={() => handlePickup('', null, null)}
            onSelectPreset={(hub) => {
              handlePickup(hub.label, hub.lat, hub.lng);
              onPickupBlur?.();
            }}
          />

          {swapButton}

          <AnimatedLocationInput
            label={deliveryLabel}
            value={value.deliveryLocation}
            placeholder={deliveryPlaceholder}
            isRtl={isRtl}
            swapKey={swapCount}
            error={deliveryError}
            isValid={deliveryValid}
            onBlurField={onDeliveryBlur}
            onChangeText={(txt) => handleDelivery(txt, null, null)}
            onClearField={() => handleDelivery('', null, null)}
            onSelectPreset={(hub) => {
              handleDelivery(hub.label, hub.lat, hub.lng);
              onDeliveryBlur?.();
            }}
          />
        </div>

        {quickPicksRow}

        <AnimatePresence>
          <AnimatedRouteLine
            pickup={value.pickupLocation}
            delivery={value.deliveryLocation}
            distanceKm={value.estimatedDistanceKm}
            durationMin={value.estimatedDurationMin}
            isRtl={isRtl}
          />
        </AnimatePresence>
      </div>
    );
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} language={isRtl ? 'ar' : 'en'} region="AE">
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-start">
          <GooglePlacesLocationWrapper
            label={pickupLabel}
            value={value.pickupLocation}
            placeholder={pickupPlaceholder}
            isRtl={isRtl}
            swapKey={swapCount}
            error={pickupError}
            isValid={pickupValid}
            onBlurField={onPickupBlur}
            onSelect={handlePickup}
          />

          {swapButton}

          <GooglePlacesLocationWrapper
            label={deliveryLabel}
            value={value.deliveryLocation}
            placeholder={deliveryPlaceholder}
            isRtl={isRtl}
            swapKey={swapCount}
            error={deliveryError}
            isValid={deliveryValid}
            onBlurField={onDeliveryBlur}
            onSelect={handleDelivery}
          />
        </div>

        {quickPicksRow}

        <AnimatePresence>
          <AnimatedRouteLine
            pickup={value.pickupLocation}
            delivery={value.deliveryLocation}
            distanceKm={value.estimatedDistanceKm}
            durationMin={value.estimatedDurationMin}
            isRtl={isRtl}
          />
        </AnimatePresence>

        <div className="border border-slate-200 rounded-lg overflow-hidden bg-[#F2F5F8]">
          <div className="h-[300px] w-full">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={{ lat: 24.95, lng: 55.15 }}
              defaultZoom={8}
              gestureHandling="greedy"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              {pickupPos && (
                <AdvancedMarker position={pickupPos} title="Pickup Location">
                  <Pin background="#10243A" borderColor="#D6A83E" glyphColor="#D6A83E" />
                </AdvancedMarker>
              )}
              {deliveryPos && (
                <AdvancedMarker position={deliveryPos} title="Delivery Location">
                  <Pin background="#D6A83E" borderColor="#10243A" glyphColor="#10243A" />
                </AdvancedMarker>
              )}
              <RouteLayer
                pickupLat={value.pickupLat}
                pickupLng={value.pickupLng}
                deliveryLat={value.deliveryLat}
                deliveryLng={value.deliveryLng}
                onRouteComputed={handleRouteComputed}
              />
            </GoogleMap>
          </div>

          <div className="px-4 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#10243A]">
              <Navigation className="w-3.5 h-3.5 text-[#D6A83E]" />
              {value.routeSource === 'google-routes' && value.estimatedDistanceKm !== null
                ? `Google Maps Route: ${value.estimatedDistanceKm} km · Est. ${value.estimatedDurationMin} mins driving`
                : 'Select both pickup and delivery locations from suggestions to compute route distance.'}
            </span>
            <span className="text-slate-400">UAE & Oman Port Corridor Routing</span>
          </div>
        </div>
      </div>
    </APIProvider>
  );
}
