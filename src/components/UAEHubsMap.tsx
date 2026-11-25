import React, { useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { UAE_HUBS } from './MapsRoutePicker';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

function HubMarker({
  hub,
  isSelected,
  onSelect,
  onClose,
}: {
  hub: { label: string; lat: number; lng: number };
  isSelected: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker ref={markerRef} position={{ lat: hub.lat, lng: hub.lng }} onClick={onSelect}>
        <Pin background="#10243A" borderColor="#D6A83E" glyphColor="#D6A83E" />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onClose}>
          <div className="p-1 text-xs text-[#10243A] max-w-[200px]">
            <p className="font-semibold">{hub.label}</p>
            <p className="text-slate-600 mt-1">
              GMG TRANSPORT LLC active container & flatbed corridor.
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function UAEHubsMap({ heightClass = 'h-[420px]' }: { heightClass?: string }) {
  const [selectedHub, setSelectedHub] = useState<string | null>(UAE_HUBS[0].label);

  if (!MAPS_API_KEY) {
    return (
      <div
        className={`${heightClass} w-full rounded-lg border border-slate-200 bg-[#F2F5F8] flex flex-col items-center justify-center p-8 text-center`}
      >
        <p className="font-display font-semibold text-[#10243A] text-base">
          UAE Inter-Emirate Logistics Corridor Network
        </p>
        <p className="text-sm text-slate-600 mt-2 max-w-md">
          Interactive map pins cover Jebel Ali, Dubai Industrial City, Al Quoz, KIZAD, Mussafah,
          Sharjah, Ajman, Ras Al Khaimah, Fujairah, and Umm Al Quwain.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en" region="AE">
      <div className={`${heightClass} w-full rounded-lg overflow-hidden border border-slate-200`}>
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={{ lat: 24.95, lng: 55.35 }}
          defaultZoom={8}
          gestureHandling="greedy"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          {UAE_HUBS.map((hub) => (
            <HubMarker
              key={hub.label}
              hub={hub}
              isSelected={selectedHub === hub.label}
              onSelect={() => setSelectedHub(hub.label)}
              onClose={() => setSelectedHub(null)}
            />
          ))}
        </GoogleMap>
      </div>
    </APIProvider>
  );
}
