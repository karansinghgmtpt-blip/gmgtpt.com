import React from 'react';
import { ArrowRight, CheckCircle2, Shield, Truck } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { SafeImage } from '../components/SafeImage';

export function AboutPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { content, fleet } = useSite();

  return (
    <div className="bg-white">
      <section className="bg-[#10243A] text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
            About GMG TRANSPORT LLC
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl max-w-2xl text-balance">
            UAE Container & Freight Logistics Built on Reliability Since 2022
          </h1>
          <p className="text-slate-300 max-w-2xl text-sm sm:text-base leading-relaxed">
            {content.about_intro}
          </p>
        </div>
      </section>

      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] rounded-lg overflow-hidden border border-slate-200">
              <SafeImage
                src="/src/assets/images/about_warehouse_logistics_1795545270625.jpg"
                alt="GMG TRANSPORT LLC logistics and distribution operations in UAE"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#10243A]">
              Moving Dubai. Connecting Businesses.
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Founded in 2022 in the United Arab Emirates, GMG TRANSPORT LLC serves importers,
              freight forwarders, manufacturers, and commercial distributors who require punctual
              port-to-warehouse and inter-Emirate haulage.
            </p>
            <p className="text-sm text-slate-600 leading-relaxed">
              Our operations team coordinates {fleet.length || 9} active container and flatbed
              vehicles across Jebel Ali Port, Dubai Industrial City, KIZAD, Mussafah, Sharjah,
              Ajman, Ras Al Khaimah, Fujairah, and Umm Al Quwain—subject to daily fleet
              availability.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <div className="p-4 bg-[#F2F5F8] rounded-lg border border-slate-200">
                <Truck className="w-4 h-4 text-[#D6A83E] mb-2" />
                <p className="text-sm font-semibold text-[#10243A]">Dedicated Fleet</p>
                <p className="text-xs text-slate-600 mt-1">
                  20ft, 40ft container chassis & flatbed trailers
                </p>
              </div>
              <div className="p-4 bg-[#F2F5F8] rounded-lg border border-slate-200">
                <Shield className="w-4 h-4 text-[#D6A83E] mb-2" />
                <p className="text-sm font-semibold text-[#10243A]">Verified Dispatch</p>
                <p className="text-xs text-slate-600 mt-1">
                  Human review before truck confirmation
                </p>
              </div>
              <div className="p-4 bg-[#F2F5F8] rounded-lg border border-slate-200">
                <CheckCircle2 className="w-4 h-4 text-[#D6A83E] mb-2" />
                <p className="text-sm font-semibold text-[#10243A]">Proof of Delivery</p>
                <p className="text-xs text-slate-600 mt-1">
                  Driver milestone tracking & POD upload
                </p>
              </div>
            </div>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/book')}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
              >
                Book a Truck
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/fleet')}
                className="inline-flex items-center gap-2 px-5 py-2.5 border border-slate-300 text-[#10243A] text-sm font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Inspect Fleet
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
