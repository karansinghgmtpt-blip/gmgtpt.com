import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { SafeImage } from '../components/SafeImage';

const SERVICES_CATALOG = [
  {
    num: '01',
    title: '20ft Container Transportation',
    image: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
    description:
      'Dedicated 20ft container transport from UAE ports, free zones, and inland depots to commercial warehouses and project sites.',
    benefits: [
      'Prompt port gate turnarounds at Jebel Ali & Khalifa Port',
      'Twist-lock secured container chassis',
      'Suitable for heavy dense cargo loads',
    ],
  },
  {
    num: '02',
    title: '40ft Container Transportation',
    image: '/src/assets/images/hero_dubai_container_truck_1795545269245.jpg',
    description:
      'High-capacity 40ft standard and High-Cube container haulage across all seven Emirates for import, export, and domestic distribution.',
    benefits: [
      '40ft skeletal & flatbed chassis configurations',
      'Inter-Emirate coverage including Abu Dhabi & KIZAD',
      'End-to-end milestone tracking and POD',
    ],
  },
  {
    num: '03',
    title: 'Empty Container Shifting',
    image: '/src/assets/images/fleet_container_chassis_1795545268962.jpg',
    description:
      'Fast, scheduled shifting of empty 20ft and 40ft containers between customer warehouses, shipping line depots, and port terminals.',
    benefits: [
      'Helps avoid container detention & demurrage charges',
      'Coordinated empty return slot scheduling',
      'Flexible single or multi-container movements',
    ],
  },
  {
    num: '04',
    title: 'Port-to-Warehouse',
    image: '/src/assets/images/service_port_jebel_ali_1795545267662.jpg',
    description:
      'Direct import container clearance transport from DP World Jebel Ali, Port Rashid, KIZAD, and Fujairah Port to your warehouse dock.',
    benefits: [
      'Delivery order & gate pass document attachment',
      'Coordinated loading and offloading windows',
      'Direct communication with warehouse receivers',
    ],
  },
  {
    num: '05',
    title: 'Warehouse-to-Warehouse',
    image: '/src/assets/images/about_warehouse_logistics_1795545270625.jpg',
    description:
      'Scheduled commercial stock and container transfers between Dubai, Sharjah, Ajman, and Abu Dhabi logistics parks and fulfillment centers.',
    benefits: [
      'Fixed-schedule or on-demand truck dispatch',
      'Clean cargo handling across industrial zones',
      'Transparent AED rate quotations',
    ],
  },
  {
    num: '06',
    title: 'Flatbed Transportation',
    image: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg',
    description:
      'Open-deck flatbed trailer transport engineered for side-loaded, crane-loaded, palletized, or non-containerized commercial freight.',
    benefits: [
      'Heavy-duty lashing straps and load securing',
      'Accessible for forklift & overhead crane loading',
      'Ideal for construction & project logistics',
    ],
  },
  {
    num: '07',
    title: 'Industrial Cargo',
    image: '/src/assets/images/service_flatbed_industrial_1795545269312.jpg',
    description:
      'Specialized transport for steel coils, pipes, fabrication assemblies, machinery, and raw industrial materials across UAE industrial zones.',
    benefits: [
      'Route planning for industrial hubs like Mussafah & DIC',
      'Weight-balanced trailer loading protocols',
      'Photographic Proof of Delivery at site',
    ],
  },
  {
    num: '08',
    title: 'Commercial Transportation',
    image: '/src/assets/images/about_warehouse_logistics_1795545270625.jpg',
    description:
      'Dependable B2B freight and logistics support for wholesalers, retail distribution networks, and regional trading enterprises.',
    benefits: [
      'Single-trip bookings or ongoing contract support',
      'Customer portal for booking, quote & invoice tracking',
      'UAE VAT-compliant billing and documentation',
    ],
  },
];

export function ServicesPage({
  onSelectServiceQuote,
}: {
  onSelectServiceQuote: (serviceName: string) => void;
}) {
  return (
    <div className="bg-white">
      <section className="bg-[#10243A] text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#D6A83E]">
            Our Services
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-4xl max-w-2xl">
            Container, Port & Flatbed Logistics Across the UAE
          </h1>
          <p className="text-slate-300 max-w-2xl text-sm sm:text-base">
            Eight specialized road transportation services operated by GMG TRANSPORT LLC across
            Dubai, Abu Dhabi, Sharjah, and the Northern Emirates.
          </p>
        </div>
      </section>

      <section className="py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-8">
          {SERVICES_CATALOG.map((service) => (
            <article
              key={service.num}
              className="border border-slate-200 rounded-lg overflow-hidden bg-white flex flex-col"
            >
              <div className="h-56 overflow-hidden">
                <SafeImage
                  src={service.image}
                  alt={service.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <p className="text-xs font-mono text-slate-500">{service.num}. Service Line</p>
                  <h2 className="font-display font-bold text-2xl text-[#10243A]">
                    {service.title}
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{service.description}</p>
                  <ul className="space-y-2 pt-2">
                    {service.benefits.map((b) => (
                      <li key={b} className="flex items-start gap-2 text-xs text-slate-700">
                        <Check className="w-4 h-4 text-[#D6A83E] shrink-0 mt-0.5" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onSelectServiceQuote(service.title)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] transition-colors cursor-pointer"
                  >
                    Request a Quote
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
