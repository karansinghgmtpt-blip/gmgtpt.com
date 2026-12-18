import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Eye,
  FileImage,
  FileText,
  FolderOpen,
  Link2,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { deleteObject, getBlob, getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { useAuth } from '../context/AuthContext';
import { auth, storage } from '../lib/firebase';
import { safeParseJson } from '../lib/http';
import { downloadInvoicePdf } from '../lib/pdf';
import { LetterAssemblyLoader } from './LetterAssemblyLoader';
import type {
  BookingRecord,
  CustomerDocumentCategory,
  CustomerDocumentRecord,
  InvoiceRecord,
  TripRecord,
} from '../types';

const DOCUMENT_CATEGORIES: CustomerDocumentCategory[] = [
  'Bill of Lading',
  'Invoice',
  'Proof of Delivery',
  'Customs & Packing',
  'Other',
];

const FOLDER_PRESETS = ['General', 'Import / Export', 'Port Clearance', 'Billing'];

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-AE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function getCategoryStyle(category: CustomerDocumentCategory): string {
  switch (category) {
    case 'Bill of Lading':
      return 'bg-sky-50 text-sky-900 border-sky-200';
    case 'Invoice':
      return 'bg-amber-50 text-amber-900 border-amber-200';
    case 'Proof of Delivery':
      return 'bg-emerald-50 text-emerald-900 border-emerald-200';
    case 'Customs & Packing':
      return 'bg-indigo-50 text-indigo-900 border-indigo-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

interface CustomerDocumentCenterProps {
  bookings: BookingRecord[];
  trips: TripRecord[];
  invoices: InvoiceRecord[];
  onDownloadAuthorizedFile: (folder: 'bookings' | 'pod', filename: string) => Promise<void>;
  onCountChange?: (count: number) => void;
}

export function CustomerDocumentCenter({
  bookings,
  trips,
  invoices,
  onDownloadAuthorizedFile,
  onCountChange,
}: CustomerDocumentCenterProps) {
  const { apiFetch } = useAuth();

  const [documents, setDocuments] = useState<CustomerDocumentRecord[]>([]);
  const [firebaseStorageAvailable, setFirebaseStorageAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters & organization state
  const [activeCategory, setActiveCategory] = useState<'All' | CustomerDocumentCategory>('All');
  const [activeFolder, setActiveFolder] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Upload form state
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<CustomerDocumentCategory>('Bill of Lading');
  const [docFolder, setDocFolder] = useState('General');
  const [docBookingId, setDocBookingId] = useState('');
  const [docTripId, setDocTripId] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Preview modal state
  const [previewDoc, setPreviewDoc] = useState<CustomerDocumentRecord | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Edit / organize modal state
  const [editingDoc, setEditingDoc] = useState<CustomerDocumentRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<CustomerDocumentCategory>('Bill of Lading');
  const [editFolder, setEditFolder] = useState('General');
  const [editBookingId, setEditBookingId] = useState('');
  const [editTripId, setEditTripId] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirmation modal state
  const [deletingDoc, setDeletingDoc] = useState<CustomerDocumentRecord | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch('/api/customer/documents');
      const data = await safeParseJson(res);
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load Document Center.');
      }
      const docs = (data.documents || []) as CustomerDocumentRecord[];
      setDocuments(docs);
      setFirebaseStorageAvailable(Boolean(data.firebaseStorageAvailable));
      onCountChange?.(docs.length);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Document Center.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, onCountChange]);

  useEffect(() => {
    void loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const folders = useMemo(() => {
    const set = new Set<string>(FOLDER_PRESETS);
    for (const d of documents) {
      if (d.folder) set.add(d.folder);
    }
    return Array.from(set);
  }, [documents]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: documents.length };
    for (const c of DOCUMENT_CATEGORIES) counts[c] = 0;
    for (const d of documents) {
      counts[d.category] = (counts[d.category] || 0) + 1;
    }
    return counts;
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((d) => {
      if (activeCategory !== 'All' && d.category !== activeCategory) return false;
      if (activeFolder !== 'All' && d.folder !== activeFolder) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.originalFilename.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.folder.toLowerCase().includes(q) ||
        (d.bookingRef || '').toLowerCase().includes(q) ||
        (d.tripRef || '').toLowerCase().includes(q) ||
        (d.notes || '').toLowerCase().includes(q)
      );
    });
  }, [documents, activeCategory, activeFolder, searchQuery]);

  const shipmentFiles = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      kind: 'Booking Attachment' | 'Proof of Delivery' | 'Invoice';
      refCode: string;
      subtitle: string;
      date: string;
      action: () => void;
    }> = [];

    for (const b of bookings) {
      const bookingDocs =
        b.documents && b.documents.length > 0
          ? b.documents
          : b.documentPath
          ? [
              {
                id: -b.id,
                bookingId: b.id,
                originalName: b.documentName || `${b.bookingRef} Attachment`,
                storedFilename: b.documentPath,
                mimeType: 'application/octet-stream',
                sizeBytes: 0,
                createdAt: b.createdAt,
              },
            ]
          : [];
      for (const doc of bookingDocs) {
        items.push({
          id: `bk-${b.id}-${doc.id}`,
          title: doc.originalName,
          kind: 'Booking Attachment',
          refCode: b.bookingRef,
          subtitle: `${b.pickupLocation} → ${b.deliveryLocation}`,
          date: b.loadingDate,
          action: () => void onDownloadAuthorizedFile('bookings', doc.storedFilename),
        });
      }
    }

    for (const t of trips) {
      if (t.podPhotoPath) {
        items.push({
          id: `pod-${t.id}`,
          title: `POD Photo (${t.tripRef})`,
          kind: 'Proof of Delivery',
          refCode: t.tripRef,
          subtitle: t.podNotes || `${t.pickupLocation} → ${t.deliveryLocation}`,
          date: t.deliveredAt ? t.deliveredAt.slice(0, 10) : t.scheduledDate,
          action: () => void onDownloadAuthorizedFile('pod', t.podPhotoPath!),
        });
      }
    }

    for (const inv of invoices) {
      items.push({
        id: `inv-${inv.id}`,
        title: `Invoice ${inv.invoiceNumber}`,
        kind: 'Invoice',
        refCode: inv.invoiceNumber,
        subtitle: `AED ${inv.totalAmountAed.toFixed(2)} · ${inv.status}`,
        date: inv.dueDate,
        action: () => downloadInvoicePdf(inv),
      });
    }

    return items;
  }, [bookings, trips, invoices, onDownloadAuthorizedFile]);

  const handleFilePick = (file: File | null) => {
    setError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const ext = file.name.includes('.') ? `.${file.name.split('.').pop()!.toLowerCase()}` : '';
    if (!ALLOWED_EXTENSIONS.has(ext) && !ALLOWED_MIME_TYPES.has(file.type)) {
      setError('Unsupported file type. Please choose a PDF, JPG, PNG, or WEBP document.');
      return;
    }
    if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
      setError('File size must be between 1 byte and 10 MB.');
      return;
    }
    setSelectedFile(file);
    if (!docTitle.trim()) {
      setDocTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const resetUploadForm = () => {
    setSelectedFile(null);
    setDocTitle('');
    setDocCategory('Bill of Lading');
    setDocFolder('General');
    setDocBookingId('');
    setDocTripId('');
    setDocNotes('');
    setUploadProgress(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const uploadViaVault = async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    form.append('title', docTitle.trim() || file.name.replace(/\.[^.]+$/, ''));
    form.append('category', docCategory);
    form.append('folder', docFolder.trim() || 'General');
    if (docBookingId) form.append('bookingId', docBookingId);
    if (docTripId) form.append('tripId', docTripId);
    if (docNotes.trim()) form.append('notes', docNotes.trim());

    const res = await apiFetch('/api/customer/documents', {
      method: 'POST',
      body: form,
    });
    const data = await safeParseJson(res);
    if (!res.ok) {
      throw new Error(data.error || 'Failed to upload document.');
    }
    return data.document as CustomerDocumentRecord;
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!selectedFile) {
      setError('Please select a document file to upload.');
      return;
    }

    setUploading(true);
    setUploadProgress(5);
    try {
      const fbUser = auth.currentUser;
      let uploadedSuccessfully = false;

      if (firebaseStorageAvailable && fbUser) {
        // Step 1: Security scan on server (magic-byte, EICAR, polyglot, PDF script checks)
        const inspectForm = new FormData();
        inspectForm.append('file', selectedFile);
        const inspectRes = await apiFetch('/api/customer/documents/inspect', {
          method: 'POST',
          body: inspectForm,
        });
        const inspectData = await safeParseJson(inspectRes);
        if (!inspectRes.ok) {
          throw new Error(inspectData.error || 'Document failed security inspection.');
        }

        const storagePath = `customers/${fbUser.uid}/documents/${inspectData.docUid}/${inspectData.safeOriginalName}`;
        try {
          const storageRef = ref(storage, storagePath);
          const task = uploadBytesResumable(storageRef, selectedFile, {
            contentType: inspectData.detectedMime || selectedFile.type,
            customMetadata: {
              docUid: inspectData.docUid,
              category: docCategory,
            },
          });

          await new Promise<void>((resolve, reject) => {
            task.on(
              'state_changed',
              (snapshot) => {
                if (snapshot.totalBytes > 0) {
                  const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 90) + 5;
                  setUploadProgress(Math.min(95, pct));
                }
              },
              (err) => reject(err),
              () => resolve()
            );
          });

          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          const regRes = await apiFetch('/api/customer/documents/firebase', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              docUid: inspectData.docUid,
              title: docTitle.trim() || selectedFile.name.replace(/\.[^.]+$/, ''),
              category: docCategory,
              folder: docFolder.trim() || 'General',
              originalFilename: inspectData.safeOriginalName,
              mimeType: inspectData.detectedMime || selectedFile.type,
              fileSizeBytes: inspectData.fileSizeBytes || selectedFile.size,
              storagePath,
              firebaseDownloadUrl: downloadUrl,
              bookingId: docBookingId ? Number(docBookingId) : null,
              tripId: docTripId ? Number(docTripId) : null,
              notes: docNotes.trim() || null,
            }),
          });
          const regData = await safeParseJson(regRes);
          if (!regRes.ok) {
            throw new Error(regData.error || 'Unable to register uploaded document.');
          }
          uploadedSuccessfully = true;
        } catch {
          // Seamless fallback to server document vault if Storage rules or bucket permissions reject client upload
          uploadedSuccessfully = false;
        }
      }

      if (!uploadedSuccessfully) {
        setUploadProgress(55);
        await uploadViaVault(selectedFile);
      }

      setUploadProgress(100);
      setNotice('Document uploaded and organized securely.');
      resetUploadForm();
      setShowUploadForm(false);
      await loadDocuments();
    } catch (err: any) {
      setError(err?.message || 'Unable to upload document.');
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const fetchDocumentBlob = async (doc: CustomerDocumentRecord): Promise<Blob> => {
    if (doc.storageProvider === 'firebase_storage') {
      try {
        return await getBlob(ref(storage, doc.storagePath));
      } catch {
        if (doc.firebaseDownloadUrl && doc.firebaseDownloadUrl.startsWith('https://firebasestorage.googleapis.com/')) {
          const resp = await fetch(doc.firebaseDownloadUrl);
          if (resp.ok) return await resp.blob();
        }
        throw new Error('Unable to retrieve document from Firebase Storage.');
      }
    }

    const res = await apiFetch(`/api/customer/documents/${doc.id}/file`);
    if (!res.ok) {
      const data = await safeParseJson(res).catch(() => ({}));
      throw new Error(data.error || 'Unable to retrieve document.');
    }
    return await res.blob();
  };

  const handleViewDocument = async (doc: CustomerDocumentRecord) => {
    setError(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setPreviewDoc(doc);
    setPreviewLoading(true);
    try {
      const blob = await fetchDocumentBlob(doc);
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
    } catch (err: any) {
      setError(err?.message || 'Unable to open document preview.');
      setPreviewDoc(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleDownloadDocument = async (doc: CustomerDocumentRecord) => {
    setError(null);
    try {
      const blob = await fetchDocumentBlob(doc);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalFilename || `${doc.title}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.message || 'Unable to download document.');
    }
  };

  const openEditModal = (doc: CustomerDocumentRecord) => {
    setEditingDoc(doc);
    setEditTitle(doc.title);
    setEditCategory(doc.category);
    setEditFolder(doc.folder || 'General');
    setEditBookingId(doc.bookingId ? String(doc.bookingId) : '');
    setEditTripId(doc.tripId ? String(doc.tripId) : '');
    setEditNotes(doc.notes || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDoc) return;
    setSavingEdit(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/customer/documents/${editingDoc.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editTitle.trim(),
          category: editCategory,
          folder: editFolder.trim() || 'General',
          bookingId: editBookingId ? Number(editBookingId) : null,
          tripId: editTripId ? Number(editTripId) : null,
          notes: editNotes.trim() || null,
        }),
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to update document.');
      setEditingDoc(null);
      setNotice('Document details updated.');
      await loadDocuments();
    } catch (err: any) {
      setError(err?.message || 'Unable to update document.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDoc) return;
    setDeletingBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch(`/api/customer/documents/${deletingDoc.id}`, {
        method: 'DELETE',
      });
      const data = await safeParseJson(res);
      if (!res.ok) throw new Error(data.error || 'Unable to delete document.');

      if (deletingDoc.storageProvider === 'firebase_storage' && auth.currentUser) {
        try {
          await deleteObject(ref(storage, deletingDoc.storagePath));
        } catch {
          // Ignore if already removed or inaccessible
        }
      }

      if (previewDoc?.id === deletingDoc.id) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setPreviewDoc(null);
        setPreviewUrl(null);
      }

      setDeletingDoc(null);
      setNotice('Document deleted permanently.');
      await loadDocuments();
    } catch (err: any) {
      setError(err?.message || 'Unable to delete document.');
    } finally {
      setDeletingBusy(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-[#D6A83E]" />
            <h2 className="font-display font-bold text-lg text-[#10243A]">
              Document Center
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Upload, view, and organize Bills of Lading, Invoices, Proofs of Delivery, and customs files linked to your shipments.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowUploadForm((prev) => !prev);
          }}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer shrink-0"
        >
          {showUploadForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {showUploadForm ? 'Close Uploader' : 'Upload Document'}
        </button>
      </div>

      {/* Feedback alerts */}
      {error && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-md flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs rounded-md flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Upload Form */}
      {showUploadForm && (
        <form
          onSubmit={handleUploadSubmit}
          className="p-5 bg-[#F8FAFC] border border-slate-200 rounded-lg space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-[#10243A]">
              Add Delivery Document
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              PDF, JPG, PNG, WEBP · Max 10 MB
            </span>
          </div>

          {/* Drag & drop zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer.files?.[0] || null;
              handleFilePick(file);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-5 text-center cursor-pointer transition-colors ${
              dragActive
                ? 'border-[#D6A83E] bg-amber-50/40'
                : 'border-slate-300 bg-white hover:border-[#10243A]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
              className="hidden"
            />
            <Upload className="w-6 h-6 text-[#10243A] mx-auto mb-2" />
            {selectedFile ? (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#10243A]">{selectedFile.name}</p>
                <p className="text-[11px] text-slate-500">
                  {formatFileSize(selectedFile.size)} · Click to choose a different file
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#10243A]">
                  Drag and drop your document here, or click to browse
                </p>
                <p className="text-[11px] text-slate-500">
                  Scanned for file integrity and malware before storage
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Document Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g. Jebel Ali BL #4421"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Category *
              </label>
              <select
                value={docCategory}
                onChange={(e) => setDocCategory(e.target.value as CustomerDocumentCategory)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
              >
                {DOCUMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Folder
              </label>
              <input
                type="text"
                list="gmg-doc-folders"
                maxLength={60}
                value={docFolder}
                onChange={(e) => setDocFolder(e.target.value)}
                placeholder="General"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
              />
              <datalist id="gmg-doc-folders">
                {folders.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Link to Booking (Optional)
              </label>
              <select
                value={docBookingId}
                onChange={(e) => setDocBookingId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="">No booking linked</option>
                {bookings.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.bookingRef} ({b.pickupLocation} → {b.deliveryLocation})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Link to Trip (Optional)
              </label>
              <select
                value={docTripId}
                onChange={(e) => setDocTripId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="">No trip linked</option>
                {trips.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.tripRef} ({t.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#10243A] mb-1">
                Notes (Optional)
              </label>
              <input
                type="text"
                maxLength={600}
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
                placeholder="Container seal #, customs notes..."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
              />
            </div>
          </div>

          {uploadProgress !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-medium text-slate-600">
                <span>Uploading and verifying document...</span>
                <span className="font-mono">{uploadProgress}%</span>
              </div>
              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#10243A] transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={uploading}
              onClick={() => {
                resetUploadForm();
                setShowUploadForm(false);
              }}
              className="px-4 py-2 border border-slate-300 text-xs font-semibold text-slate-700 rounded-md hover:bg-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || !selectedFile}
              className="px-5 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] disabled:opacity-50 cursor-pointer"
            >
              {uploading ? 'Uploading...' : 'Save to Document Center'}
            </button>
          </div>
        </form>
      )}

      {/* Filters Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['All', ...DOCUMENT_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold border cursor-pointer transition-colors ${
                activeCategory === cat
                  ? 'bg-[#10243A] text-white border-[#10243A]'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-[#10243A]'
              }`}
            >
              {cat} ({categoryCounts[cat] ?? 0})
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={activeFolder}
            onChange={(e) => setActiveFolder(e.target.value)}
            aria-label="Filter by folder"
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700"
          >
            <option value="All">All Folders</option>
            {folders.map((f) => (
              <option key={f} value={f}>
                Folder: {f}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, booking ref..."
              className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            />
          </div>
        </div>
      </div>

      {/* Document Grid / List */}
      {loading ? (
        <div className="py-12 flex items-center justify-center">
          <LetterAssemblyLoader size="md" theme="light" label="Loading your Document Center..." />
        </div>
      ) : filteredDocuments.length === 0 ? (
        <div className="border border-dashed border-slate-300 rounded-lg p-10 text-center space-y-3 bg-[#F8FAFC]">
          <FolderOpen className="w-9 h-9 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#10243A]">
              {documents.length === 0
                ? 'Your Document Center is empty'
                : 'No documents match your active filter'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {documents.length === 0
                ? 'Upload Bills of Lading, Invoices, and Proofs of Delivery to keep all your container shipment paperwork organized in one secure place.'
                : 'Try clearing the search box or switching category/folder filters.'}
            </p>
          </div>
          {documents.length === 0 && !showUploadForm && (
            <button
              type="button"
              onClick={() => setShowUploadForm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload First Document
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDocuments.map((doc) => {
            const isPdf = doc.mimeType === 'application/pdf';
            return (
              <div
                key={doc.id}
                className="border border-slate-200 rounded-lg p-4 bg-white hover:border-slate-300 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-md bg-[#F2F5F8] border border-slate-200 flex items-center justify-center shrink-0">
                    {isPdf ? (
                      <FileText className="w-5 h-5 text-[#10243A]" />
                    ) : (
                      <FileImage className="w-5 h-5 text-[#10243A]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-sm text-[#10243A] truncate">
                        {doc.title}
                      </h3>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold border rounded ${getCategoryStyle(
                          doc.category
                        )}`}
                      >
                        {doc.category}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 truncate">
                      {doc.originalFilename} · {formatFileSize(doc.fileSizeBytes)} ·{' '}
                      {formatShortDate(doc.createdAt)}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 rounded text-slate-700">
                        <FolderOpen className="w-3 h-3" />
                        {doc.folder}
                      </span>
                      {doc.bookingRef && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 rounded font-mono text-[#10243A]">
                          <Link2 className="w-3 h-3" />
                          {doc.bookingRef}
                        </span>
                      )}
                      {doc.tripRef && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 rounded font-mono text-[#10243A]">
                          <Link2 className="w-3 h-3" />
                          {doc.tripRef}
                        </span>
                      )}
                    </div>

                    {doc.notes && (
                      <p className="text-xs text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-100">
                        {doc.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => void handleViewDocument(doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadDocument(doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Organize
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingDoc(doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-rose-200 rounded text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Auto-linked Shipment Files from Bookings / Trips / Invoices */}
      {shipmentFiles.length > 0 && (
        <div className="border-t border-slate-200 pt-6 space-y-3">
          <div>
            <h3 className="font-display font-bold text-sm text-[#10243A]">
              Shipment & Billing Records ({shipmentFiles.length})
            </h3>
            <p className="text-xs text-slate-500">
              Official invoices, booking attachments, and driver Proofs of Delivery issued across your shipments.
            </p>
          </div>
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white">
            {shipmentFiles.map((item) => (
              <div
                key={item.id}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#10243A]">{item.title}</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {item.kind}
                    </span>
                  </div>
                  <p className="text-slate-500">
                    <span className="font-mono text-[#10243A]">{item.refCode}</span> · {item.subtitle} ·{' '}
                    {item.date}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={item.action}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="font-display font-bold text-sm text-[#10243A] truncate">
                  {previewDoc.title}
                </h3>
                <p className="text-[11px] text-slate-500 truncate">
                  {previewDoc.category} · {previewDoc.originalFilename} ·{' '}
                  {formatFileSize(previewDoc.fileSizeBytes)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownloadDocument(previewDoc)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 rounded text-xs font-semibold text-[#10243A] hover:bg-slate-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (previewUrl) URL.revokeObjectURL(previewUrl);
                    setPreviewUrl(null);
                    setPreviewDoc(null);
                  }}
                  className="p-1.5 text-slate-500 hover:text-[#10243A] cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 p-4 overflow-auto flex items-center justify-center min-h-[420px]">
              {previewLoading || !previewUrl ? (
                <LetterAssemblyLoader size="md" theme="light" label="Loading secure document preview..." />
              ) : previewDoc.mimeType === 'application/pdf' ? (
                <iframe
                  src={previewUrl}
                  title={previewDoc.title}
                  className="w-full h-[68vh] bg-white rounded border border-slate-200"
                />
              ) : (
                <img
                  src={previewUrl}
                  alt={previewDoc.title}
                  className="max-w-full max-h-[68vh] object-contain rounded border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Organize / Edit Modal */}
      {editingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-lg border border-slate-200 max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display font-bold text-base text-[#10243A]">
                Organize Document
              </h3>
              <button
                type="button"
                onClick={() => setEditingDoc(null)}
                className="text-slate-500 hover:text-[#10243A] cursor-pointer"
                aria-label="Close edit modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#10243A] mb-1">
                  Document Title *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1">
                    Category *
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as CustomerDocumentCategory)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    {DOCUMENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1">
                    Folder
                  </label>
                  <input
                    type="text"
                    list="gmg-doc-folders-edit"
                    maxLength={60}
                    value={editFolder}
                    onChange={(e) => setEditFolder(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                  <datalist id="gmg-doc-folders-edit">
                    {folders.map((f) => (
                      <option key={f} value={f} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1">
                    Linked Booking
                  </label>
                  <select
                    value={editBookingId}
                    onChange={(e) => setEditBookingId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="">None</option>
                    {bookings.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.bookingRef}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#10243A] mb-1">
                    Linked Trip
                  </label>
                  <select
                    value={editTripId}
                    onChange={(e) => setEditTripId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value="">None</option>
                    {trips.map((t) => (
                      <option key={t.id} value={String(t.id)}>
                        {t.tripRef}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#10243A] mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingDoc(null)}
                className="px-4 py-2 border border-slate-300 text-xs font-semibold text-slate-700 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="font-display font-bold text-base text-[#10243A]">
              Delete Document?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              This will permanently remove{' '}
              <span className="font-semibold text-[#10243A]">{deletingDoc.title}</span> (
              {deletingDoc.originalFilename}) from your Document Center.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setDeletingDoc(null)}
                className="px-4 py-2 border border-slate-300 text-xs font-semibold text-slate-700 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Keep Document
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 bg-rose-700 text-white text-xs font-semibold rounded-md hover:bg-rose-800 cursor-pointer"
              >
                {deletingBusy ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
