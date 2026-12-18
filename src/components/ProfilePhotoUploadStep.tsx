import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Move,
  RefreshCw,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { LetterAssemblyLoader } from './LetterAssemblyLoader';

export interface UploadedPhotoResult {
  serverUrl: string;
  previewObjectUrl: string;
}

interface ProfilePhotoUploadStepProps {
  onProgressChange: (progress: number, phase: 'idle' | 'uploading' | 'complete' | 'error', previewUrl: string | null) => void;
  onUploadComplete: (result: UploadedPhotoResult) => void;
  onPhotoReset?: () => void;
  disabled?: boolean;
}

interface SelectedImageMeta {
  objectUrl: string;
  filename: string;
  fileSizeBytes: number;
  naturalWidth: number;
  naturalHeight: number;
}

const MAX_PRE_CROP_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i;
const MIN_ZOOM = 1.0;
const MAX_ZOOM = 3.0;
const DEFAULT_ZOOM = 1.5;
const EXPORT_SIZE_PX = 512;

function formatBytesToMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

function formatReadableFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function computeCoverImageRect(
  naturalWidth: number,
  naturalHeight: number,
  viewportSize: number,
  zoom: number,
  panFracX: number,
  panFracY: number
) {
  const baseScale = Math.max(viewportSize / naturalWidth, viewportSize / naturalHeight);
  const drawW = naturalWidth * baseScale * zoom;
  const drawH = naturalHeight * baseScale * zoom;
  const maxFracX = Math.max(0, (drawW - viewportSize) / (2 * viewportSize));
  const maxFracY = Math.max(0, (drawH - viewportSize) / (2 * viewportSize));
  const clampedFracX = Math.max(-maxFracX, Math.min(maxFracX, panFracX));
  const clampedFracY = Math.max(-maxFracY, Math.min(maxFracY, panFracY));
  const drawX = (viewportSize - drawW) / 2 + clampedFracX * viewportSize;
  const drawY = (viewportSize - drawH) / 2 + clampedFracY * viewportSize;

  return {
    drawW,
    drawH,
    drawX,
    drawY,
    clampedFracX,
    clampedFracY,
    maxFracX,
    maxFracY,
  };
}

function ThumbnailPreview({
  label,
  sizePx,
  image,
  zoom,
  panFracX,
  panFracY,
}: {
  label: string;
  sizePx: number;
  image: SelectedImageMeta;
  zoom: number;
  panFracX: number;
  panFracY: number;
}) {
  const metrics = computeCoverImageRect(
    image.naturalWidth,
    image.naturalHeight,
    sizePx,
    zoom,
    panFracX,
    panFracY
  );

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        style={{ width: sizePx, height: sizePx }}
        className="relative rounded-full overflow-hidden border border-slate-200 bg-slate-100 shadow-xs shrink-0"
      >
        <img
          src={image.objectUrl}
          alt={`${label} crop preview`}
          draggable={false}
          style={{
            position: 'absolute',
            width: `${metrics.drawW}px`,
            height: `${metrics.drawH}px`,
            maxWidth: 'none',
            left: `${metrics.drawX}px`,
            top: `${metrics.drawY}px`,
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        />
      </div>
      <span className="text-[11px] font-medium text-slate-600">{label}</span>
    </div>
  );
}

export function ProfilePhotoUploadStep({
  onProgressChange,
  onUploadComplete,
  onPhotoReset,
  disabled = false,
}: ProfilePhotoUploadStepProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dropZoneRef = useRef<HTMLDivElement | null>(null);
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const modalBoxRef = useRef<HTMLDivElement | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const croppedBlobRef = useRef<Blob | null>(null);
  const croppedPreviewUrlRef = useRef<string | null>(null);
  const selectedObjectUrlRef = useRef<string | null>(null);

  const [isDragOver, setIsDragOver] = useState(false);
  const [shakeTrigger, setShakeTrigger] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [uploadPhase, setUploadPhase] = useState<'idle' | 'uploading' | 'complete' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [savedPreviewUrl, setSavedPreviewUrl] = useState<string | null>(null);

  // Crop modal state
  const [cropImage, setCropImage] = useState<SelectedImageMeta | null>(null);
  const [isModalClosing, setIsModalClosing] = useState(false);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [panFracX, setPanFracX] = useState(0);
  const [panFracY, setPanFracY] = useState(0);
  const [stageSizePx, setStageSizePx] = useState(264);

  // Flying avatar overlay state
  const [flyState, setFlyState] = useState<{
    src: string;
    startLeft: number;
    startTop: number;
    startSize: number;
    dx: number;
    dy: number;
    scale: number;
    active: boolean;
  } | null>(null);

  // Pointer & pinch tracking
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragOriginRef = useRef<{
    pointerX: number;
    pointerY: number;
    startFracX: number;
    startFracY: number;
  } | null>(null);
  const pinchStartRef = useRef<{ distance: number; startZoom: number } | null>(null);

  const cleanupSelectedObjectUrl = useCallback(() => {
    if (selectedObjectUrlRef.current) {
      URL.revokeObjectURL(selectedObjectUrlRef.current);
      selectedObjectUrlRef.current = null;
    }
  }, []);

  const cleanupCroppedPreviewUrl = useCallback(() => {
    if (croppedPreviewUrlRef.current) {
      URL.revokeObjectURL(croppedPreviewUrlRef.current);
      croppedPreviewUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      xhrRef.current?.abort();
      cleanupSelectedObjectUrl();
      cleanupCroppedPreviewUrl();
    };
  }, [cleanupSelectedObjectUrl, cleanupCroppedPreviewUrl]);

  // Measure crop stage box size dynamically for accurate responsiveness
  useEffect(() => {
    if (!cropImage || !cropStageRef.current) return;
    const updateSize = () => {
      if (!cropStageRef.current) return;
      const rect = cropStageRef.current.getBoundingClientRect();
      if (rect.width > 80) {
        setStageSizePx(rect.width);
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [cropImage]);

  const triggerErrorShake = useCallback((message: string) => {
    setErrorMsg(message);
    setShakeTrigger((prev) => prev + 1);
  }, []);

  const closeCropModal = useCallback(
    (skipFade = false) => {
      const finalize = () => {
        setCropImage(null);
        setIsModalClosing(false);
        cleanupSelectedObjectUrl();
      };
      if (skipFade || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        finalize();
      } else {
        setIsModalClosing(true);
        window.setTimeout(finalize, 200);
      }
    },
    [cleanupSelectedObjectUrl]
  );

  // Clamp pan values smoothly whenever zoom changes
  const updateZoomClamped = useCallback(
    (nextZoomRaw: number) => {
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoomRaw.toFixed(2))));
      setZoom(nextZoom);
      if (cropImage) {
        const clamped = computeCoverImageRect(
          cropImage.naturalWidth,
          cropImage.naturalHeight,
          stageSizePx,
          nextZoom,
          panFracX,
          panFracY
        );
        setPanFracX(clamped.clampedFracX);
        setPanFracY(clamped.clampedFracY);
      }
    },
    [cropImage, panFracX, panFracY, stageSizePx]
  );

  // Modal keyboard controls (Escape, Arrow nudging, +/- zoom) + initial focus
  useEffect(() => {
    if (!cropImage) return;
    modalBoxRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeCropModal(false);
        return;
      }

      const activeTag = document.activeElement?.tagName.toLowerCase();
      if (activeTag === 'input') return;

      const nudgeStep = 0.03;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const deltaX = e.key === 'ArrowLeft' ? -nudgeStep : e.key === 'ArrowRight' ? nudgeStep : 0;
        const deltaY = e.key === 'ArrowUp' ? -nudgeStep : e.key === 'ArrowDown' ? nudgeStep : 0;
        const next = computeCoverImageRect(
          cropImage.naturalWidth,
          cropImage.naturalHeight,
          stageSizePx,
          zoom,
          panFracX + deltaX,
          panFracY + deltaY
        );
        setPanFracX(next.clampedFracX);
        setPanFracY(next.clampedFracY);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        updateZoomClamped(zoom + 0.1);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        updateZoomClamped(zoom - 0.1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cropImage, zoom, panFracX, panFracY, stageSizePx, closeCropModal, updateZoomClamped]);

  const handleFileChosen = useCallback(
    (file: File | undefined | null) => {
      if (!file || disabled) return;
      setErrorMsg(null);

      const isImageMime = file.type ? file.type.startsWith('image/') : false;
      const isImageExt = ALLOWED_IMAGE_EXT.test(file.name || '');
      if (!isImageMime && !isImageExt) {
        triggerErrorShake('Please select a valid image file (JPG, PNG, or WEBP).');
        return;
      }

      if (file.size > MAX_PRE_CROP_BYTES) {
        triggerErrorShake(
          `Photo is ${formatReadableFileSize(file.size)}. Maximum allowed size before cropping is 10 MB.`
        );
        return;
      }

      const objectUrl = URL.createObjectURL(file);
      const probe = new Image();
      probe.onload = () => {
        cleanupSelectedObjectUrl();
        selectedObjectUrlRef.current = objectUrl;
        setZoom(DEFAULT_ZOOM);
        setPanFracX(0);
        setPanFracY(0);
        setIsModalClosing(false);
        setCropImage({
          objectUrl,
          filename: file.name,
          fileSizeBytes: file.size,
          naturalWidth: probe.naturalWidth || 512,
          naturalHeight: probe.naturalHeight || 512,
        });
      };
      probe.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        triggerErrorShake('This image could not be decoded. Please try another JPG, PNG, or WEBP photo.');
      };
      probe.src = objectUrl;
    },
    [cleanupSelectedObjectUrl, disabled, triggerErrorShake]
  );

  // Pointer dragging + 2-finger pinch-to-zoom on crop stage
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropImage) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      dragOriginRef.current = {
        pointerX: e.clientX,
        pointerY: e.clientY,
        startFracX: panFracX,
        startFracY: panFracY,
      };
      pinchStartRef.current = null;
    } else if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { distance: Math.max(1, dist), startZoom: zoom };
      dragOriginRef.current = null;
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropImage || !activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ratio = dist / pinchStartRef.current.distance;
      updateZoomClamped(pinchStartRef.current.startZoom * ratio);
      return;
    }

    if (activePointersRef.current.size === 1 && dragOriginRef.current) {
      const dx = e.clientX - dragOriginRef.current.pointerX;
      const dy = e.clientY - dragOriginRef.current.pointerY;
      const nextFracX = dragOriginRef.current.startFracX + dx / Math.max(1, stageSizePx);
      const nextFracY = dragOriginRef.current.startFracY + dy / Math.max(1, stageSizePx);
      const metrics = computeCoverImageRect(
        cropImage.naturalWidth,
        cropImage.naturalHeight,
        stageSizePx,
        zoom,
        nextFracX,
        nextFracY
      );
      setPanFracX(metrics.clampedFracX);
      setPanFracY(metrics.clampedFracY);
    }
  };

  const handleStagePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (activePointersRef.current.size === 1) {
      const remaining = Array.from(activePointersRef.current.values())[0];
      dragOriginRef.current = {
        pointerX: remaining.x,
        pointerY: remaining.y,
        startFracX: panFracX,
        startFracY: panFracY,
      };
    } else if (activePointersRef.current.size === 0) {
      dragOriginRef.current = null;
    }
  };

  // Real XMLHttpRequest multipart upload with real upload.onprogress bytes
  const executeAvatarUpload = useCallback(
    (blob: Blob, previewUrl: string) => {
      xhrRef.current?.abort();
      setErrorMsg(null);
      setUploadPhase('uploading');
      setProgress(0);
      setUploadedBytes(0);
      setTotalBytes(blob.size);
      onProgressChange(0, 'uploading', previewUrl);

      const ext = blob.type === 'image/jpeg' ? 'jpg' : 'webp';
      const formData = new FormData();
      formData.append('avatar', blob, `profile-avatar.${ext}`);

      const xhr = new XMLHttpRequest();
      xhrRef.current = xhr;

      xhr.open('POST', '/api/auth/upload-avatar', true);
      xhr.withCredentials = true;
      xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');

      xhr.upload.onprogress = (evt) => {
        if (!evt.lengthComputable && blob.size <= 0) return;
        const total = evt.lengthComputable && evt.total > 0 ? evt.total : blob.size;
        const ratio = total > 0 ? Math.min(1, Math.max(0, evt.loaded / total)) : 0;
        setUploadedBytes(Math.min(total, evt.loaded));
        setTotalBytes(total);
        setProgress(ratio);
        onProgressChange(ratio, 'uploading', previewUrl);
      };

      xhr.onload = () => {
        xhrRef.current = null;
        let parsed: any = null;
        try {
          parsed = JSON.parse(xhr.responseText || '{}');
        } catch {
          parsed = null;
        }

        if (xhr.status >= 200 && xhr.status < 300 && parsed?.url) {
          setProgress(1);
          setUploadedBytes(blob.size);
          setTotalBytes(blob.size);
          setUploadPhase('complete');
          setSavedPreviewUrl(previewUrl);
          onProgressChange(1, 'complete', previewUrl);
          onUploadComplete({
            serverUrl: parsed.url,
            previewObjectUrl: previewUrl,
          });
        } else {
          const message =
            parsed?.error || `Upload failed with status ${xhr.status}. Please retry.`;
          setUploadPhase('error');
          onProgressChange(0, 'error', previewUrl);
          triggerErrorShake(message);
        }
      };

      xhr.onerror = () => {
        xhrRef.current = null;
        setUploadPhase('error');
        onProgressChange(0, 'error', previewUrl);
        triggerErrorShake('Network connection interrupted during upload. Click Retry to send again.');
      };

      xhr.onabort = () => {
        xhrRef.current = null;
        setUploadPhase('idle');
        setProgress(0);
        setUploadedBytes(0);
        setTotalBytes(0);
        setSavedPreviewUrl(null);
        onProgressChange(0, 'idle', null);
        onPhotoReset?.();
      };

      xhr.send(formData);
    },
    [onPhotoReset, onProgressChange, onUploadComplete, triggerErrorShake]
  );

  // Export 512x512 square WebP (fallback JPEG) at quality 0.9 + run measured fly transition
  const handleSaveCrop = async () => {
    if (!cropImage) return;

    const modalRect = cropStageRef.current?.getBoundingClientRect();
    const dropRect = dropZoneRef.current?.getBoundingClientRect();

    const imgEl = new Image();
    imgEl.src = cropImage.objectUrl;
    await new Promise<void>((resolve, reject) => {
      if (imgEl.complete) resolve();
      else {
        imgEl.onload = () => resolve();
        imgEl.onerror = () => reject(new Error('Image export failed'));
      }
    });

    const canvas = document.createElement('canvas');
    canvas.width = EXPORT_SIZE_PX;
    canvas.height = EXPORT_SIZE_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      triggerErrorShake('Canvas crop unavailable in this browser.');
      return;
    }

    const metrics = computeCoverImageRect(
      cropImage.naturalWidth,
      cropImage.naturalHeight,
      EXPORT_SIZE_PX,
      zoom,
      panFracX,
      panFracY
    );

    ctx.clearRect(0, 0, EXPORT_SIZE_PX, EXPORT_SIZE_PX);
    ctx.save();
    ctx.beginPath();
    ctx.arc(EXPORT_SIZE_PX / 2, EXPORT_SIZE_PX / 2, EXPORT_SIZE_PX / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(imgEl, metrics.drawX, metrics.drawY, metrics.drawW, metrics.drawH);
    ctx.restore();

    const exportBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        (webpBlob) => {
          if (webpBlob && webpBlob.type === 'image/webp') {
            resolve(webpBlob);
            return;
          }
          // JPEG fallback if WebP unsupported: paint white backing under circle
          const fallbackCanvas = document.createElement('canvas');
          fallbackCanvas.width = EXPORT_SIZE_PX;
          fallbackCanvas.height = EXPORT_SIZE_PX;
          const fctx = fallbackCanvas.getContext('2d');
          if (!fctx) {
            resolve(webpBlob);
            return;
          }
          fctx.fillStyle = '#ffffff';
          fctx.fillRect(0, 0, EXPORT_SIZE_PX, EXPORT_SIZE_PX);
          fctx.drawImage(canvas, 0, 0);
          fallbackCanvas.toBlob((jpgBlob) => resolve(jpgBlob), 'image/jpeg', 0.9);
        },
        'image/webp',
        0.9
      );
    });

    if (!exportBlob) {
      triggerErrorShake('Unable to encode cropped image.');
      return;
    }

    cleanupCroppedPreviewUrl();
    const previewUrl = URL.createObjectURL(exportBlob);
    croppedBlobRef.current = exportBlob;
    croppedPreviewUrlRef.current = previewUrl;
    setSavedPreviewUrl(previewUrl);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    closeCropModal(false);

    if (!reducedMotion && modalRect && dropRect && modalRect.width > 0 && dropRect.width > 0) {
      const startCenterX = modalRect.left + modalRect.width / 2;
      const startCenterY = modalRect.top + modalRect.height / 2;
      const targetCenterX = dropRect.left + dropRect.width / 2;
      const targetCenterY = dropRect.top + dropRect.height / 2;
      const dx = targetCenterX - startCenterX;
      const dy = targetCenterY - startCenterY;
      const scale = dropRect.width / modalRect.width;

      setFlyState({
        src: previewUrl,
        startLeft: modalRect.left,
        startTop: modalRect.top,
        startSize: modalRect.width,
        dx,
        dy,
        scale,
        active: false,
      });

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setFlyState((prev) => (prev ? { ...prev, active: true } : null));
        });
      });

      window.setTimeout(() => {
        setFlyState(null);
      }, 520);
    }

    executeAvatarUpload(exportBlob, previewUrl);
  };

  const handleRetryUpload = () => {
    if (!croppedBlobRef.current || !croppedPreviewUrlRef.current) {
      fileInputRef.current?.click();
      return;
    }
    executeAvatarUpload(croppedBlobRef.current, croppedPreviewUrlRef.current);
  };

  const handleCancelUpload = () => {
    xhrRef.current?.abort();
  };

  // Ring geometry (radius 44 around 96px zone inside 104px SVG viewBox)
  const ringRadius = 47;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progress);

  const stageMetrics = cropImage
    ? computeCoverImageRect(
        cropImage.naturalWidth,
        cropImage.naturalHeight,
        stageSizePx,
        zoom,
        panFracX,
        panFracY
      )
    : null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-4">
        {/* Circular Drop Zone */}
        <div
          key={shakeTrigger}
          ref={dropZoneRef}
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-label={
            uploadPhase === 'complete'
              ? 'Change uploaded profile photo'
              : 'Add profile photo — click to browse or drag and drop'
          }
          onClick={() => {
            if (!disabled && uploadPhase !== 'uploading') {
              fileInputRef.current?.click();
            }
          }}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !disabled && uploadPhase !== 'uploading') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            if (!disabled && uploadPhase !== 'uploading') setIsDragOver(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled && uploadPhase !== 'uploading') setIsDragOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDragOver(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            if (!disabled && uploadPhase !== 'uploading') {
              handleFileChosen(e.dataTransfer.files?.[0]);
            }
          }}
          style={{
            transform: isDragOver ? 'scale(1.03)' : undefined,
            transition: 'transform var(--gmg-dur-hover) var(--gmg-ease-out), box-shadow var(--gmg-dur-hover) var(--gmg-ease-out)',
          }}
          className={[
            'relative w-24 h-24 rounded-full shrink-0 flex items-center justify-center select-none cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A83E] focus-visible:ring-offset-2',
            isDragOver
              ? 'shadow-[0_0_0_6px_rgba(214,168,62,0.22)] bg-[#F7F2E3]'
              : uploadPhase === 'error' || errorMsg
              ? 'gmg-dropzone-shake bg-rose-50/80 shadow-[0_0_0_3px_rgba(225,29,72,0.22)]'
              : 'bg-[#F2F5F8] hover:bg-[#EAEFF5]',
          ].join(' ')}
        >
          {/* SVG Dashed Ring (Idle & Drag-over) + Progress Ring */}
          <svg
            viewBox="0 0 100 100"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <circle
              cx="50"
              cy="50"
              r={ringRadius}
              fill="none"
              stroke={
                errorMsg || uploadPhase === 'error'
                  ? '#E11D48'
                  : isDragOver
                  ? '#D6A83E'
                  : uploadPhase === 'complete'
                  ? '#10B981'
                  : '#CBD5E1'
              }
              strokeWidth={isDragOver ? '2.5' : '1.75'}
              strokeDasharray={uploadPhase === 'idle' ? '5 4' : undefined}
              className={isDragOver && uploadPhase === 'idle' ? 'gmg-dropzone-ring-spin' : undefined}
            />
            {uploadPhase === 'uploading' && (
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke="#10243A"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                transform="rotate(-90 50 50)"
                style={{ transition: 'stroke-dashoffset 80ms linear' }}
              />
            )}
          </svg>

          {/* Avatar Content Inside Circle */}
          {savedPreviewUrl ? (
            <div className="w-[86px] h-[86px] rounded-full overflow-hidden relative">
              <img
                src={savedPreviewUrl}
                alt="Uploaded avatar"
                style={{
                  opacity: uploadPhase === 'uploading' ? Math.max(0.35, progress) : 1,
                }}
                className="w-full h-full object-cover transition-opacity duration-150"
              />
              {uploadPhase === 'uploading' && (
                <div className="absolute inset-0 bg-[#10243A]/45 flex items-center justify-center">
                  <span className="font-mono font-bold text-xs text-white tabular-nums">
                    {Math.round(progress * 100)}%
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-center px-2">
              <Camera
                className={[
                  'w-5 h-5 mb-1 transition-colors',
                  isDragOver ? 'text-[#9A7421]' : 'text-[#10243A]',
                ].join(' ')}
              />
              <span className="text-[11px] font-semibold text-[#10243A] leading-tight">
                Add photo
              </span>
            </div>
          )}

          {/* Checkmark Pop on Upload Complete */}
          {uploadPhase === 'complete' && (
            <div className="gmg-check-pop absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-emerald-600 text-white border-2 border-white flex items-center justify-center shadow-sm">
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            </div>
          )}
        </div>

        {/* Status / Controls Column */}
        <div className="flex-1 min-w-[200px] space-y-1.5">
          {uploadPhase === 'uploading' ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-3">
                <LetterAssemblyLoader size="sm" theme="light" />
                <p className="text-xs font-semibold text-[#10243A] tabular-nums">
                  Uploading… {formatBytesToMb(uploadedBytes)} of {formatBytesToMb(Math.max(totalBytes, 1))} MB ({Math.round(progress * 100)}%)
                </p>
              </div>
              <button
                type="button"
                onClick={handleCancelUpload}
                className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
              >
                Cancel upload
              </button>
            </div>
          ) : uploadPhase === 'complete' ? (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                Profile photo uploaded · 512×512 ready
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-semibold text-[#10243A] hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <Upload className="w-3 h-3" />
                  Change photo
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#10243A]">
                Profile Photo <span className="font-normal text-slate-500">(Optional)</span>
              </p>
              <p className="text-xs text-slate-600">
                Click to upload or drag a photo
              </p>
              <p className="text-[11px] text-slate-500">
                JPG, PNG, or WEBP up to 10 MB · Cropped to 512×512
              </p>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="text-xs text-rose-700 font-medium flex flex-wrap items-center gap-2 pt-0.5"
            >
              <span>{errorMsg}</span>
              {uploadPhase === 'error' && croppedBlobRef.current && (
                <button
                  type="button"
                  onClick={handleRetryUpload}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Retry
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="sr-only"
        onChange={(e) => {
          handleFileChosen(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Flying Avatar Transition Clone */}
      {flyState && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: `${flyState.startLeft}px`,
            top: `${flyState.startTop}px`,
            width: `${flyState.startSize}px`,
            height: `${flyState.startSize}px`,
            zIndex: 9998,
            pointerEvents: 'none',
            borderRadius: '9999px',
            overflow: 'hidden',
            boxShadow: '0 18px 40px rgba(16, 36, 58, 0.3)',
            transform: flyState.active
              ? `translate3d(${flyState.dx}px, ${flyState.dy}px, 0) scale(${flyState.scale})`
              : 'translate3d(0, 0, 0) scale(1)',
            opacity: flyState.active ? 0.92 : 1,
            transition:
              'transform var(--gmg-dur-fly) var(--gmg-ease-in-out), opacity var(--gmg-dur-fly) var(--gmg-ease-in-out)',
          }}
        >
          <img src={flyState.src} alt="" className="w-full h-full object-cover" />
        </div>
      )}

      {/* Crop Modal: "Edit your photo" */}
      {cropImage && stageMetrics && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gmg-crop-modal-title"
          className={[
            'fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07111E]/70 backdrop-blur-md',
            isModalClosing ? 'gmg-crop-backdrop-out' : 'gmg-crop-backdrop-in',
          ].join(' ')}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              closeCropModal(false);
            }
          }}
        >
          <div
            ref={modalBoxRef}
            tabIndex={-1}
            className={[
              'w-full max-w-2xl bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden focus:outline-none',
              isModalClosing ? 'gmg-crop-modal-out' : 'gmg-crop-modal-in',
            ].join(' ')}
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2
                  id="gmg-crop-modal-title"
                  className="font-display font-bold text-lg text-[#10243A]"
                >
                  Edit your photo
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Only the circle is saved.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close photo editor"
                onClick={() => closeCropModal(false)}
                className="w-8 h-8 rounded-md text-slate-500 hover:text-[#10243A] hover:bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body: Crop Stage + Live 3-Thumbnail Preview Column */}
            <div className="p-5 grid grid-cols-1 md:grid-cols-[1fr_180px] gap-6 items-start">
              <div className="space-y-4">
                {/* Square Frame with Circular Mask */}
                <div
                  ref={cropStageRef}
                  onPointerDown={handleStagePointerDown}
                  onPointerMove={handleStagePointerMove}
                  onPointerUp={handleStagePointerEnd}
                  onPointerCancel={handleStagePointerEnd}
                  style={{ touchAction: 'none' }}
                  className="relative w-full max-w-[280px] aspect-square mx-auto bg-slate-900 rounded-md overflow-hidden select-none cursor-grab active:cursor-grabbing"
                >
                  <img
                    src={cropImage.objectUrl}
                    alt="Crop target"
                    draggable={false}
                    style={{
                      position: 'absolute',
                      width: `${stageMetrics.drawW}px`,
                      height: `${stageMetrics.drawH}px`,
                      maxWidth: 'none',
                      left: `${stageMetrics.drawX}px`,
                      top: `${stageMetrics.drawY}px`,
                      pointerEvents: 'none',
                      userSelect: 'none',
                    }}
                  />

                  {/* Dimmed Outer Area Leaving Crisp Circular Cutout */}
                  <div
                    aria-hidden="true"
                    style={{
                      boxShadow: '0 0 0 9999px rgba(7, 17, 30, 0.62)',
                    }}
                    className="absolute inset-0 rounded-full border-2 border-white/85 pointer-events-none"
                  />

                  {/* Subtle Drag Hint */}
                  <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded bg-[#07111E]/75 text-white text-[11px] font-medium flex items-center gap-1.5 pointer-events-none whitespace-nowrap">
                    <Move className="w-3 h-3 text-[#D6A83E]" />
                    Drag to reposition
                  </div>
                </div>

                {/* Zoom Slider + Icons + Readout */}
                <div className="max-w-[280px] mx-auto flex items-center gap-2.5">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => updateZoomClamped(zoom - 0.15)}
                    className="p-1.5 rounded text-slate-600 hover:text-[#10243A] hover:bg-slate-100 cursor-pointer"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <input
                    type="range"
                    aria-label="Photo zoom level"
                    min={MIN_ZOOM}
                    max={MAX_ZOOM}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => updateZoomClamped(parseFloat(e.target.value))}
                    className="flex-1 accent-[#10243A] cursor-pointer"
                  />
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => updateZoomClamped(zoom + 0.15)}
                    className="p-1.5 rounded text-slate-600 hover:text-[#10243A] hover:bg-slate-100 cursor-pointer"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <span className="font-mono text-xs font-semibold text-[#10243A] tabular-nums w-10 text-right">
                    {zoom.toFixed(1)}x
                  </span>
                </div>

                {/* File Metadata Readout (unboxed clean hairline row) */}
                <div className="border-t border-slate-100 pt-2.5 text-[11px] font-mono text-slate-600 text-center truncate">
                  {cropImage.filename} · {formatReadableFileSize(cropImage.fileSizeBytes)} ·{' '}
                  {cropImage.naturalWidth}×{cropImage.naturalHeight}
                </div>
              </div>

              {/* Preview Column (3 live thumbnails; right on desktop, below on mobile) */}
              <div className="border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-5 flex flex-col gap-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 text-center md:text-left">
                  Preview
                </p>
                <div className="flex md:flex-col items-center justify-around md:items-start gap-4">
                  <ThumbnailPreview
                    label="Profile"
                    sizePx={64}
                    image={cropImage}
                    zoom={zoom}
                    panFracX={panFracX}
                    panFracY={panFracY}
                  />
                  <ThumbnailPreview
                    label="Posts"
                    sizePx={44}
                    image={cropImage}
                    zoom={zoom}
                    panFracX={panFracX}
                    panFracY={panFracY}
                  />
                  <ThumbnailPreview
                    label="Comments"
                    sizePx={32}
                    image={cropImage}
                    zoom={zoom}
                    panFracX={panFracX}
                    panFracY={panFracY}
                  />
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => closeCropModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200/60 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveCrop()}
                className="px-4 py-2 text-xs font-semibold bg-[#10243A] text-white hover:bg-[#193555] rounded-md cursor-pointer"
              >
                Save photo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
