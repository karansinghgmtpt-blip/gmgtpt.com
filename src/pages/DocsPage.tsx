import React from 'react';
import { FileText } from 'lucide-react';
import { DocsWorkspace } from '../components/DocsWorkspace';
import { FirestoreErrorBoundary } from '../components/FirestoreErrorBoundary';

export function DocsPage() {
  return (
    <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)]">
      <section className="bg-[#07111E] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#D6A83E] mb-2">
            <FileText className="w-4 h-4" />
            <span>GMG Transport LLC · Google Docs &amp; Firebase</span>
          </div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-white">
            Operations SOPs &amp; Rate Proposals (Google Docs)
          </h1>
          <p className="text-sm text-slate-300 mt-1 max-w-2xl">
            Draft 20ft/40ft rate cards, review UAE–Oman customs SOPs, append dispatch notes, and
            sync pinned logistics documents with Cloud Firestore.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <FirestoreErrorBoundary>
          <DocsWorkspace />
        </FirestoreErrorBoundary>
      </div>
    </div>
  );
}
