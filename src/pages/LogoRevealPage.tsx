import React, { useState } from 'react';
import { ArrowRight, Film, Play, Sparkles } from 'lucide-react';
import { LogoRevealCinema } from '../components/LogoRevealCinema';
import { replayTruckIntro } from '../components/MotionShell';
import { GMG_THEME_TOKENS } from '../config/effectsConfig';

export function LogoRevealPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [companyName, setCompanyName] = useState<string>(GMG_THEME_TOKENS.brandName);
  const [tagline, setTagline] = useState<string>('Book a Truck, Anytime.');

  return (
    <div className="bg-[#07111E] text-white min-h-screen py-12 sm:py-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#F3D48B]">
              16:9 Brand Motion Studio · 30 FPS · 4K Capable
            </p>
            <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-balance">
              Animated Logo Reveal &amp; Brand Intro
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              5-second cinematic intro sequence featuring a left-to-right headlight beam reveal,
              particle silhouette dissolve, shield lock pulse, diagonal specular shine, and clean
              1-second hold frame.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={replayTruckIntro}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-md border border-white/20 bg-white/5 text-white text-xs font-semibold hover:border-[#D6A83E]/70 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-[#D6A83E]" />
              Preview Full-Screen Intro
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/book')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#D6A83E] text-[#07111E] text-xs font-bold hover:bg-[#e5ba54] transition-colors cursor-pointer"
            >
              Book a Truck
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <LogoRevealCinema companyName={companyName} tagline={tagline} />

        {/* Live Text Customization for Intro / Outro / Loader Export */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-[#0B192C] border border-white/10 rounded-xl p-6">
          <div className="space-y-1.5">
            <label htmlFor="reveal-company" className="block text-xs font-semibold text-slate-300">
              Company Display Name
            </label>
            <input
              id="reveal-company"
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full rounded-lg bg-[#07111E] border border-white/15 px-3.5 py-2.5 text-sm text-white focus:border-[#D6A83E] focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="reveal-tagline" className="block text-xs font-semibold text-slate-300">
              Tagline
            </label>
            <input
              id="reveal-tagline"
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="w-full rounded-lg bg-[#07111E] border border-white/15 px-3.5 py-2.5 text-sm text-white focus:border-[#D6A83E] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-300">
          <div className="bg-white/[0.03] border border-white/10 rounded-xl p-5 flex items-start gap-3">
            <Film className="w-5 h-5 text-[#D6A83E] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-white">Exact 5-Second Structure</p>
              <p className="mt-1 leading-relaxed text-slate-400">
                0.0–1.8s headlight sweep over truck silhouette, 1.8–3.05s particle convergence into
                the GMG crest, 3.05–4.0s impact pulse, shine sweep &amp; camera push-in, and 4.0–5.0s
                clean still hold.
              </p>
            </div>
          </div>
          <div className="bg-white/[0.03] border border-white/10 rounded-xl p-5 flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-[#38BDF8] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-white">Web Audio &amp; 4K Video Export</p>
              <p className="mt-1 leading-relaxed text-slate-400">
                Synthesizes a deep headlight sweep whoosh, low lock impact, and uplifting end chime
                using Web Audio—and renders 1080p or 4K (3840×2160) WebM downloads right in your
                browser.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
