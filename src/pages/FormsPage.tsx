import React from 'react';
import { ClipboardList } from 'lucide-react';
import { FirestoreErrorBoundary } from '../components/FirestoreErrorBoundary';
import { FormsWorkspace } from '../components/FormsWorkspace';

export function FormsPage() {
  return (
    <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)]">
      <section className="bg-[#07111E] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#D6A83E] mb-2">
            <ClipboardList className="w-4 h-4" />
            <span>GMG Transport LLC · Google Forms &amp; Firebase</span>
          </div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-white">
            Dispatch Forms &amp; Survey Hub
          </h1>
          <p className="text-sm text-slate-300 mt-1 max-w-2xl">
            Build 20ft/40ft container intake forms, inspect pre-trip driver checklists, review live
            responses, and sync pinned logistics forms to Cloud Firestore.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <FirestoreErrorBoundary>
          <FormsWorkspace />
        </FirestoreErrorBoundary>
      </div>
    </div>
  );
}
