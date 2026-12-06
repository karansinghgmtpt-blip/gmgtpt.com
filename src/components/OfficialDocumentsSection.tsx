import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  Loader2,
  ShieldCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  OFFICIAL_COMPANY_DOCUMENTS,
  type OfficialCompanyDocument,
} from '../config/companyDocuments';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface OfficialDocumentsSectionProps {
  lang?: 'en' | 'ar';
  compact?: boolean;
}

function PdfCanvasViewer({
  doc,
  isAr,
}: {
  doc: OfficialCompanyDocument;
  isAr: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let pdfDocument: pdfjsLib.PDFDocumentProxy | null = null;

    async function renderDocument() {
      const container = containerRef.current;
      if (!container) return;

      setLoading(true);
      setRenderError(null);
      setPageCount(0);
      container.innerHTML = '';

      try {
        loadingTask = pdfjsLib.getDocument({
          url: doc.filePath,
          useSystemFonts: true,
        });
        pdfDocument = await loadingTask.promise;
        if (cancelled) return;

        setPageCount(pdfDocument.numPages);
        const containerWidth = Math.max(container.clientWidth - 32, 300);

        for (let pageNum = 1; pageNum <= pdfDocument.numPages; pageNum += 1) {
          if (cancelled) break;
          const page = await pdfDocument.getPage(pageNum);
          if (cancelled) break;

          const baseViewport = page.getViewport({ scale: 1 });
          const fitScale = Math.min((containerWidth / baseViewport.width) * zoom, 2.5);
          const outputScale = Math.min(window.devicePixelRatio || 1, 2);
          const viewport = page.getViewport({ scale: fitScale });

          const pageCard = document.createElement('div');
          pageCard.className =
            'bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden mx-auto';
          pageCard.style.width = `${Math.floor(viewport.width)}px`;

          const caption = document.createElement('div');
          caption.className =
            'px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[11px] font-mono text-slate-500 flex items-center justify-between';
          caption.textContent = isAr
            ? `صفحة ${pageNum} من ${pdfDocument.numPages}`
            : `Page ${pageNum} of ${pdfDocument.numPages}`;

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width * outputScale);
          canvas.height = Math.floor(viewport.height * outputScale);
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;
          canvas.className = 'block bg-white';

          const context = canvas.getContext('2d');
          if (!context) continue;

          if (outputScale !== 1) {
            context.setTransform(outputScale, 0, 0, outputScale, 0, 0);
          }

          pageCard.appendChild(caption);
          pageCard.appendChild(canvas);
          container.appendChild(pageCard);

          await page.render({
            canvasContext: context,
            canvas,
            viewport,
          }).promise;
        }
      } catch (err: any) {
        if (!cancelled) {
          setRenderError(
            err?.message ||
              (isAr
                ? 'تعذر عرض معاينة PDF داخل المتصفح. يمكنك فتح الملف أو تحميله مباشرة.'
                : 'Unable to render inline PDF preview. Use Download PDF or Open in New Tab below.')
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void renderDocument();

    return () => {
      cancelled = true;
      if (loadingTask) {
        void loadingTask.destroy().catch(() => {});
      }
      if (pdfDocument) {
        void pdfDocument.cleanup().catch(() => {});
      }
    };
  }, [doc.filePath, isAr, zoom]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-100">
      <div className="px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-mono text-slate-600 tabular-nums">
          {loading
            ? isAr
              ? 'جاري تحميل الصفحات...'
              : 'Rendering PDF pages...'
            : pageCount > 0
            ? isAr
              ? `${pageCount} صفحات`
              : `${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`
            : ''}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[11px] text-slate-600 w-12 text-center tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <a
            href={doc.filePath}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:border-[#D6A83E] text-[#10243A] font-medium"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{isAr ? 'فتح في نافذة' : 'Open Tab'}</span>
          </a>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 relative">
        {loading && (
          <div className="flex items-center justify-center gap-2 py-8 text-xs font-medium text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin text-[#10243A]" />
            <span>{isAr ? 'جاري عرض المستند الرسمي...' : 'Rendering official PDF document...'}</span>
          </div>
        )}

        {renderError && (
          <div className="max-w-lg mx-auto bg-white border border-rose-200 rounded-lg p-5 space-y-3 text-xs text-slate-700">
            <div className="flex items-start gap-2 text-rose-700 font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{renderError}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={doc.filePath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#10243A] text-white font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{isAr ? 'فتح PDF' : 'Open PDF'}</span>
              </a>
              <a
                href={doc.filePath}
                download={doc.downloadFilename}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded border border-slate-300 text-[#10243A] font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isAr ? 'تحميل' : 'Download'}</span>
              </a>
            </div>
          </div>
        )}

        <div ref={containerRef} className="space-y-5" />
      </div>
    </div>
  );
}

export function OfficialDocumentsSection({
  lang = 'en',
  compact = false,
}: OfficialDocumentsSectionProps) {
  const isAr = lang === 'ar';
  const [previewDoc, setPreviewDoc] = useState<OfficialCompanyDocument | null>(null);

  useEffect(() => {
    if (!previewDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewDoc(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewDoc]);

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {OFFICIAL_COMPANY_DOCUMENTS.map((doc) => (
          <article
            key={doc.id}
            className="rounded-xl border border-slate-200 bg-[#F2F5F8] p-6 flex flex-col justify-between gap-5"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#10243A] text-[#F3D48B] flex items-center justify-center shrink-0">
                  {doc.id === 'haulier-coi' ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <FileCheck2 className="w-5 h-5" />
                  )}
                </div>
                <span className="font-mono text-xs font-bold text-[#10243A] text-end">
                  {doc.referenceCode}
                </span>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-display font-bold text-lg text-[#10243A] leading-snug">
                  {isAr ? doc.titleAr : doc.titleEn}
                </h3>
                <p className="text-xs font-semibold text-[#B68924]">
                  {isAr ? doc.issuerAr : doc.issuerEn}
                </p>
                <p className="text-xs font-mono text-slate-600 tabular-nums">
                  {isAr ? doc.validityLabelAr : doc.validityLabelEn}
                </p>
              </div>

              {!compact && (
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {isAr ? doc.summaryAr : doc.summaryEn}
                </p>
              )}

              <dl className="divide-y divide-slate-200 border-y border-slate-200 text-xs">
                {doc.facts.map((fact) => (
                  <div
                    key={fact.labelEn}
                    className="py-2 flex items-center justify-between gap-3"
                  >
                    <dt className="text-slate-500 font-medium">
                      {isAr ? fact.labelAr : fact.labelEn}
                    </dt>
                    <dd
                      className={`text-[#10243A] font-semibold text-end ${
                        fact.mono ? 'font-mono tabular-nums' : ''
                      }`}
                    >
                      {fact.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPreviewDoc(doc)}
                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-[#10243A] hover:bg-[#193555] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{isAr ? 'معاينة المستند' : 'View PDF'}</span>
              </button>
              <a
                href={doc.filePath}
                download={doc.downloadFilename}
                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white hover:border-[#D6A83E] text-[#10243A] text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isAr ? 'تحميل PDF' : 'Download'}</span>
              </a>
            </div>
          </article>
        ))}
      </div>

      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isAr ? previewDoc.titleAr : previewDoc.titleEn}
          className="fixed inset-0 z-50 bg-[#07111E]/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="w-full max-w-4xl h-[88vh] bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#10243A] text-white px-5 py-3.5 flex items-center justify-between gap-4 border-b border-slate-800 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-[#F3D48B] truncate">
                  {previewDoc.referenceCode} · {isAr ? previewDoc.issuerAr : previewDoc.issuerEn}
                </p>
                <h3 className="font-display font-bold text-sm sm:text-base truncate">
                  {isAr ? previewDoc.titleAr : previewDoc.titleEn}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.filePath}
                  download={previewDoc.downloadFilename}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D6A83E] hover:bg-[#e5ba54] text-[#07111E] text-xs font-bold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تحميل' : 'Download PDF'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  aria-label="Close document preview"
                  className="p-2 rounded-md text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <PdfCanvasViewer doc={previewDoc} isAr={isAr} />
          </div>
        </div>
      )}
    </>
  );
}
