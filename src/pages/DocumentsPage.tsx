import React from 'react';
import { ArrowRight, CheckCircle2, FileCheck2 } from 'lucide-react';
import { OfficialDocumentsSection } from '../components/OfficialDocumentsSection';
import { VERIFIED_COMPANY_LEGAL_DETAILS } from '../config/companyDocuments';

export function DocumentsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const details = VERIFIED_COMPANY_LEGAL_DETAILS;

  return (
    <div className="bg-white text-[#10243A]">
      <section className="bg-[#0B1726] text-white py-14 sm:py-16 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#F3D48B]">
            Company Compliance &amp; Vendor Onboarding
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl tracking-tight">
            Official Licenses, VAT &amp; Insurance Documents
          </h1>
          <p className="text-slate-300 text-sm sm:text-base max-w-3xl leading-relaxed">
            Verified statutory documents for procurement teams, shipping lines, customs brokers, and
            corporate clients onboarding GMG TRANSPORT LLC in the United Arab Emirates.
          </p>
        </div>
      </section>

      <section className="py-12 sm:py-14 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
                Download &amp; Verify PDFs
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
                Statutory &amp; Insurance Certificates
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/quote')}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#10243A] hover:bg-[#193555] text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <span>Request Freight Quotation</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <OfficialDocumentsSection />
        </div>
      </section>

      <section className="py-12 sm:py-14 bg-[#F2F5F8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#B68924]">
              Vendor Onboarding Reference
            </p>
            <h2 className="font-display font-bold text-2xl text-[#10243A]">
              Verified Entity Summary
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#10243A]">
                <FileCheck2 className="w-4 h-4 text-[#D6A83E]" />
                <h3 className="font-display font-bold text-lg">
                  Registration &amp; Tax Summary
                </h3>
              </div>
              <dl className="divide-y divide-slate-200 border-y border-slate-200 text-xs sm:text-sm">
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 font-medium">Trade License Legal Name</dt>
                  <dd className="font-semibold text-end">{details.legalNameEn}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 font-medium">Arabic Legal Name</dt>
                  <dd className="font-semibold text-end">{details.legalNameAr}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 font-medium">Dubai DED License No.</dt>
                  <dd className="font-mono font-semibold text-end">
                    {details.dedLicenseNumber} (Exp. {details.tradeLicenseExpiryDate})
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 font-medium">UAE FTA VAT TRN</dt>
                  <dd className="font-mono font-semibold text-end">
                    {details.vatTrn} (Eff. {details.vatEffectiveDate})
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 font-medium">License Address</dt>
                  <dd className="font-medium text-end">{details.licenseAddress}</dd>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-slate-500 font-medium">VAT Registered Address</dt>
                  <dd className="font-medium text-end">{details.vatRegisteredAddress}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="space-y-3">
                <h3 className="font-display font-bold text-lg text-[#10243A]">
                  DED Licensed Road Transport Activities
                </h3>
                <ul className="space-y-2 text-sm text-slate-700">
                  {details.licensedActivities.map((activity) => (
                    <li key={activity} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>{activity}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-4 border-t border-slate-200 space-y-2">
                <h3 className="font-display font-bold text-base text-[#10243A]">
                  Haulier Liability Insurance Summary
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Underwritten by <strong className="text-[#10243A]">{details.coiInsurer}</strong>{' '}
                  under Policy <span className="font-mono">{details.coiPolicyNumber}</span> (
                  {details.coiPeriod}). Coverage applies within{' '}
                  <strong className="text-[#10243A]">{details.coiTerritory}</strong> up to{' '}
                  {details.coiCoverLimits}; Third Party Containers sub-limit{' '}
                  {details.coiThirdPartyContainerLimit}; deductibles {details.coiDeductible}.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
