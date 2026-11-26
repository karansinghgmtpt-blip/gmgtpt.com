/**
 * GMG TRANSPORT LLC — Visual Theme & Motion Effects Configuration
 * ============================================================================
 * CUSTOMIZATION GUIDE:
 * 1. Content & Copy: Update headings/copy in Admin Dashboard -> Site Content,
 *    or edit fallback strings in `src/pages/HomePage.tsx`.
 * 2. Brand Colors & Fonts: Adjust CSS variables in `src/index.css` (`@theme`)
 *    and `index.html` Google Fonts `<link>`.
 * 3. Toggle Effects On / Off: Flip any boolean flag below to disable or
 *    re-enable an effect site-wide. Note: Heavy effects (WebGL, custom cursor,
 *    3D tilt, scroll scrubbing, horizontal pin) automatically disable on
 *    touch/mobile devices and when `prefers-reduced-motion: reduce` is active.
 */

export const GMG_THEME_TOKENS = {
  brandName: 'GMG TRANSPORT LLC',
  establishedYear: '2022',
  region: 'United Arab Emirates',
  colors: {
    obsidianNavy: '#07111E',
    structuralNavy: '#0B192C',
    brandNavy: '#10243A',
    champagneGold: '#D6A83E',
    warmGoldHighlight: '#F3D48B',
    maritimeCyan: '#38BDF8',
    surfaceLight: '#F2F5F8',
  },
} as const;

export const EFFECTS_CONFIG = {
  // Hero & Preloader
  preloaderCurtain: true,
  heroStoryScrub: true,
  heroBackgroundVideo: true,
  threeJsHero: true,
  textScramble: true,

  // Scroll Choreography
  lenisSmoothScroll: true,
  scrollProgressBar: true,
  scrollReveals: true,
  heroParallax: true,
  pinnedStorytelling: true,
  scrollScrubSequence: true,
  expandingVideoSection: true,
  horizontalShowcase: true,
  scrollImageZoomOut: true,
  velocitySkewGallery: true,
  scrollSvgLineDraw: true,
  sectionClipReveals: true,

  // Cursor & Hover Micro-Interactions
  customCursor: true,
  magneticButtonsAndGrid: true,
  hoverLinkImagePreview: true,
  tiltGlareCards: true,
  cursorSpotlight: true,
  hoverVideoCards: true,
  rgbSplitGlitchHover: true,
  rippleDistortionMedia: true,

  // Typography & Motion Extras
  splitTextHero: true,
  marqueeTicker: true,
  outlinedFillText: true,
  videoMaskedHeadline: true,
  webglAuroraShader: true,
  constellationParticles: true,
  morphingLiquidBlobs: true,
  lottieDispatchIcon: true,
  skeletonLoaders: true,
  viewTransitionsApi: true,
} as const;
