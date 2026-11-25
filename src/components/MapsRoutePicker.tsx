/// <reference types="google.maps" />
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation } from 'lucide-react';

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

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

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
      includedRegionCodes: ['ae'],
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

function PlacesSearchField({
  label,
  value,
  placeholder,
  onSelect,
}: {
  label: string;
  value: string;
  placeholder: string;
  onSelect: (text: string, lat: number | null, lng: number | null) => void;
}) {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const { suggestions, resetSession } = useAutocompleteSuggestions(open ? query : '');

  useEffect(() => {
    setQuery(value);
  }, [value]);

  const handlePickSuggestion = async (suggestion: google.maps.places.AutocompleteSuggestion) => {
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
      setQuery(text);
      setOpen(false);
      resetSession();
      onSelect(text, lat, lng);
    } catch (err) {
      console.error('Place fetchFields error:', err);
    }
  };

  return (
    <div className="relative">
      <label className="block text-xs font-semibold text-[#10243A] mb-1.5">{label}</label>
      <div className="relative">
        <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
        <input
          type="text"
          value={query}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            onSelect(e.target.value, null, null);
          }}
          className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#D6A83E] bg-white"
        />
      </div>

      {open && suggestions.length > 0 && (
        <ul className="absolute z-30 mt-1 w-full bg-white border border-slate-200 rounded-md shadow-lg max-h-52 overflow-auto">
          {suggestions.map((s, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => void handlePickSuggestion(s)}
                className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-[#F2F5F8] transition-colors"
              >
                {s.placePrediction?.text.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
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
}: {
  value: RouteSelection;
  onChange: React.Dispatch<React.SetStateAction<RouteSelection>> | ((next: RouteSelection) => void);
}) {
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const handlePickup = (text: string, lat: number | null, lng: number | null) => {
    onChangeRef.current({
      ...valueRef.current,
      pickupLocation: text,
      pickupLat: lat,
      pickupLng: lng,
      estimatedDistanceKm: null,
      estimatedDurationMin: null,
      routeSource: 'manual',
    });
  };

  const handleDelivery = (text: string, lat: number | null, lng: number | null) => {
    onChangeRef.current({
      ...valueRef.current,
      deliveryLocation: text,
      deliveryLat: lat,
      deliveryLng: lng,
      estimatedDistanceKm: null,
      estimatedDurationMin: null,
      routeSource: 'manual',
    });
  };

  const handleRouteComputed = useCallback(
    (distanceKm: number | null, durationMin: number | null) => {
      onChangeRef.current({
        ...valueRef.current,
        estimatedDistanceKm: distanceKm,
        estimatedDurationMin: durationMin,
        routeSource: distanceKm !== null ? 'google-routes' : 'manual',
      });
    },
    []
  );

  const applyHubPreset = (target: 'pickup' | 'delivery', hubIndex: string) => {
    const hub = UAE_HUBS[Number(hubIndex)];
    if (!hub) return;
    if (target === 'pickup') {
      handlePickup(hub.label, hub.lat, hub.lng);
    } else {
      handleDelivery(hub.label, hub.lat, hub.lng);
    }
  };

  const pickupPos =
    value.pickupLat !== null && value.pickupLng !== null
      ? { lat: value.pickupLat, lng: value.pickupLng }
      : null;
  const deliveryPos =
    value.deliveryLat !== null && value.deliveryLng !== null
      ? { lat: value.deliveryLat, lng: value.deliveryLng }
      : null;

  if (!MAPS_API_KEY) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
              Pickup Location (UAE) *
            </label>
            <input
              type="text"
              required
              value={value.pickupLocation}
              onChange={(e) => handlePickup(e.target.value, null, null)}
              placeholder="e.g. Jebel Ali Port Gate 7, Dubai"
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#D6A83E] bg-white"
            />
            <select
              onChange={(e) => applyHubPreset('pickup', e.target.value)}
              defaultValue=""
              className="mt-1.5 w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-[#F2F5F8] text-slate-700"
            >
              <option value="" disabled>
                Quick-fill UAE logistics hub...
              </option>
              {UAE_HUBS.map((h, i) => (
                <option key={h.label} value={i}>
                  {h.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#10243A] mb-1.5">
              Delivery Location (UAE) *
            </label>
            <input
              type="text"
              required
              value={value.deliveryLocation}
              onChange={(e) => handleDelivery(e.target.value, null, null)}
              placeholder="e.g. KIZAD Industrial Zone, Abu Dhabi"
              className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#D6A83E] bg-white"
            />
            <select
              onChange={(e) => applyHubPreset('delivery', e.target.value)}
              defaultValue=""
              className="mt-1.5 w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-[#F2F5F8] text-slate-700"
            >
              <option value="" disabled>
                Quick-fill UAE logistics hub...
              </option>
              {UAE_HUBS.map((h, i) => (
                <option key={h.label} value={i}>
                  {h.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          Interactive Google Maps route preview will activate automatically once `VITE_GOOGLE_MAPS_API_KEY` is loaded in the environment.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en" region="AE">
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <PlacesSearchField
              label="Pickup Location (UAE) *"
              value={value.pickupLocation}
              placeholder="Search port, terminal, or warehouse..."
              onSelect={handlePickup}
            />
            <select
              onChange={(e) => applyHubPreset('pickup', e.target.value)}
              defaultValue=""
              className="mt-1.5 w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-[#F2F5F8] text-slate-700"
            >
              <option value="" disabled>
                Quick-select UAE logistics hub...
              </option>
              {UAE_HUBS.map((h, i) => (
                <option key={h.label} value={i}>
                  {h.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <PlacesSearchField
              label="Delivery Location (UAE) *"
              value={value.deliveryLocation}
              placeholder="Search delivery destination in UAE..."
              onSelect={handleDelivery}
            />
            <select
              onChange={(e) => applyHubPreset('delivery', e.target.value)}
              defaultValue=""
              className="mt-1.5 w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-[#F2F5F8] text-slate-700"
            >
              <option value="" disabled>
                Quick-select UAE logistics hub...
              </option>
              {UAE_HUBS.map((h, i) => (
                <option key={h.label} value={i}>
                  {h.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg overflow-hidden bg-[#F2F5F8]">
          <div className="h-[320px] w-full">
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
                : 'Select both pickup and delivery locations from suggestions or UAE hub presets to calculate route distance.'}
            </span>
            <span className="text-slate-400">UAE Regional Routing</span>
          </div>
        </div>
      </div>
    </APIProvider>
  );
}
