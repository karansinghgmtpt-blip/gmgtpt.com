import React, { useEffect, useId, useRef, useState } from 'react';
import { Camera, Loader2, Trash2, Upload } from 'lucide-react';
import { DriverAvatar } from './DriverAvatar';

export const ALLOWED_DRIVER_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_DRIVER_PHOTO_BYTES = 5 * 1024 * 1024;

export function validateDriverPhotoFile(file: File): string | null {
  if (!ALLOWED_DRIVER_PHOTO_TYPES.includes((file.type || '').toLowerCase())) {
    return 'Please choose a JPG, PNG, or WebP image.';
  }
  if (file.size <= 0) {
    return 'The selected image file is empty.';
  }
  if (file.size > MAX_DRIVER_PHOTO_BYTES) {
    return 'Photo must be 5 MB or smaller.';
  }
  return null;
}

export interface DriverPhotoUploaderProps {
  name?: string | null;
  currentPhotoUrl?: string | null;
  selectedFile?: File | null;
  onSelectFile?: (file: File | null) => void;
  onUploadNow?: (file: File) => Promise<void>;
  onRemove?: () => Promise<void>;
  uploading?: boolean;
  externalError?: string | null;
  label?: string;
  compact?: boolean;
  disabled?: boolean;
}

/**
 * Reusable driver photo picker/uploader with live preview, client-side validation
 * (JPG/PNG/WebP up to 5 MB), loading state, and accessible mobile-friendly controls.
 */
export function DriverPhotoUploader({
  name,
  currentPhotoUrl,
  selectedFile = null,
  onSelectFile,
  onUploadNow,
  onRemove,
  uploading = false,
  externalError = null,
  label = 'Driver Photo (JPG, PNG, or WebP · max 5 MB)',
  compact = false,
  disabled = false,
}: DriverPhotoUploaderProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setLocalPreview(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setLocalPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = '';
    setLocalError(null);
    if (!file) return;

    const validationError = validateDriverPhotoFile(file);
    if (validationError) {
      setLocalError(validationError);
      return;
    }

    if (onUploadNow) {
      const tempPreview = URL.createObjectURL(file);
      setLocalPreview(tempPreview);
      try {
        await onUploadNow(file);
        setLocalPreview(null);
      } catch (err: any) {
        setLocalError(err?.message || 'Photo upload failed. Please try again.');
        setLocalPreview(null);
      } finally {
        URL.revokeObjectURL(tempPreview);
      }
      return;
    }

    onSelectFile?.(file);
  };

  const displayError = localError || externalError;
  const effectivePhotoUrl = localPreview || currentPhotoUrl || null;

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      <label
        htmlFor={inputId}
        className="block text-xs font-semibold text-[#10243A]"
      >
        {label}
      </label>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-md border border-slate-200 bg-[#F8FAFC]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <DriverAvatar
              name={name}
              photoUrl={effectivePhotoUrl}
              size={compact ? 'lg' : 'xl'}
            />
            {uploading && (
              <div className="absolute inset-0 rounded-full bg-[#10243A]/70 flex items-center justify-center">
                <Loader2 className="w-5 h-5 text-[#D6A83E] animate-spin" />
              </div>
            )}
          </div>

          <div className="min-w-0 text-xs space-y-0.5">
            <p className="font-semibold text-[#10243A] truncate">
              {uploading
                ? 'Uploading photo...'
                : selectedFile
                  ? selectedFile.name
                  : currentPhotoUrl
                    ? 'Current driver photo'
                    : 'No photo uploaded yet'}
            </p>
            <p className="text-[11px] text-slate-500">
              {selectedFile
                ? `${(selectedFile.size / 1024).toFixed(0)} KB · Ready to upload`
                : 'JPG, PNG, or WebP · Max 5 MB · Stored securely in cloud storage'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={disabled || uploading}
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-md border border-[#10243A] bg-white hover:bg-slate-50 text-xs font-semibold text-[#10243A] cursor-pointer disabled:opacity-60 transition-colors"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : currentPhotoUrl || selectedFile ? (
              <Camera className="w-3.5 h-3.5 text-[#D6A83E]" />
            ) : (
              <Upload className="w-3.5 h-3.5 text-[#D6A83E]" />
            )}
            {uploading
              ? 'Uploading...'
              : currentPhotoUrl || selectedFile
                ? 'Replace Photo'
                : 'Upload Photo'}
          </button>

          {selectedFile && !onUploadNow && (
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => {
                setLocalError(null);
                onSelectFile?.(null);
              }}
              className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-rose-50 hover:border-rose-200 text-xs font-semibold text-slate-600 hover:text-rose-700 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          )}

          {!selectedFile && currentPhotoUrl && onRemove && (
            <button
              type="button"
              disabled={disabled || uploading}
              onClick={() => {
                setLocalError(null);
                void onRemove().catch((err: any) => {
                  setLocalError(err?.message || 'Unable to remove photo.');
                });
              }}
              className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-md border border-rose-200 bg-white hover:bg-rose-50 text-xs font-semibold text-rose-700 cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          )}
        </div>
      </div>

      {displayError && (
        <p
          role="alert"
          className="text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded px-2.5 py-1.5"
        >
          {displayError}
        </p>
      )}
    </div>
  );
}
