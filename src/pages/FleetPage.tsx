import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, Wrench } from 'lucide-react';
import { useSite } from '../context/SiteContext';
import { SafeImage } from '../components/SafeImage';

export function FleetPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { fleet, loading } = useSite();
  const [filter, setFilter] = useState<string>('All');

  const categories = ['All', '40ft Container Truck', '20ft Container Truck', 'Flatbed Trailer'];
  const filtered =
    filter === 'All' ? fleet : fleet.filter((u) => u.truckType === filter);

  const availableCount = fleet.filter((u) => u.status === 'Available').length;

  const renderStatus = (status: string) => {
    if (status === 'Available') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Available
        </span>
      );
    }
    if (status === 'On Trip') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <Clock className="w-3.5 h-3.5" />
          On Trip
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
        <Wrench className="w-3.5 h-3.5" />
        Maintenance
      </span>
    );
  };

  return (
    <div className="bg-white">
      <section className="bg-[#10243A] text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
            Our Fleet
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl">
            {fleet.length || 9} Container Trucks & Flatbed Trailers
          </h1>
          <p className="text-slate-300 max-w-2xl text-sm sm:text-base">
            Operational fleet ready for dispatch across the UAE, subject to availability. Currently{' '}
            <span className="text-white font-semibold tabular-nums">{availableCount}</span> of{' '}
            <span className="text-white font-semibold tabular-nums">{fleet.length}</span> units
            listed as Available.
          </p>
        </div>
      </section>

      <section className="py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F2F5F8] rounded-lg border border-slate-200">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter(cat)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    filter === cat
                      ? 'bg-white text-[#10243A] shadow-sm'
                      : 'text-slate-600 hover:text-[#10243A]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/book')}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#D6A83E] text-[#10243A] text-xs font-semibold rounded-md hover:bg-[#e3b74d] cursor-pointer"
            >
              Book a Truck
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-72 rounded-lg bg-[#F2F5F8] animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filtered.map((unit) => (
                <div
                  key={unit.id}
                  className="border border-slate-200 rounded-lg overflow-hidden bg-white flex flex-col"
                >
                  <div className="h-48 overflow-hidden">
                    <SafeImage
                      src={unit.imageUrl}
                      alt={unit.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span className="font-mono font-medium text-[#10243A]">
                          {unit.unitCode}
                        </span>
                        {renderStatus(unit.status)}
                      </div>
                      <h2 className="font-display font-bold text-lg text-[#10243A] mt-2">
                        {unit.title}
                      </h2>
                      <p className="text-xs text-slate-500 mt-1">
                        {unit.truckType} · Capacity: {unit.containerCapacity}
                      </p>
                      {unit.notes && (
                        <p className="text-xs text-slate-600 mt-2 leading-relaxed">{unit.notes}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('/book')}
                      className="w-full py-2 text-xs font-semibold border border-slate-300 text-[#10243A] rounded-md hover:bg-[#F2F5F8] transition-colors cursor-pointer"
                    >
                      Request Dispatch
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
