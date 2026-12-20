import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  FileText,
  Mail,
  MessageSquare,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DISPATCH_DOC_CATEGORIES,
  DISPATCH_MESSAGE_LANGUAGES,
  buildDispatchLogEntry,
  buildDriverDispatchEmail,
  buildDriverWhatsAppMessage,
  buildWhatsAppDirectUrl,
  countWords,
  formatJobAttachmentFilename,
  type DispatchMessageLanguage,
} from '../lib/dispatchAssistant';
import { safeParseJson } from '../lib/http';
import {
  displayLocationName,
  formatDeliveryContactSummary,
  validateAddressField,
} from '../lib/quoteValidation';
import { LocationAutocompleteInput } from './LocationAutocompleteInput';
import { DriverBookingEmailsCard } from './DriverBookingEmailsCard';
import type { DriverBookingEmailInput } from '../lib/driverBookingEmails';
import type { BookingRecord, DriverRecord, FleetUnit, TripRecord } from '../types';

export interface NewTripDraft {
  bookingId: string;
  tripRef: string;
  driverId: string;
  fleetId: string;
  customerName: string;
  pickupLocation: string;
  pickupContact: string;
  deliveryLocation: string;
  dropoffContact: string;
  cargoDescription: string;
  containerSize: string;
  containerNumber: string;
  vehicleRequired: string;
  vehiclePlate: string;
  scheduledDate: string;
  scheduledTime: string;
  messageLanguage: DispatchMessageLanguage;
  ccEmail: string;
  dispatcherName: string;
  dispatcherPhone: string;
  bookingDocumentIds: number[];
}

interface PendingDispatchDoc {
  id: string;
  category: string;
  file: File;
}

interface DispatchedOutput {
  trip: TripRecord;
  whatsappMessage: string;
  whatsappUrl: string;
  emailPreview: {
    to: string;
    cc: string;
    subject: string;
    text: string;
    html: string;
    attachmentReminder: string;
  };
  dispatchLogEntry: string;
  emailSent: boolean;
  emailReason: string | null;
}

interface AdminDispatchPanelProps {
  newTrip: NewTripDraft;
  setNewTrip: React.Dispatch<React.SetStateAction<NewTripDraft>>;
  driversList: DriverRecord[];
  fleetList: FleetUnit[];
  bookingsList: BookingRecord[];
  tripsList: TripRecord[];
  apiFetch: (input: string, init?: RequestInit) => Promise<Response>;
  loadAll: () => Promise<void>;
  flash: (msg: string) => void;
  setError: (msg: string | null) => void;
  downloadFileAuth: (url: string, filename: string) => Promise<void>;
  defaultDispatcherName: string;
}

export function AdminDispatchPanel({
  newTrip,
  setNewTrip,
  driversList,
  fleetList,
  bookingsList,
  tripsList,
  apiFetch,
  loadAll,
  flash,
  setError,
  downloadFileAuth,
  defaultDispatcherName,
}: AdminDispatchPanelProps) {
  const [pendingDocs, setPendingDocs] = useState<PendingDispatchDoc[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [dispatchedResult, setDispatchedResult] = useState<DispatchedOutput | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pickupTouched, setPickupTouched] = useState(false);
  const [deliveryTouched, setDeliveryTouched] = useState(false);
  const [driverEmailTab, setDriverEmailTab] = useState<'assignment' | 'confirmed'>('assignment');
  const [emailPreload, setEmailPreload] = useState<{
    version: number;
    data: Partial<DriverBookingEmailInput>;
  } | null>(null);

  const pickupValidation = useMemo(
    () => validateAddressField(newTrip.pickupLocation, 'pickup', newTrip.deliveryLocation),
    [newTrip.pickupLocation, newTrip.deliveryLocation]
  );
  const deliveryValidation = useMemo(
    () => validateAddressField(newTrip.deliveryLocation, 'delivery', newTrip.pickupLocation),
    [newTrip.deliveryLocation, newTrip.pickupLocation]
  );

  const selectedDriver = useMemo(
    () => driversList.find((d) => String(d.id) === String(newTrip.driverId)) || null,
    [driversList, newTrip.driverId]
  );

  const selectedBooking = useMemo(
    () => bookingsList.find((b) => String(b.id) === String(newTrip.bookingId)) || null,
    [bookingsList, newTrip.bookingId]
  );

  const jobCodePreview = useMemo(
    () => newTrip.tripRef.trim() || 'JOB-2026-NEW',
    [newTrip.tripRef]
  );

  const forwardedBookingDocs = useMemo(() => {
    if (!selectedBooking?.documents) return [];
    const selectedSet = new Set(newTrip.bookingDocumentIds);
    return selectedBooking.documents.filter((d) => selectedSet.has(d.id));
  }, [selectedBooking, newTrip.bookingDocumentIds]);

  const previewDocs = useMemo(() => {
    const manual = pendingDocs.map((d) => ({
      category: d.category,
      filename: formatJobAttachmentFilename(jobCodePreview, d.category, d.file.name),
    }));
    const forwarded = forwardedBookingDocs.map((d) => ({
      category: 'Booking document',
      filename: formatJobAttachmentFilename(jobCodePreview, d.originalName, d.originalName),
    }));
    return [...manual, ...forwarded];
  }, [pendingDocs, forwardedBookingDocs, jobCodePreview]);

  const liveAssistantInput = useMemo(
    () => ({
      jobNo: jobCodePreview,
      scheduledDate: newTrip.scheduledDate || new Date().toISOString().slice(0, 10),
      scheduledTime: newTrip.scheduledTime || '09:00',
      pickupLocation: newTrip.pickupLocation || '[Pickup location]',
      pickupContact: newTrip.pickupContact || undefined,
      deliveryLocation: newTrip.deliveryLocation || '[Drop-off location]',
      dropoffContact: newTrip.dropoffContact || undefined,
      cargoDescription: newTrip.cargoDescription || undefined,
      containerSize: newTrip.containerSize || '40ft',
      vehicleRequired: newTrip.vehicleRequired || selectedDriver?.vehicleType || 'Container Truck',
      driverName: selectedDriver?.fullName || '[Driver Name]',
      driverPhone: selectedDriver?.phone || '',
      driverEmail: selectedDriver?.email || '[Driver Email]',
      vehiclePlate: newTrip.vehiclePlate || selectedDriver?.vehicleNumber || '',
      ccEmail: newTrip.ccEmail || undefined,
      dispatcherName: newTrip.dispatcherName || defaultDispatcherName || 'Dispatch Desk',
      dispatcherPhone: newTrip.dispatcherPhone || '+971 50 272 8715',
      companyName: 'GMG TRANSPORT LLC',
      language: newTrip.messageLanguage,
      documents: previewDocs,
    }),
    [
      jobCodePreview,
      newTrip,
      selectedDriver,
      defaultDispatcherName,
      previewDocs,
    ]
  );

  const liveWhatsAppMessage = useMemo(
    () => buildDriverWhatsAppMessage(liveAssistantInput),
    [liveAssistantInput]
  );
  const liveEmailPreview = useMemo(
    () => buildDriverDispatchEmail(liveAssistantInput),
    [liveAssistantInput]
  );
  const liveLogEntry = useMemo(
    () =>
      buildDispatchLogEntry({
        jobNo: jobCodePreview,
        driverName: selectedDriver?.fullName || '[Driver Name]',
        pickupLocation: newTrip.pickupLocation || '[Pickup]',
        deliveryLocation: newTrip.deliveryLocation || '[Drop-off]',
        scheduledDate: newTrip.scheduledDate || new Date().toISOString().slice(0, 10),
        scheduledTime: newTrip.scheduledTime || '09:00',
      }),
    [
      jobCodePreview,
      selectedDriver,
      newTrip.pickupLocation,
      newTrip.deliveryLocation,
      newTrip.scheduledDate,
      newTrip.scheduledTime,
    ]
  );

  const activeWhatsAppMessage = dispatchedResult?.whatsappMessage ?? liveWhatsAppMessage;
  const activeWhatsAppUrl =
    dispatchedResult?.whatsappUrl ??
    buildWhatsAppDirectUrl(selectedDriver?.phone, activeWhatsAppMessage);
  const activeEmailPreview = dispatchedResult?.emailPreview ?? liveEmailPreview;
  const activeLogEntry = dispatchedResult?.dispatchLogEntry ?? liveLogEntry;
  const wordCount = countWords(activeWhatsAppMessage);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setError('Unable to copy to clipboard.');
    }
  };

  const handleBookingPick = (bookingIdStr: string) => {
    const bk = bookingsList.find((b) => String(b.id) === bookingIdStr);
    if (!bk) {
      setNewTrip((t) => ({ ...t, bookingId: '', bookingDocumentIds: [] }));
      return;
    }
    setNewTrip((t) => ({
      ...t,
      bookingId: bookingIdStr,
      tripRef: bk.jobNumber || t.tripRef,
      customerName: bk.companyName,
      pickupLocation: displayLocationName(bk.pickupLocationName, bk.pickupLocation),
      pickupContact: `${bk.customerName} (${bk.phone})`,
      deliveryLocation: displayLocationName(bk.deliveryLocationName, bk.deliveryLocation),
      dropoffContact: formatDeliveryContactSummary(
        bk.deliveryContactName,
        bk.deliveryContactPhone,
        bk.deliveryContactDesignation
      ),
      containerSize: bk.containerSize,
      vehicleRequired: bk.truckType || t.vehicleRequired,
      scheduledDate: bk.loadingDate,
      scheduledTime: bk.loadingTime || t.scheduledTime || '09:00',
      bookingDocumentIds: (bk.documents || []).map((d) => d.id),
    }));
  };

  const handleDriverPick = (driverIdStr: string) => {
    const drv = driversList.find((d) => String(d.id) === driverIdStr);
    const assignedFleet = drv?.assignedTruckId
      ? fleetList.find((f) => f.id === drv.assignedTruckId)
      : undefined;
    setNewTrip((t) => ({
      ...t,
      driverId: driverIdStr,
      fleetId: drv?.assignedTruckId ? String(drv.assignedTruckId) : t.fleetId,
      vehicleRequired: t.vehicleRequired || drv?.vehicleType || assignedFleet?.truckType || '',
      vehiclePlate: drv?.vehicleNumber || assignedFleet?.unitCode || t.vehiclePlate,
    }));
  };

  const handleAddFiles = (category: string, fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    const currentTotal = pendingDocs.length + forwardedBookingDocs.length;
    const incoming = Array.from(fileList);
    if (currentTotal + incoming.length > 12) {
      setError('You can attach at most 12 documents per dispatch job.');
      return;
    }
    const allowedExt = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.docx']);
    const next: PendingDispatchDoc[] = [];
    for (const file of incoming) {
      const ext = file.name.includes('.')
        ? file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
        : '';
      if (!allowedExt.has(ext)) {
        setError(`"${file.name}" is not supported. Upload PDF, JPG, PNG, or DOCX files.`);
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setError(`"${file.name}" exceeds the 10 MB per-file limit.`);
        return;
      }
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        category,
        file,
      });
    }
    setPendingDocs((prev) => [...prev, ...next]);
  };

  const handleSubmitDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPickupTouched(true);
    setDeliveryTouched(true);
    if (!pickupValidation.valid) {
      setError(pickupValidation.error || 'Please enter a valid pickup location (min 3 characters).');
      return;
    }
    if (!deliveryValidation.valid) {
      setError(deliveryValidation.error || 'Please enter a valid delivery location (min 3 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const formData = new FormData();
      if (newTrip.bookingId) formData.append('bookingId', newTrip.bookingId);
      if (newTrip.tripRef.trim()) formData.append('tripRef', newTrip.tripRef.trim());
      formData.append('driverId', newTrip.driverId);
      if (newTrip.fleetId) formData.append('fleetId', newTrip.fleetId);
      formData.append('customerName', newTrip.customerName.trim());
      formData.append('pickupLocation', pickupValidation.normalized);
      formData.append('pickupLocationName', pickupValidation.normalized);
      formData.append('pickupContact', newTrip.pickupContact);
      formData.append('deliveryLocation', deliveryValidation.normalized);
      formData.append('deliveryLocationName', deliveryValidation.normalized);
      formData.append('dropoffContact', newTrip.dropoffContact);
      formData.append('cargoDescription', newTrip.cargoDescription);
      formData.append('containerSize', newTrip.containerSize);
      formData.append('containerNumber', newTrip.containerNumber);
      formData.append('vehicleRequired', newTrip.vehicleRequired);
      formData.append('vehiclePlate', newTrip.vehiclePlate);
      formData.append('scheduledDate', newTrip.scheduledDate);
      formData.append('scheduledTime', newTrip.scheduledTime);
      formData.append('messageLanguage', newTrip.messageLanguage);
      formData.append('ccEmail', newTrip.ccEmail);
      formData.append('dispatcherName', newTrip.dispatcherName || defaultDispatcherName);
      formData.append('dispatcherPhone', newTrip.dispatcherPhone);
      formData.append(
        'docCategories',
        JSON.stringify(pendingDocs.map((d) => d.category))
      );
      formData.append(
        'bookingDocumentIds',
        JSON.stringify(newTrip.bookingDocumentIds)
      );
      for (const item of pendingDocs) {
        formData.append('documents', item.file);
      }

      const res = await apiFetch('/api/admin/trips', {
        method: 'POST',
        body: formData,
      });
      const data = await safeParseJson(res);
      if (!res.ok) {
        setError(data?.error || 'Failed to assign trip.');
        return;
      }

      setDispatchedResult(data as DispatchedOutput);
      setPendingDocs([]);
      flash(
        data.emailSent
          ? `Job ${data.trip.tripRef} dispatched & documents emailed to driver.`
          : `Job ${data.trip.tripRef} dispatched. WhatsApp & email drafts are ready below.`
      );
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Failed to dispatch job.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmitDispatch}
        className="bg-white border border-slate-200 rounded-lg p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="font-display font-bold text-base text-[#10243A]">
              Dispatch Assistant & Trip Assignment
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Assign a delivery job to a driver, attach Job No. PDFs, generate a multilingual
              WhatsApp message, email all documents to the driver, and log the dispatch.
            </p>
          </div>
          {dispatchedResult && (
            <button
              type="button"
              onClick={() => {
                setDispatchedResult(null);
                setPendingDocs([]);
                setPickupTouched(false);
                setDeliveryTouched(false);
                setNewTrip((t) => ({
                  ...t,
                  bookingId: '',
                  tripRef: '',
                  customerName: '',
                  pickupLocation: '',
                  pickupContact: '',
                  deliveryLocation: '',
                  dropoffContact: '',
                  cargoDescription: '',
                  containerNumber: '',
                  bookingDocumentIds: [],
                }));
              }}
              className="px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
            >
              Start New Job
            </button>
          )}
        </div>

        {/* 1. Booking Link & Driver */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">
              Link Booking (Optional)
            </label>
            <select
              value={newTrip.bookingId}
              onChange={(e) => handleBookingPick(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
            >
              <option value="">Manual Dispatch (No booking linked)</option>
              {bookingsList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.jobNumber ? `${b.jobNumber} · ` : ''}
                  {b.bookingRef} — {b.companyName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#10243A] mb-1">
              Job / Order No. (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. JOB-2026-0412 (auto-generated if empty)"
              value={newTrip.tripRef}
              onChange={(e) =>
                setNewTrip({ ...newTrip, tripRef: e.target.value.toUpperCase() })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono uppercase"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#10243A] mb-1">
              Select Driver *
            </label>
            <select
              required
              value={newTrip.driverId}
              onChange={(e) => handleDriverPick(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
            >
              <option value="">Choose Driver *</option>
              {driversList.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} ({d.status}){d.vehicleNumber ? ` · ${d.vehicleNumber}` : ''}
                </option>
              ))}
            </select>
            {selectedDriver && (
              <p className="text-[11px] text-slate-500 mt-1">
                WhatsApp: <span className="font-mono">{selectedDriver.phone}</span> ·{' '}
                {selectedDriver.email}
              </p>
            )}
          </div>
        </div>

        {/* 2. Date, Time, Customer & Vehicle */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">Date *</label>
            <input
              type="date"
              required
              value={newTrip.scheduledDate}
              onChange={(e) => setNewTrip({ ...newTrip, scheduledDate: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">Time</label>
            <input
              type="text"
              placeholder="e.g. 09:00"
              value={newTrip.scheduledTime}
              onChange={(e) => setNewTrip({ ...newTrip, scheduledTime: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">
              Customer / Company *
            </label>
            <input
              type="text"
              required
              placeholder="Customer / Company *"
              value={newTrip.customerName}
              onChange={(e) => setNewTrip({ ...newTrip, customerName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">
              Fleet Unit (Optional)
            </label>
            <select
              value={newTrip.fleetId}
              onChange={(e) => {
                const fl = fleetList.find((f) => String(f.id) === e.target.value);
                setNewTrip({
                  ...newTrip,
                  fleetId: e.target.value,
                  vehicleRequired: fl ? fl.truckType : newTrip.vehicleRequired,
                });
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
            >
              <option value="">Select Truck Unit</option>
              {fleetList.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.unitCode} — {f.truckType} ({f.status})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 3. Pickup & Drop-off Locations + Contacts */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 bg-[#F2F5F8] rounded-md space-y-2.5">
            <p className="font-semibold text-[#10243A]">Pickup Details</p>
            <LocationAutocompleteInput
              value={newTrip.pickupLocation}
              placeholder="Enter pickup location"
              error={pickupTouched ? pickupValidation.error : null}
              isValid={pickupValidation.valid}
              onBlur={() => setPickupTouched(true)}
              onChange={(txt) => {
                setNewTrip((prev) => ({ ...prev, pickupLocation: txt }));
                if (txt.length > 0) setPickupTouched(true);
              }}
              inputClassName="text-xs min-h-[38px]"
            />
            <input
              type="text"
              placeholder="Pickup Contact Person & Phone (e.g. Tariq +971 50 123 4567)"
              value={newTrip.pickupContact}
              onChange={(e) => setNewTrip({ ...newTrip, pickupContact: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
            />
          </div>
          <div className="p-3.5 bg-[#F2F5F8] rounded-md space-y-2.5">
            <p className="font-semibold text-[#10243A]">Drop-off Details</p>
            <LocationAutocompleteInput
              value={newTrip.deliveryLocation}
              placeholder="Enter delivery location"
              error={deliveryTouched ? deliveryValidation.error : null}
              isValid={deliveryValidation.valid}
              onBlur={() => setDeliveryTouched(true)}
              onChange={(txt) => {
                setNewTrip((prev) => ({ ...prev, deliveryLocation: txt }));
                if (txt.length > 0) setDeliveryTouched(true);
              }}
              inputClassName="text-xs min-h-[38px]"
            />
            <input
              type="text"
              placeholder="Drop-off Contact Person & Phone (e.g. Khalid +968 9123 4567)"
              value={newTrip.dropoffContact}
              onChange={(e) => setNewTrip({ ...newTrip, dropoffContact: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
            />
          </div>
        </div>

        {/* 4. Cargo & Vehicle Specs */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="md:col-span-2">
            <label className="block font-semibold text-[#10243A] mb-1">
              Cargo Description (type, qty, weight, handling)
            </label>
            <input
              type="text"
              placeholder="e.g. 1x 40ft High-Cube, 22T Industrial Equipment, Forklift unload"
              value={newTrip.cargoDescription}
              onChange={(e) => setNewTrip({ ...newTrip, cargoDescription: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">Vehicle Required</label>
            <input
              type="text"
              placeholder="e.g. 40ft Container Truck"
              value={newTrip.vehicleRequired}
              onChange={(e) => setNewTrip({ ...newTrip, vehicleRequired: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">Vehicle Plate</label>
            <input
              type="text"
              placeholder="e.g. DXB 50486"
              value={newTrip.vehiclePlate}
              onChange={(e) =>
                setNewTrip({ ...newTrip, vehiclePlate: e.target.value.toUpperCase() })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono uppercase"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">Container Size *</label>
            <input
              type="text"
              required
              placeholder="20ft / 40ft"
              value={newTrip.containerSize}
              onChange={(e) => setNewTrip({ ...newTrip, containerSize: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">
              Container No. (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. MSKU9043210"
              value={newTrip.containerNumber}
              onChange={(e) =>
                setNewTrip({ ...newTrip, containerNumber: e.target.value.toUpperCase() })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono uppercase"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">
              WhatsApp Message Language
            </label>
            <select
              value={newTrip.messageLanguage}
              onChange={(e) =>
                setNewTrip({
                  ...newTrip,
                  messageLanguage: e.target.value as DispatchMessageLanguage,
                })
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
            >
              {DISPATCH_MESSAGE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">
              CC Dispatch / Manager Email
            </label>
            <input
              type="email"
              placeholder="manager@gmgtransport.ae"
              value={newTrip.ccEmail}
              onChange={(e) => setNewTrip({ ...newTrip, ccEmail: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">Dispatcher Name</label>
            <input
              type="text"
              placeholder="Dispatcher Name"
              value={newTrip.dispatcherName}
              onChange={(e) => setNewTrip({ ...newTrip, dispatcherName: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#10243A] mb-1">
              Dispatch Contact Phone (for delays / issues)
            </label>
            <input
              type="text"
              placeholder="+971 50 272 8715"
              value={newTrip.dispatcherPhone}
              onChange={(e) => setNewTrip({ ...newTrip, dispatcherPhone: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
            />
          </div>
        </div>

        {/* 5. Documents to Attach (Named with Job No.) */}
        <div className="border border-slate-200 rounded-lg p-4 bg-[#F2F5F8]/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#10243A]">
                Documents to Attach (PDF / JPG / PNG / DOCX, automatically named with{' '}
                <span className="font-mono">{jobCodePreview}</span>)
              </p>
              <p className="text-[11px] text-slate-500">
                Attach up to 12 documents (max 10 MB each). Files are sent to the driver email and
                available in the Driver Portal.
              </p>
            </div>
            <span className="text-[11px] font-mono font-semibold text-[#10243A]">
              {pendingDocs.length + forwardedBookingDocs.length} / 12 attached
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
            {DISPATCH_DOC_CATEGORIES.map((category, idx) => (
              <label
                key={category}
                className="flex items-center justify-between gap-2 px-3 py-2 bg-white border border-dashed border-slate-300 rounded-md hover:border-[#10243A] cursor-pointer"
              >
                <span className="truncate font-medium text-[#10243A]">
                  {idx + 1}. {category}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 shrink-0">
                  <Upload className="w-3 h-3" />
                  Add
                </span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.jpg,.jpeg,.png,.docx"
                  onChange={(e) => {
                    handleAddFiles(category, e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            ))}
          </div>

          {selectedBooking?.documents && selectedBooking.documents.length > 0 && (
            <div className="pt-2 border-t border-slate-200 space-y-1.5 text-xs">
              <p className="font-semibold text-[#10243A]">
                Customer Booking Documents ({selectedBooking.bookingRef}) — include in dispatch:
              </p>
              <div className="flex flex-wrap gap-2">
                {selectedBooking.documents.map((doc) => {
                  const checked = newTrip.bookingDocumentIds.includes(doc.id);
                  return (
                    <label
                      key={doc.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] cursor-pointer ${
                        checked
                          ? 'bg-[#10243A] text-white border-[#10243A]'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setNewTrip((prev) => ({
                            ...prev,
                            bookingDocumentIds: e.target.checked
                              ? [...prev.bookingDocumentIds, doc.id]
                              : prev.bookingDocumentIds.filter((x) => x !== doc.id),
                          }));
                        }}
                        className="sr-only"
                      />
                      <FileText className="w-3 h-3" />
                      <span>{doc.originalName}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {pendingDocs.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {pendingDocs.map((doc) => {
                const renamed = formatJobAttachmentFilename(
                  jobCodePreview,
                  doc.category,
                  doc.file.name
                );
                return (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 bg-white border border-slate-200 rounded text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-[#10243A] truncate">{renamed}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {doc.category} · Original: {doc.file.name} (
                        {Math.max(1, Math.round(doc.file.size / 1024))} KB)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setPendingDocs((prev) => prev.filter((item) => item.id !== doc.id))
                      }
                      className="text-rose-700 hover:text-rose-900 p-1 cursor-pointer shrink-0"
                      title="Remove document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] disabled:opacity-60 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {submitting ? 'Dispatching & Sending Documents...' : 'Assign Job & Send to Driver'}
        </button>
      </form>

      {/* TASKS 1, 2, 3 DISPATCH ASSISTANT OUTPUT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* TASK 1: SHORT JOB MESSAGE (WhatsApp / SMS) */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-3 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-700" />
              <h3 className="font-display font-bold text-sm text-[#10243A]">
                Task 1: Short Job Message (WhatsApp / SMS)
              </h3>
            </div>
            <span
              className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border ${
                wordCount <= 150
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {newTrip.messageLanguage} · {wordCount} / 150 words
            </span>
          </div>

          <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 bg-[#F2F5F8] border border-slate-200 rounded-md p-3.5 flex-1 leading-relaxed">
            {activeWhatsAppMessage}
          </pre>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy('wa', activeWhatsAppMessage)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              {copiedKey === 'wa' ? 'Copied' : 'Copy Message'}
            </button>
            <a
              href={activeWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 text-white rounded text-xs font-semibold hover:bg-emerald-800"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Send on WhatsApp
            </a>
          </div>
        </div>

        {/* TASK 2: EMAIL TO THE DRIVER */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#D6A83E]" />
              <h3 className="font-display font-bold text-sm text-[#10243A]">
                Task 2: Email to Driver (with Documents)
              </h3>
            </div>
            {dispatchedResult ? (
              dispatchedResult.emailSent ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  <CheckCircle2 className="w-3 h-3" />
                  Emailed with attachments
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                  SMTP unconfigured — copy & attach manually
                </span>
              )
            ) : (
              <span className="text-[11px] text-slate-500">Live Preview</span>
            )}
          </div>

          <div className="text-xs space-y-1 bg-[#F2F5F8] border border-slate-200 rounded-md p-3">
            <p>
              <strong>To:</strong> {activeEmailPreview.to || '—'}
            </p>
            {activeEmailPreview.cc && (
              <p>
                <strong>CC:</strong> {activeEmailPreview.cc}
              </p>
            )}
            <p>
              <strong>Subject:</strong> {activeEmailPreview.subject}
            </p>
            <p className="text-[11px] font-semibold text-amber-800 pt-1">
              {activeEmailPreview.attachmentReminder}
            </p>
          </div>

          <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 bg-[#F2F5F8] border border-slate-200 rounded-md p-3.5 max-h-60 overflow-y-auto leading-relaxed">
            {activeEmailPreview.text}
          </pre>

          <button
            type="button"
            onClick={() =>
              void handleCopy(
                'email',
                `Subject: ${activeEmailPreview.subject}\n\n${activeEmailPreview.text}`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
          >
            <ClipboardCopy className="w-3.5 h-3.5" />
            {copiedKey === 'email' ? 'Copied' : 'Copy Email Subject & Body'}
          </button>
        </div>

        {/* TASK 3: DISPATCH LOG ENTRY */}
        <div className="lg:col-span-12 bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Task 3: Dispatch Log Entry
            </p>
            <p className="font-mono text-xs text-[#10243A] mt-1 break-all">{activeLogEntry}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy('log', activeLogEntry)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <ClipboardCopy className="w-3.5 h-3.5" />
            {copiedKey === 'log' ? 'Copied' : 'Copy Log Entry'}
          </button>
        </div>
      </div>

      {/* DRIVER BOOKING ASSIGNMENT & CONFIRMATION REMINDER EMAILS */}
      <DriverBookingEmailsCard
        seed={{
          bookingId: newTrip.tripRef || selectedBooking?.bookingRef || '',
          driverName: selectedDriver?.fullName || '',
          driverEmail: selectedDriver?.email || '',
          customerName: newTrip.customerName || selectedBooking?.customerName || '',
          customerPhone: selectedBooking?.phone || '',
          date: newTrip.scheduledDate || '',
          pickupTime: newTrip.scheduledTime || '',
          pickupLocation: newTrip.pickupLocation || '',
          dropoffLocation: newTrip.deliveryLocation || '',
          vehicleType: newTrip.vehicleRequired || selectedDriver?.vehicleType || '',
          dispatcherName: newTrip.dispatcherName || defaultDispatcherName || 'Dispatch Coordinator',
          dispatcherPhone: newTrip.dispatcherPhone || '+971 50 272 8715',
        }}
        activeTab={driverEmailTab}
        onTabChange={setDriverEmailTab}
        preloadPayload={emailPreload}
        apiFetch={apiFetch}
        flash={flash}
        setError={setError}
      />

      {/* DISPATCHED TRIPS TABLE */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F2F5F8] border-b border-slate-200 text-slate-600">
            <tr>
              <th className="py-3 px-4">Job / Trip #</th>
              <th className="py-3 px-4">Customer & Cargo</th>
              <th className="py-3 px-4">Route & Contacts</th>
              <th className="py-3 px-4">Schedule / Vehicle</th>
              <th className="py-3 px-4">Documents</th>
              <th className="py-3 px-4">Status & Confirm</th>
              <th className="py-3 px-4">POD</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {tripsList.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-500">
                  No trips dispatched yet.
                </td>
              </tr>
            ) : (
              tripsList.map((t) => (
                <tr key={t.id} className="align-top">
                  <td className="py-3 px-4">
                    <p className="font-mono font-semibold text-[#10243A]">{t.tripRef}</p>
                    {t.dispatchLogSummary && (
                      <p className="text-[11px] text-slate-500 mt-1 max-w-[200px] truncate" title={t.dispatchLogSummary}>
                        {t.dispatchLogSummary}
                      </p>
                    )}
                  </td>
                  <td className="py-3 px-4 max-w-[200px]">
                    <p className="font-semibold text-[#10243A]">{t.customerName}</p>
                    {t.cargoDescription && (
                      <p className="text-[11px] text-slate-600 mt-0.5">{t.cargoDescription}</p>
                    )}
                  </td>
                  <td className="py-3 px-4 max-w-[240px]">
                    <p>
                      <strong>From:</strong> {displayLocationName(t.pickupLocationName, t.pickupLocation)}
                    </p>
                    {t.pickupContact && (
                      <p className="text-[11px] text-slate-500">{t.pickupContact}</p>
                    )}
                    <p className="mt-1">
                      <strong>To:</strong> {displayLocationName(t.deliveryLocationName, t.deliveryLocation)}
                    </p>
                    {t.dropoffContact && (
                      <p className="text-[11px] text-slate-500">{t.dropoffContact}</p>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-mono">
                      {t.scheduledDate}
                      {t.scheduledTime ? ` · ${t.scheduledTime}` : ''}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {t.vehicleRequired || t.containerSize}
                      {t.vehiclePlate ? ` · ${t.vehiclePlate}` : ''}
                    </p>
                    {t.containerNumber && (
                      <p className="text-[11px] font-mono text-slate-500">{t.containerNumber}</p>
                    )}
                  </td>
                  <td className="py-3 px-4 max-w-[210px]">
                    {!t.documents || t.documents.length === 0 ? (
                      <span className="text-slate-400">No documents attached</span>
                    ) : (
                      <div className="space-y-1">
                        {t.documents.map((doc) => (
                          <button
                            key={doc.id}
                            type="button"
                            onClick={() =>
                              void downloadFileAuth(
                                `/api/uploads/trips/${encodeURIComponent(doc.storedFilename)}`,
                                doc.attachmentFilename || doc.originalName
                              )
                            }
                            className="flex items-center gap-1 text-left text-[11px] text-blue-700 hover:text-blue-900 underline cursor-pointer max-w-full"
                            title={`${doc.docCategory}: ${doc.attachmentFilename}`}
                          >
                            <Download className="w-3 h-3 shrink-0" />
                            <span className="truncate">{doc.attachmentFilename}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 space-y-1">
                    <span className="inline-block font-semibold text-[#10243A]">{t.status}</span>
                    {t.driverConfirmedAt ? (
                      <p className="text-[11px] font-semibold text-emerald-700">CONFIRMED</p>
                    ) : (
                      <p className="text-[11px] text-amber-700">Awaiting CONFIRMED</p>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const drv = driversList.find((d) => d.id === t.driverId);
                        setEmailPreload({
                          version: Date.now(),
                          data: {
                            bookingId: t.tripRef,
                            driverName: drv?.fullName || '',
                            driverEmail: drv?.email || '',
                            customerName: t.customerName || '',
                            date: t.scheduledDate || '',
                            pickupTime: t.scheduledTime || '',
                            pickupLocation: displayLocationName(
                              t.pickupLocationName,
                              t.pickupLocation
                            ),
                            dropoffLocation: displayLocationName(
                              t.deliveryLocationName,
                              t.deliveryLocation
                            ),
                            vehicleType: t.vehicleRequired || t.containerSize || '',
                            dispatcherName: newTrip.dispatcherName || defaultDispatcherName || 'Dispatch Coordinator',
                            dispatcherPhone: newTrip.dispatcherPhone || '+971 50 272 8715',
                          },
                        });
                        setDriverEmailTab(t.driverConfirmedAt ? 'confirmed' : 'assignment');
                        document
                          .getElementById('driver-booking-emails')
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className="inline-flex items-center gap-1 mt-1 px-2 py-1 rounded border border-slate-300 bg-white text-[10px] font-semibold text-[#10243A] hover:border-[#D6A83E] cursor-pointer"
                    >
                      <Mail className="w-3 h-3 text-[#D6A83E]" />
                      {t.driverConfirmedAt ? 'Follow-up Email' : 'Assignment Email'}
                    </button>
                  </td>
                  <td className="py-3 px-4">
                    {t.podPhotoPath ? (
                      <button
                        type="button"
                        onClick={() =>
                          void downloadFileAuth(
                            `/api/uploads/pod/${encodeURIComponent(t.podPhotoPath!)}`,
                            t.podPhotoPath!
                          )
                        }
                        className="text-emerald-700 underline cursor-pointer"
                      >
                        View POD
                      </button>
                    ) : (
                      'Pending'
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
