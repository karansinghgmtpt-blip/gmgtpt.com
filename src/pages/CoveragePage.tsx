import React from 'react';
import { ArrowRight, MapPin } from 'lucide-react';
import { UAEHubsMap } from '../components/UAEHubsMap';

const EMIRATE_CORRIDORS = [
  {
    region: 'Dubai & Jebel Ali',
    hubs: 'Jebel Ali Port, Dubai Industrial City, Al Quoz, DIP, Port Rashid, JAFZA',
    summary:
      'High-frequency 20ft and 40ft port-to-warehouse shuttle runs, empty container shifting, and commercial stock transfers.',
  },
  {
    region: 'Abu Dhabi, KIZAD & Mussafah',
    hubs: 'Khalifa Port, KIZAD, Mussafah Industrial Area, ICAD',
    summary:
      'Inter-Emirate container haulage and flatbed industrial material deliveries linking Dubai terminals with Abu Dhabi industry.',
  },
  {
    region: 'Sharjah & Ajman',
    hubs: 'Sharjah Industrial Areas 1–18, SAIF Zone, Hamriyah Port, Ajman Free Zone',
    summary:
      'Daily warehouse-to-warehouse container and commercial cargo movements across Northern Emirates manufacturing hubs.',
  },
  {
    region: 'Ras Al Khaimah, Fujairah & UAQ',
    hubs: 'Port of Fujairah, Al Hamra Industrial Zone, RAK Maritime City, UAQ',
    summary:
      'Long-haul container and flatbed transport serving East Coast port operations and Northern industrial estates.',
  },
];

export function CoveragePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <div className="bg-white">
      <section className="bg-[#10243A] text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
            Service Areas
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl">
            UAE-Wide Container & Freight Coverage
          </h1>
          <p className="text-slate-300 max-w-2xl text-sm sm:text-base">
            Serving Dubai, Abu Dhabi, Sharjah, Ajman, Ras Al Khaimah, Fujairah, Umm Al Quwain,
            Jebel Ali, KIZAD, and Mussafah.
          </p>
        </div>
      </section>

      <section className="py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <UAEHubsMap heightClass="h-[440px]" />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {EMIRATE_CORRIDORS.map((item) => (
              <div
                key={item.region}
                className="p-6 border border-slate-200 rounded-lg bg-[#F2F5F8] space-y-2.5"
              >
                <div className="flex items-center gap-2 text-[#10243A]">
                  <MapPin className="w-4 h-4 text-[#D6A83E]" />
                  <h2 className="font-display font-bold text-xl">{item.region}</h2>
                </div>
                <p className="text-xs font-medium text-slate-500">{item.hubs}</p>
                <p className="text-sm text-slate-700 leading-relaxed">{item.summary}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 p-6 border border-slate-200 rounded-lg">
            <div>
              <h3 className="font-display font-bold text-lg text-[#10243A]">
                Need transport to another UAE location?
              </h3>
              <p className="text-sm text-slate-600">
                Select any UAE pickup and delivery address on our booking or quotation page.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/book')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#10243A] text-white text-sm font-semibold rounded-md hover:bg-[#193555] cursor-pointer"
            >
              Book a Truck
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
