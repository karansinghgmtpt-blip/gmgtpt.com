import React, { useCallback, useEffect, useState } from 'react';
import { Camera, CheckCircle2, LogOut, MapPin, Truck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { TripRecord } from '../types';

const TRIP_FLOW: TripRecord['status'][] = [
  'Assigned',
  'Reached Pickup',
  'Loaded',
  'In Transit',
  'Delivered',
];

export function DriverDashboard({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, token, logout, apiFetch } = useAuth();
  const [driverName, setDriverName] = useState('');
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [podNotesByTrip, setPodNotesByTrip] = useState<Record<number, string>>({});
  const [podFileByTrip, setPodFileByTrip] = useState<Record<number, File | null>>({});
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTrips = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/driver/trips');
      if (res.ok) {
        const data = await res.json();
        setDriverName(data.driver?.fullName || user?.name || 'Driver');
        setTrips(data.trips || []);
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, user?.name]);

  useEffect(() => {
    if (!user || user.role !== 'driver') {
      onNavigate('/login');
      return;
    }
    void loadTrips();
  }, [user, loadTrips, onNavigate]);

  const updateStatus = async (tripId: number, status: TripRecord['status']) => {
    setError(null);
    setUpdatingId(tripId);
    try {
      const formData = new FormData();
      formData.append('status', status);
      if (podNotesByTrip[tripId]) {
        formData.append('podNotes', podNotesByTrip[tripId]);
      }
      if (podFileByTrip[tripId]) {
        formData.append('podPhoto', podFileByTrip[tripId]!);
      }
      const res = await apiFetch(`/api/driver/trips/${tripId}/status`, {
        method: 'PATCH',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update trip.');
      await loadTrips();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const viewPod = async (filename: string) => {
    const res = await fetch(`/api/uploads/pod/${encodeURIComponent(filename)}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  if (!user || user.role !== 'driver') return null;

  return (
    <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)] py-8">
      <div className="max-w-4xl mx-auto px-4 space-y-6">
        <div className="bg-[#10243A] text-white rounded-lg p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
              Driver Operations Portal
            </p>
            <h1 className="font-display font-bold text-2xl mt-0.5">{driverName}</h1>
            <p className="text-xs text-slate-300 mt-1">
              Assigned Trips & Proof of Delivery Submissions
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void logout();
              onNavigate('/');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-xs font-semibold rounded-md cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
            {error}
          </div>
        )}

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-sm text-slate-500">
            Loading assigned trips...
          </div>
        ) : trips.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-2">
            <Truck className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-[#10243A]">No trips currently assigned</p>
            <p className="text-xs text-slate-500">
              New assignments from dispatch will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {trips.map((trip) => {
              const currentIdx = TRIP_FLOW.indexOf(trip.status);
              const nextStatus =
                currentIdx >= 0 && currentIdx < TRIP_FLOW.length - 1
                  ? TRIP_FLOW[currentIdx + 1]
                  : null;

              return (
                <div
                  key={trip.id}
                  className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
                    <div>
                      <span className="font-mono font-bold text-base text-[#10243A]">
                        {trip.tripRef}
                      </span>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Scheduled: <span className="font-mono">{trip.scheduledDate}</span> · Customer:{' '}
                        {trip.customerName}
                      </p>
                    </div>
                    <span className="text-xs font-semibold px-3 py-1 rounded bg-[#F2F5F8] text-[#10243A] border border-slate-200">
                      {trip.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="p-3.5 bg-[#F2F5F8] rounded-md space-y-1">
                      <p className="font-semibold text-[#10243A] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#D6A83E]" />
                        Pickup Location
                      </p>
                      <p className="text-slate-700">{trip.pickupLocation}</p>
                    </div>
                    <div className="p-3.5 bg-[#F2F5F8] rounded-md space-y-1">
                      <p className="font-semibold text-[#10243A] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                        Delivery Location
                      </p>
                      <p className="text-slate-700">{trip.deliveryLocation}</p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 flex flex-wrap gap-4">
                    <span>
                      <strong>Container Size:</strong> {trip.containerSize}
                    </span>
                    {trip.containerNumber && (
                      <span>
                        <strong>Container No:</strong>{' '}
                        <span className="font-mono">{trip.containerNumber}</span>
                      </span>
                    )}
                  </div>

                  {/* Stepper */}
                  <div className="grid grid-cols-5 gap-1.5">
                    {TRIP_FLOW.map((step, i) => {
                      const done = i <= currentIdx;
                      return (
                        <button
                          key={step}
                          type="button"
                          disabled={updatingId === trip.id}
                          onClick={() => void updateStatus(trip.id, step)}
                          className={`py-2 px-1 text-[11px] font-semibold rounded border text-center cursor-pointer ${
                            done
                              ? 'bg-[#10243A] text-white border-[#10243A]'
                              : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          {step}
                        </button>
                      );
                    })}
                  </div>

                  {/* Proof of Delivery upload & notes */}
                  <div className="border-t border-slate-200 pt-4 space-y-3">
                    <p className="text-xs font-semibold text-[#10243A]">
                      Delivery Proof & Milestone Update
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="flex items-center gap-2 px-3 py-2.5 border border-dashed border-slate-300 rounded-md bg-[#F2F5F8] cursor-pointer text-xs text-slate-700">
                        <Camera className="w-4 h-4 text-[#10243A]" />
                        <span>
                          {podFileByTrip[trip.id]?.name ||
                            (trip.podPhotoPath ? 'Replace POD photo' : 'Upload delivery photo')}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) =>
                            setPodFileByTrip((prev) => ({
                              ...prev,
                              [trip.id]: e.target.files?.[0] || null,
                            }))
                          }
                          className="hidden"
                        />
                      </label>
                      <input
                        type="text"
                        value={podNotesByTrip[trip.id] ?? trip.podNotes ?? ''}
                        onChange={(e) =>
                          setPodNotesByTrip((prev) => ({ ...prev, [trip.id]: e.target.value }))
                        }
                        placeholder="Receiver name / POD remarks..."
                        className="px-3 py-2 text-xs border border-slate-300 rounded-md"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      {trip.podPhotoPath ? (
                        <button
                          type="button"
                          onClick={() => void viewPod(trip.podPhotoPath!)}
                          className="text-xs font-semibold text-emerald-700 underline cursor-pointer"
                        >
                          View Uploaded POD Photo
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">No POD photo uploaded yet</span>
                      )}

                      {nextStatus ? (
                        <button
                          type="button"
                          disabled={updatingId === trip.id}
                          onClick={() => void updateStatus(trip.id, nextStatus)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#D6A83E] text-[#10243A] text-xs font-semibold rounded-md hover:bg-[#e3b74d] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {updatingId === trip.id
                            ? 'Updating...'
                            : `Advance to: ${nextStatus}`}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={updatingId === trip.id}
                          onClick={() => void updateStatus(trip.id, 'Delivered')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-md cursor-pointer"
                        >
                          Submit / Update POD
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
