import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  LogOut,
  MapPin,
  Phone,
  Truck,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { safeParseJson } from '../lib/http';
import { displayLocationName } from '../lib/quoteValidation';
import { ForbiddenPage } from './ForbiddenPage';
import { LetterAssemblyLoader } from '../components/LetterAssemblyLoader';
import { DriverAvatar, clearDriverAvatarCache } from '../components/DriverAvatar';
import { DriverPhotoUploader } from '../components/DriverPhotoUploader';
import type { DriverProfileRecord, TripRecord } from '../types';

const TRIP_FLOW: TripRecord['status'][] = [
  'Assigned',
  'Reached Pickup',
  'Loaded',
  'In Transit',
  'Delivered',
];

export function DriverDashboard({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user, token, loading: authLoading, logout, apiFetch, setSession, updateUserState } =
    useAuth();
  const [driverName, setDriverName] = useState('');
  const [driverStatus, setDriverStatus] = useState('Available');
  const [driverPhotoUrl, setDriverPhotoUrl] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [driverProfile, setDriverProfile] = useState<DriverProfileRecord | null>(null);
  const [trips, setTrips] = useState<TripRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'trips' | 'profile' | 'security'>('trips');

  const [podNotesByTrip, setPodNotesByTrip] = useState<Record<number, string>>({});
  const [podFileByTrip, setPodFileByTrip] = useState<Record<number, File | null>>({});
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Driver Profile edit state
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editLicense, setEditLicense] = useState('');
  const [editVehicleType, setEditVehicleType] = useState('40ft Container Truck');
  const [editVehicleNumber, setEditVehicleNumber] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tripsRes, profRes] = await Promise.all([
        apiFetch('/api/driver/trips'),
        apiFetch('/api/driver/profile'),
      ]);
      if (tripsRes.ok) {
        const data = await safeParseJson(tripsRes);
        setDriverName(data.driver?.fullName || user?.name || 'Driver');
        setDriverStatus(data.driver?.status || 'Available');
        setDriverPhotoUrl(data.driver?.photoUrl || null);
        setTrips(data.trips || []);
        if (data.driverProfile) {
          setDriverProfile(data.driverProfile);
        }
      }
      if (profRes.ok) {
        const pData = await safeParseJson(profRes);
        if (pData.user) {
          setEditName(pData.user.name || '');
          setEditPhone(pData.user.phone || '');
          setDriverName(pData.user.name || 'Driver');
        }
        if (pData.driver) {
          setDriverPhotoUrl(pData.driver.photoUrl || null);
        }
        if (pData.driverProfile) {
          setDriverProfile(pData.driverProfile);
          setEditLicense(pData.driverProfile.licenseNumber || '');
          setEditVehicleType(pData.driverProfile.vehicleType || '40ft Container Truck');
          setEditVehicleNumber(pData.driverProfile.vehicleNumber || '');
        }
      }
    } finally {
      setLoading(false);
    }
  }, [apiFetch, user?.name]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      onNavigate('/driver/login');
      return;
    }
    if (user.role !== 'driver') return;
    void loadData();
  }, [authLoading, user, loadData, onNavigate]);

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
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to update trip.');
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const viewPod = async (filename: string) => {
    const res = await apiFetch(`/api/uploads/pod/${encodeURIComponent(filename)}`);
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

  const downloadTripDocument = async (storedFilename: string, downloadName: string) => {
    setError(null);
    const res = await apiFetch(`/api/uploads/trips/${encodeURIComponent(storedFilename)}`);
    if (!res.ok) {
      const data = await safeParseJson(res).catch(() => null);
      setError(data?.error || 'Unable to download attached document.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName || storedFilename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const confirmJob = async (tripId: number) => {
    setError(null);
    setUpdatingId(tripId);
    try {
      const res = await apiFetch(`/api/driver/trips/${tripId}/confirm`, {
        method: 'POST',
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data?.error || 'Failed to confirm job.');
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErr(null);
    setProfileMsg(null);
    setProfileSaving(true);
    try {
      const res = await apiFetch('/api/driver/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: editName,
          phone: editPhone,
          licenseNumber: editLicense,
          vehicleType: editVehicleType,
          vehicleNumber: editVehicleNumber,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to save driver profile.');
      if (data.user) {
        updateUserState(data.user);
        setDriverName(data.user.name);
      }
      if (data.driverProfile) setDriverProfile(data.driverProfile);
      setProfileMsg(data.message || 'Driver profile and vehicle details updated.');
    } catch (err: any) {
      setProfileErr(err.message);
    } finally {
      setProfileSaving(false);
    }
  };

  const handleDriverPhotoUpload = async (file: File) => {
    setPhotoUploading(true);
    setPhotoErr(null);
    setProfileMsg(null);
    try {
      const previousUrl = driverPhotoUrl;
      const formData = new FormData();
      formData.append('photo', file);
      const res = await apiFetch('/api/driver/profile/photo', {
        method: 'POST',
        body: formData,
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to upload profile photo.');
      }
      if (previousUrl) clearDriverAvatarCache(previousUrl);
      setDriverPhotoUrl(data.photoUrl || null);
      setProfileMsg('Profile photo updated.');
    } catch (err: any) {
      setPhotoErr(err?.message || 'Failed to upload profile photo.');
      throw err;
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr(null);
    setPwMsg(null);
    if (newPassword !== confirmPassword) {
      setPwErr('New password and confirmation do not match.');
      return;
    }
    setPwSaving(true);
    try {
      const res = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to update password.');
      if (user) {
        const updatedUser = { ...user, hasPassword: true };
        if (data.token && token?.startsWith('gmg.')) {
          setSession(data.token, updatedUser);
        } else {
          updateUserState(updatedUser);
        }
      }
      setPwMsg(data.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPwErr(err.message);
    } finally {
      setPwSaving(false);
    }
  };

  if (authLoading) {
    return (
      <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)] flex items-center justify-center p-6">
        <LetterAssemblyLoader size="md" theme="light" label="Verifying driver session..." />
      </div>
    );
  }
  if (!user) return null;
  if (user.role !== 'driver') {
    return <ForbiddenPage requiredRole="driver" onNavigate={onNavigate} />;
  }

  return (
    <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)] py-8">
      <div className="max-w-4xl mx-auto px-4 space-y-6">
        <div className="bg-[#10243A] text-white rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <DriverAvatar
              name={driverName}
              photoUrl={driverPhotoUrl}
              size="xl"
              className="border-[#D6A83E]/60"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
                Driver Operations Portal
              </p>
              <h1 className="font-display font-bold text-2xl mt-0.5 truncate">{driverName}</h1>
              <p className="text-xs text-slate-300 mt-1">
                Account Status:{' '}
                <span className="font-semibold text-emerald-300 capitalize">
                  {user.status || 'active'}
                </span>{' '}
                · Dispatch Status: <span className="font-semibold">{driverStatus}</span>
                {driverProfile ? (
                  <>
                    {' '}
                    · License: <span className="font-mono">{driverProfile.licenseNumber}</span> ·{' '}
                    {driverProfile.vehicleType} ({driverProfile.vehicleNumber})
                  </>
                ) : null}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onNavigate('/driver/login');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/10 hover:bg-white/20 text-xs font-semibold rounded-md cursor-pointer self-start sm:self-center"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>

        <div className="inline-flex flex-wrap gap-1 p-1 bg-white border border-slate-200 rounded-lg">
          {[
            { id: 'trips', label: `Assigned Trips (${trips.length})` },
            { id: 'profile', label: 'My Profile & Vehicle' },
            { id: 'security', label: 'Change Password' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as any)}
              className={`px-4 py-2 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                tab === t.id ? 'bg-[#10243A] text-white' : 'text-slate-600 hover:text-[#10243A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
            {error}
          </div>
        )}

        {tab === 'trips' && (
          <>
            {loading ? (
              <div className="bg-white border border-slate-200 rounded-lg p-12 flex items-center justify-center">
                <LetterAssemblyLoader size="md" theme="light" label="Loading assigned trips..." />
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
                            Scheduled:{' '}
                            <span className="font-mono">
                              {trip.scheduledDate}
                              {trip.scheduledTime ? `, ${trip.scheduledTime}` : ''}
                            </span>{' '}
                            · Customer: {trip.customerName}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {trip.driverConfirmedAt ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              CONFIRMED
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={updatingId === trip.id}
                              onClick={() => void confirmJob(trip.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded cursor-pointer disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {updatingId === trip.id ? 'Confirming...' : 'Confirm Job (CONFIRMED)'}
                            </button>
                          )}
                          <span className="text-xs font-semibold px-3 py-1 rounded bg-[#F2F5F8] text-[#10243A] border border-slate-200">
                            {trip.status}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                        <div className="p-3.5 bg-[#F2F5F8] rounded-md space-y-1">
                          <p className="font-semibold text-[#10243A] flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#D6A83E]" />
                            Pickup Location
                          </p>
                          <p className="text-slate-700">
                            {displayLocationName(trip.pickupLocationName, trip.pickupLocation)}
                          </p>
                          {trip.pickupContact && (
                            <p className="text-[11px] text-slate-500">
                              Contact: {trip.pickupContact}
                            </p>
                          )}
                        </div>
                        <div className="p-3.5 bg-[#F2F5F8] rounded-md space-y-1">
                          <p className="font-semibold text-[#10243A] flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                            Drop-off Location
                          </p>
                          <p className="text-slate-700">
                            {displayLocationName(trip.deliveryLocationName, trip.deliveryLocation)}
                          </p>
                          {trip.dropoffContact && (
                            <p className="text-[11px] text-slate-500">
                              Contact: {trip.dropoffContact}
                            </p>
                          )}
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
                        {trip.cargoDescription && (
                          <span>
                            <strong>Cargo:</strong> {trip.cargoDescription}
                          </span>
                        )}
                        {(trip.vehicleRequired || trip.vehiclePlate) && (
                          <span>
                            <strong>Vehicle:</strong>{' '}
                            {[trip.vehicleRequired, trip.vehiclePlate].filter(Boolean).join(' · ')}
                          </span>
                        )}
                        {trip.dispatcherPhone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3 text-[#10243A]" />
                            <strong>Dispatch:</strong> {trip.dispatcherPhone}
                          </span>
                        )}
                      </div>

                      {trip.documents && trip.documents.length > 0 && (
                        <div className="p-3.5 bg-[#F2F5F8] border border-slate-200 rounded-md space-y-2">
                          <p className="text-xs font-semibold text-[#10243A] flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-[#D6A83E]" />
                            Job Documents ({trip.documents.length})
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {trip.documents.map((doc) => (
                              <button
                                key={doc.id}
                                type="button"
                                onClick={() =>
                                  void downloadTripDocument(
                                    doc.storedFilename,
                                    doc.attachmentFilename || doc.originalName
                                  )
                                }
                                className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded text-left text-xs hover:border-[#10243A] cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <p className="font-mono font-semibold text-[#10243A] truncate">
                                    {doc.attachmentFilename || doc.originalName}
                                  </p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {doc.docCategory}
                                  </p>
                                </div>
                                <Download className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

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
          </>
        )}

        {tab === 'profile' && (
          <form
            onSubmit={handleSaveProfile}
            className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-[#D6A83E]" />
                <h2 className="font-display font-bold text-base text-[#10243A]">
                  Driver Profile, License & Vehicle Details
                </h2>
              </div>
              <span className="text-xs font-semibold text-emerald-700 capitalize">
                Approval Status: {user.status || 'active'}
              </span>
            </div>

            {profileMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md">
                {profileMsg}
              </div>
            )}
            {profileErr && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
                {profileErr}
              </div>
            )}

            <DriverPhotoUploader
              name={driverName}
              currentPhotoUrl={driverPhotoUrl}
              onUploadNow={handleDriverPhotoUpload}
              uploading={photoUploading}
              externalError={photoErr}
              label="My Driver Photo"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#10243A] mb-1">
                  Email Address (Read-only)
                </label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full px-3 py-2 text-sm border border-slate-200 bg-slate-50 text-slate-500 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#10243A] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#10243A] mb-1">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#10243A] mb-1">
                  Driving License Number *
                </label>
                <input
                  type="text"
                  required
                  value={editLicense}
                  onChange={(e) => setEditLicense(e.target.value)}
                  placeholder="UAE-DL-99421"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#10243A] mb-1">
                  Vehicle Type *
                </label>
                <select
                  value={editVehicleType}
                  onChange={(e) => setEditVehicleType(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="40ft Container Truck">40ft Container Truck</option>
                  <option value="20ft Container Truck">20ft Container Truck</option>
                  <option value="Flatbed Trailer">Flatbed Trailer</option>
                  <option value="Heavy Prime Mover">Heavy Prime Mover</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#10243A] mb-1">
                  Vehicle Plate Number *
                </label>
                <input
                  type="text"
                  required
                  value={editVehicleNumber}
                  onChange={(e) => setEditVehicleNumber(e.target.value)}
                  placeholder="DXB-44210"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md uppercase"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={profileSaving}
              className="px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
            >
              {profileSaving ? 'Saving...' : 'Save Driver Profile'}
            </button>
          </form>
        )}

        {tab === 'security' && (
          <form
            onSubmit={handleChangePassword}
            className="bg-white border border-slate-200 rounded-lg p-6 max-w-xl space-y-4"
          >
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
              <KeyRound className="w-4 h-4 text-[#D6A83E]" />
              <h2 className="font-display font-bold text-base text-[#10243A]">
                Change Driver Password
              </h2>
            </div>

            {pwMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md">
                {pwMsg}
              </div>
            )}
            {pwErr && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md">
                {pwErr}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Current Password *
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                New Password *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, uppercase, lowercase, number"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Confirm New Password *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <button
              type="submit"
              disabled={pwSaving}
              className="px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
            >
              {pwSaving ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
