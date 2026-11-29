import React from 'react';
import { Mail } from 'lucide-react';
import { GmailWorkspace } from '../components/GmailWorkspace';

export function GmailPage() {
  return (
    <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)]">
      <section className="bg-[#07111E] text-white border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#D6A83E] mb-2">
            <Mail className="w-4 h-4" />
            <span>GMG Transport LLC · Google Workspace</span>
          </div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-white">
            Dispatch Gmail Workspace
          </h1>
          <p className="text-sm text-slate-300 mt-1 max-w-2xl">
            Manage container quotation enquiries, port gate-out confirmations, and UAE–Oman customs
            correspondence directly from your connected Gmail mailbox.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <GmailWorkspace />
      </div>
    </div>
  );
}
