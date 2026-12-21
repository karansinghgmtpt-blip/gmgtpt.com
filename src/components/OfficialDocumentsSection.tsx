import React, { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  ShieldCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  OFFICIAL_COMPANY_DOCUMENTS,
  type OfficialCompanyDocument,
} from '../config/companyDocuments';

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
  const [zoom, setZoom] = useState(1);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-100">
      <div className="px-4 py-2 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-mono text-slate-600">
          {isAr ? 'معاينة المستند الرسمي (PDF)' : 'Official PDF preview'}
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

      <div className="flex-1 overflow-auto p-3 sm:p-4 flex flex-col gap-3">
        <div
          className="flex-1 min-h-[520px] bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden mx-auto w-full"
          style={{
            transform: zoom === 1 ? undefined : `scale(${zoom})`,
            transformOrigin: 'top center',
          }}
        >
          <iframe
            title={isAr ? doc.titleAr : doc.titleEn}
            src={`${doc.filePath}#toolbar=1&navpanes=0`}
            className="w-full h-full min-h-[520px] border-0 bg-white"
          />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-600 pb-2">
          <span>
            {isAr
              ? 'إذا لم يظهر الملف داخل المتصفح، افتحه في نافذة جديدة أو قم بتحميله:'
              : 'If your browser blocks inline PDF viewing, open or download it directly:'}
          </span>
          <a
            href={doc.filePath}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#10243A] underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{isAr ? 'فتح PDF' : 'Open PDF'}</span>
          </a>
          <a
            href={doc.filePath}
            download={doc.downloadFilename}
            className="inline-flex items-center gap-1 font-semibold text-[#10243A] underline"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isAr ? 'تحميل' : 'Download'}</span>
          </a>
        </div>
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
