import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useSite } from '../context/SiteContext';

export const WHATSAPP_QUOTE_TEMPLATE = [
  'Hello GMG TRANSPORT LLC,',
  '',
  'I would like to request a logistics quote:',
  '• Service Type: 20ft / 40ft Container / Flatbed',
  '• Pickup Port / Location:',
  '• Delivery Destination:',
  '• Cargo Weight & Schedule:',
  '',
  'Please share availability and pricing.',
].join('\n');

export function WhatsAppFloatingButton() {
  const { getWhatsAppUrl } = useSite();
  const reducedMotion = Boolean(useReducedMotion());
  const href = getWhatsAppUrl(WHATSAPP_QUOTE_TEMPLATE);

  return (
    <motion.a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Request a logistics quote on WhatsApp"
      title="Request a logistics quote on WhatsApp"
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 16, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-50 inline-flex items-center gap-2.5 rounded-full bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400/35 shadow-xl shadow-slate-950/25 p-3.5 sm:px-4 sm:py-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A83E] focus-visible:ring-offset-2"
    >
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="w-5 h-5 shrink-0"
        aria-hidden="true"
      >
        <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.59 5.96L0 24l6.33-1.66a11.87 11.87 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42Zm-8.45 18.3h-.01a9.88 9.88 0 0 1-5.04-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.85 9.85 0 0 1-1.51-5.24c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 7 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.46-4.44 9.9-9.87 9.9Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z" />
      </svg>
      <span className="hidden sm:inline text-xs font-semibold tracking-wide whitespace-nowrap">
        Request Quote
      </span>
    </motion.a>
  );
}
