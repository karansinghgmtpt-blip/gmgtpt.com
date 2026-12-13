import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
} from 'lucide-react';

export const MAX_BOOKING_DOCUMENTS = 12;
export const MAX_BOOKING_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const ACCEPTED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png', '.docx'];
const ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export interface StagedBookingDocument {
  id: string;
  file: File;
  prepProgress: number; // 0..100 while reading/preparing file locally
  ready: boolean;
}

export function formatDocumentSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  return dot >= 0 ? filename.slice(dot).toLowerCase() : '';
}

function getFileTypeLabel(filename: string): string {
  const ext = getFileExtension(filename).replace('.', '').toUpperCase();
  if (ext === 'JPEG') return 'JPG';
  return ext || 'FILE';
}

function isSupportedBookingFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  if (!ACCEPTED_EXTENSIONS.includes(ext)) return false;
  const mime = (file.type || '').toLowerCase();
  if (!mime) return true;
  if (ext === '.docx' && (mime === 'application/octet-stream' || mime === 'application/zip')) {
    return true;
  }
  return ACCEPTED_MIME_TYPES.has(mime);
}

interface BookingDocumentsUploaderProps {
  documents: StagedBookingDocument[];
  onChange: React.Dispatch<React.SetStateAction<StagedBookingDocument[]>>;
  submitting: boolean;
  uploadProgress: number | null; // 0..100 during active XHR submission
  isRtl?: boolean;
}

export function BookingDocumentsUploader({
  documents,
  onChange,
  submitting,
  uploadProgress,
  isRtl = false,
}: BookingDocumentsUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingDocId, setReplacingDocId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const dragDepthRef = useRef(0);

  // Clean up any active FileReader progress timers on unmount
  const readersRef = useRef<Set<FileReader>>(new Set());
  useEffect(() => {
    return () => {
      for (const reader of readersRef.current) {
        try {
          reader.abort();
        } catch {
          // Ignore abort errors
        }
      }
      readersRef.current.clear();
    };
  }, []);

  const stageFileWithProgress = (docId: string, file: File) => {
    try {
      const reader = new FileReader();
      readersRef.current.add(reader);
      reader.onprogress = (evt) => {
        if (evt.lengthComputable && evt.total > 0) {
          const pct = Math.min(99, Math.max(10, Math.round((evt.loaded / evt.total) * 100)));
          onChange((prev) =>
            prev.map((d) => (d.id === docId ? { ...d, prepProgress: pct } : d))
          );
        }
      };
      reader.onloadend = () => {
        readersRef.current.delete(reader);
        onChange((prev) =>
          prev.map((d) =>
            d.id === docId ? { ...d, prepProgress: 100, ready: true } : d
          )
        );
      };
      reader.onerror = () => {
        readersRef.current.delete(reader);
        onChange((prev) =>
          prev.map((d) =>
            d.id === docId ? { ...d, prepProgress: 100, ready: true } : d
          )
        );
      };
      reader.readAsArrayBuffer(file.slice(0, Math.min(file.size, 2 * 1024 * 1024)));
    } catch {
      onChange((prev) =>
        prev.map((d) =>
          d.id === docId ? { ...d, prepProgress: 100, ready: true } : d
        )
      );
    }
  };

  const validateSingleFile = (file: File): string | null => {
    if (!isSupportedBookingFile(file)) {
      return isRtl
        ? `نوع الملف "${file.name}" غير مدعوم. المسموح: PDF, JPG, PNG, DOCX.`
        : `Unsupported file type "${file.name}". Accepted formats: PDF, JPG, PNG, DOCX.`;
    }
    if (file.size <= 0) {
      return isRtl
        ? `الملف "${file.name}" فارغ ولا يمكن إرفاقه.`
        : `File "${file.name}" is empty and cannot be uploaded.`;
    }
    if (file.size > MAX_BOOKING_FILE_BYTES) {
      return isRtl
        ? `الملف "${file.name}" (${formatDocumentSize(file.size)}) يتجاوز الحد الأقصى 10 ميجابايت.`
        : `File "${file.name}" (${formatDocumentSize(file.size)}) exceeds the 10 MB size limit.`;
    }
    return null;
  };

  const handleIncomingFiles = (incomingList: FileList | File[]) => {
    const incoming = Array.from(incomingList || []);
    if (incoming.length === 0) return;

    const errors: string[] = [];
    const remainingSlots = Math.max(0, MAX_BOOKING_DOCUMENTS - documents.length);

    if (remainingSlots === 0) {
      setValidationError(
        isRtl
          ? 'الحد الأقصى هو 12 مستنداً لكل حجز. يرجى حذف مستند لإضافة ملف جديد.'
          : 'You have reached the limit of 12 documents per booking. Remove a file to add another.'
      );
      return;
    }

    let limitExceeded = false;
    const validFilesToAdd: StagedBookingDocument[] = [];

    for (const file of incoming) {
      const fileErr = validateSingleFile(file);
      if (fileErr) {
        errors.push(fileErr);
        continue;
      }

      if (validFilesToAdd.length >= remainingSlots) {
        limitExceeded = true;
        continue;
      }

      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

      validFilesToAdd.push({
        id,
        file,
        prepProgress: 15,
        ready: false,
      });
    }

    if (limitExceeded) {
      errors.unshift(
        isRtl
          ? 'الحد الأقصى هو 12 مستنداً لكل حجز. تم إيقاف الملفات الإضافية.'
          : 'Maximum limit is 12 documents per booking. Extra files were not added.'
      );
    }

    if (validFilesToAdd.length > 0) {
      onChange((prev) => [...prev, ...validFilesToAdd]);
      for (const item of validFilesToAdd) {
        stageFileWithProgress(item.id, item.file);
      }
    }

    setValidationError(errors.length > 0 ? errors.join(' ') : null);
  };

  const handleReplaceFile = (docId: string, file: File) => {
    const fileErr = validateSingleFile(file);
    if (fileErr) {
      setValidationError(fileErr);
      return;
    }
    setValidationError(null);
    onChange((prev) =>
      prev.map((d) =>
        d.id === docId ? { ...d, file, prepProgress: 15, ready: false } : d
      )
    );
    stageFileWithProgress(docId, file);
  };

  const handleRemoveFile = (docId: string) => {
    setValidationError(null);
    onChange((prev) => prev.filter((d) => d.id !== docId));
  };

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (submitting) return;
    dragDepthRef.current += 1;
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (submitting) return;
    if (e.dataTransfer?.files?.length) {
      handleIncomingFiles(e.dataTransfer.files);
    }
  };

  const countText = isRtl
    ? `تمت إضافة ${documents.length} من ${MAX_BOOKING_DOCUMENTS} مستندات`
    : `${documents.length} of ${MAX_BOOKING_DOCUMENTS} documents added`;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
        <div>
          <label className="block text-sm font-semibold text-[#10243A]">
            {isRtl ? 'تحميل المستندات (اختياري)' : 'Upload Documents (Optional)'}
          </label>
          <p className="text-xs text-slate-500 mt-0.5">
            {isRtl
              ? 'PDF, JPG, PNG, DOCX · حد أقصى 10 ميجابايت لكل ملف · يمكنك الإرسال بدون مستندات.'
              : 'PDF, JPG, PNG, DOCX · Max 10 MB per file · You can submit your booking with no files attached.'}
          </p>
        </div>
        <span
          aria-live="polite"
          className="text-xs font-mono font-semibold text-[#10243A] bg-[#F2F5F8] border border-slate-200 px-2.5 py-1 rounded self-start sm:self-auto tabular-nums whitespace-nowrap"
        >
          {countText}
        </span>
      </div>

      {/* Dropzone & Click-to-Browse */}
      <div
        role="button"
        tabIndex={submitting ? -1 : 0}
        aria-label={isRtl ? 'تحميل المستندات اختياري' : 'Upload documents optional'}
        onClick={() => !submitting && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (!submitting && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`rounded-lg border-2 border-dashed p-5 sm:p-6 text-center transition-colors ${
          submitting
            ? 'border-slate-200 bg-slate-50 opacity-70 cursor-not-allowed'
            : isDragging
            ? 'border-[#D6A83E] bg-amber-50/60 cursor-pointer'
            : 'border-slate-300 bg-[#F2F5F8] hover:border-[#10243A] cursor-pointer'
        }`}
      >
        <div className="mx-auto w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[#10243A] mb-2.5">
          <FileUp className="w-5 h-5" />
        </div>
        <p className="text-xs sm:text-sm font-semibold text-[#10243A]">
          {isRtl
            ? 'اسحب الملفات وأفلتها هنا، أو انقر لاختيار عدة ملفات'
            : 'Drag and drop files here, or click to browse'}
        </p>
        <p className="text-[11px] text-slate-500 mt-1">
          {isRtl
            ? 'يمكنك تحديد حتى 12 مستنداً دفعة واحدة (اختياري)'
            : 'Select multiple files at once · Up to 12 documents (optional)'}
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.jpg,.jpeg,.png,.docx,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(e) => {
          if (e.target.files?.length) {
            handleIncomingFiles(e.target.files);
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,.docx,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(e) => {
          const replacement = e.target.files?.[0];
          if (replacement && replacingDocId) {
            handleReplaceFile(replacingDocId, replacement);
          }
          setReplacingDocId(null);
          e.target.value = '';
        }}
        className="hidden"
      />

      {validationError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{validationError}</span>
        </div>
      )}

      {documents.length > 0 && (
        <ul className="space-y-2.5">
          {documents.map((doc) => {
            const typeLabel = getFileTypeLabel(doc.file.name);
            const isImage = typeLabel === 'JPG' || typeLabel === 'PNG';
            const activePct =
              submitting && uploadProgress !== null ? uploadProgress : doc.prepProgress;
            const showBar = !doc.ready || (submitting && uploadProgress !== null);

            return (
              <li
                key={doc.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-md bg-[#10243A] text-[#F3D48B] flex items-center justify-center shrink-0">
                    {isImage ? <ImageIcon className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-xs font-semibold text-[#10243A] truncate" title={doc.file.name}>
                        {doc.file.name}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 tabular-nums">
                      <span className="font-mono font-semibold text-slate-600">{typeLabel}</span>
                      <span>{formatDocumentSize(doc.file.size)}</span>
                      {submitting && uploadProgress !== null ? (
                        <span className="text-[#10243A] font-medium">
                          {uploadProgress < 100
                            ? isRtl
                              ? `جاري الرفع ${uploadProgress}%`
                              : `Uploading ${uploadProgress}%`
                            : isRtl
                            ? 'جاري الحفظ...'
                            : 'Verifying...'}
                        </span>
                      ) : doc.ready ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3 h-3" />
                          {isRtl ? 'جاهز للإرسال' : 'Ready'}
                        </span>
                      ) : (
                        <span className="text-[#10243A] font-medium">
                          {isRtl ? `جاري التحميل ${doc.prepProgress}%` : `Loading ${doc.prepProgress}%`}
                        </span>
                      )}
                    </div>

                    {showBar && (
                      <div
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={activePct}
                        className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden"
                      >
                        <div
                          className="h-full bg-[#D6A83E] transition-all duration-150"
                          style={{ width: `${activePct}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setReplacingDocId(doc.id);
                      replaceInputRef.current?.click();
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#10243A] disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'استبدال' : 'Replace'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleRemoveFile(doc.id)}
                    aria-label={isRtl ? `حذف ${doc.file.name}` : `Remove ${doc.file.name}`}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'حذف' : 'Remove'}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
