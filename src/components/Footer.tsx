import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useSite } from '../context/SiteContext';
import { openCookieSettings } from '../lib/cookieConsent';
import { replayTruckIntro } from './MotionShell';

export function Footer({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useAuth();
  const { content, getWhatsAppUrl } = useSite();

  return (
    <footer className="bg-[#10243A] text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          <div className="md:col-span-1 space-y-3">
            <div className="font-display font-bold text-lg text-white tracking-tight">
              GMG TRANSPORT LLC
            </div>
            <p className="text-xs font-medium text-[#D6A83E]">
              MOVING DUBAI. CONNECTING BUSINESSES.
            </p>
            <p className="text-sm text-slate-400 leading-relaxed">
              UAE-established container and commercial freight operator since 2022. Serving Jebel
              Ali, Dubai, Abu Dhabi, KIZAD, Sharjah, and all seven Emirates.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-white tracking-wider uppercase mb-4">
              Company
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => onNavigate('/')} className="hover:text-white cursor-pointer">
                  Home
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/about')} className="hover:text-white cursor-pointer">
                  About Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/services')} className="hover:text-white cursor-pointer">
                  Our Services
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/fleet')} className="hover:text-white cursor-pointer">
                  Our Fleet
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/clients')} className="hover:text-white cursor-pointer">
                  Our Clients
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/coverage')} className="hover:text-white cursor-pointer">
                  Service Areas
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/flyer')} className="hover:text-white cursor-pointer">
                  Company Flyer (A4)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/documents')} className="hover:text-white cursor-pointer">
                  Official Documents
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/faq')} className="hover:text-white cursor-pointer">
                  FAQ
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/sitemap')} className="hover:text-white cursor-pointer font-medium text-[#F3D48B]">
                  Site Map
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-white tracking-wider uppercase mb-4">
              Operations & Portals
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button type="button" onClick={() => onNavigate('/book')} className="hover:text-white cursor-pointer">
                  Book a Truck
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/track')} className="hover:text-white cursor-pointer">
                  Track My Booking
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/quote')} className="hover:text-white cursor-pointer">
                  Request a Quote
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/contact')} className="hover:text-white cursor-pointer">
                  Contact Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/customer/login')} className="hover:text-white cursor-pointer">
                  Customer Portal
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/driver/login')} className="hover:text-white cursor-pointer">
                  Driver Portal
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate(user?.isOwner ? '/admin/dashboard' : '/admin/login')}
                  className="hover:text-white cursor-pointer"
                >
                  Admin Portal
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/gmail')} className="hover:text-white cursor-pointer">
                  Dispatch Gmail
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/forms')} className="hover:text-white cursor-pointer">
                  Google Forms Hub
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('/docs')} className="hover:text-white cursor-pointer">
                  Google Docs Hub
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-white tracking-wider uppercase mb-4">
              UAE Dispatch Desk
            </h3>
            <div className="space-y-2 text-sm text-slate-300">
              <p>{content.office_address}</p>
              <div className="space-y-1 pt-0.5">
                <a
                  href="tel:+971502728715"
                  className="block font-mono text-xs text-slate-200 hover:text-[#F3D48B] transition-colors"
                >
                  +971 50 272 8715
                </a>
                {content.contact_phone &&
                  !content.contact_phone.replace(/\D/g, '').endsWith('502728715') && (
                    <a
                      href={`tel:${content.contact_phone.replace(/[^\d+]/g, '')}`}
                      className="block font-mono text-xs text-slate-300 hover:text-[#F3D48B] transition-colors"
                    >
                      {content.contact_phone}
                    </a>
                  )}
                <a
                  href="mailto:gmgtpt2022@gmail.com"
                  className="block text-slate-200 hover:text-[#F3D48B] transition-colors break-all"
                >
                  gmgtpt2022@gmail.com
                </a>
                {content.contact_email &&
                  content.contact_email.trim().toLowerCase() !== 'gmgtpt2022@gmail.com' && (
                    <a
                      href={`mailto:${content.contact_email.trim()}`}
                      className="block text-slate-300 hover:text-[#F3D48B] transition-colors break-all"
                    >
                      {content.contact_email}
                    </a>
                  )}
              </div>
              <a
                href={getWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center mt-2 px-4 py-2 rounded-md bg-[#D6A83E] text-[#10243A] text-xs font-semibold hover:bg-[#e3b74d] transition-colors"
              >
                WhatsApp Dispatch
              </a>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-slate-800 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>
            © {new Date().getFullYear()} G M G TRANSPORT L.L.C · DED License 1090842 · TRN 104022334700003
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button type="button" onClick={() => onNavigate('/privacy-policy')} className="hover:text-white cursor-pointer">
              Privacy Policy
            </button>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <button type="button" onClick={() => onNavigate('/cookie-policy')} className="hover:text-white cursor-pointer">
              Cookie Policy
            </button>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <button type="button" onClick={openCookieSettings} className="hover:text-white cursor-pointer">
              Cookie settings
            </button>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <button type="button" onClick={() => onNavigate('/terms')} className="hover:text-white cursor-pointer">
              Terms &amp; Conditions
            </button>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <button type="button" onClick={() => onNavigate('/cancellation-policy')} className="hover:text-white cursor-pointer">
              Cancellation Policy
            </button>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <button type="button" onClick={() => onNavigate('/sitemap')} className="text-[#F3D48B] hover:text-white font-medium cursor-pointer">
              Site Map
            </button>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <button type="button" onClick={replayTruckIntro} className="hover:text-[#F3D48B] transition-colors cursor-pointer">
              Replay Intro
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
