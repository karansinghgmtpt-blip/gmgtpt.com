import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { SiteProvider } from './context/SiteContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { ServicesPage } from './pages/ServicesPage';
import { FleetPage } from './pages/FleetPage';
import { CoveragePage } from './pages/CoveragePage';
import { QuotePage } from './pages/QuotePage';
import { BookTruckPage } from './pages/BookTruckPage';
import { TrackBookingPage } from './pages/TrackBookingPage';
import { ContactPage } from './pages/ContactPage';
import { LoginPage } from './pages/LoginPage';
import {
  AdminLoginPage,
  CustomerAuthPage,
  DriverAuthPage,
  ResetPasswordPage,
} from './pages/PortalAuthPages';
import {
  CustomerDashboard
} from './pages/CustomerDashboard';
import { DriverDashboard } from './pages/DriverDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { MotionShell, safeStartViewTransition } from './components/MotionShell';
import { DEFAULT_PUBLIC_ORIGIN, resolveSeoForPath } from './lib/seoMeta';

const KNOWN_ROUTES = [
  '/',
  '/about',
  '/services',
  '/fleet',
  '/coverage',
  '/quote',
  '/book',
  '/track',
  '/contact',
  '/login',
  '/reset-password',
  '/customer/signup',
  '/customer/login',
  '/customer/dashboard',
  '/dashboard',
  '/driver/signup',
  '/driver/login',
  '/driver/dashboard',
  '/driver',
  '/admin/login',
  '/admin/dashboard',
  '/admin',
];

function AppShell() {
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');
  const [quoteServicePrefill, setQuoteServicePrefill] = useState<string>('');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname || '/');
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('popstate', onPop);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('gmp-quota-exceeded', onQuota);
    };
  }, []);

  useEffect(() => {
    const isLocalOrigin = /^(localhost|127\.0\.0\.1|0\.0\.0\.0)$/i.test(window.location.hostname);
    const origin = isLocalOrigin ? DEFAULT_PUBLIC_ORIGIN : window.location.origin;
    const seo = resolveSeoForPath(path, origin);

    document.title = seo.title;

    const upsertMeta = (attrName: 'name' | 'property', key: string, value: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', value);
    };

    let canonicalEl = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', seo.canonicalUrl);

    upsertMeta('name', 'description', seo.description);
    upsertMeta('name', 'robots', seo.robots);
    upsertMeta('property', 'og:site_name', seo.siteName);
    upsertMeta('property', 'og:type', seo.ogType);
    upsertMeta('property', 'og:title', seo.title);
    upsertMeta('property', 'og:description', seo.description);
    upsertMeta('property', 'og:url', seo.url);
    upsertMeta('property', 'og:image', seo.imageUrl);
    if (seo.imageUrl.startsWith('https://')) {
      upsertMeta('property', 'og:image:secure_url', seo.imageUrl);
    }
    upsertMeta('property', 'og:image:type', seo.imageType);
    upsertMeta('property', 'og:image:width', String(seo.imageWidth));
    upsertMeta('property', 'og:image:height', String(seo.imageHeight));
    upsertMeta('property', 'og:image:alt', seo.imageAlt);
    upsertMeta('name', 'twitter:card', seo.twitterCard);
    upsertMeta('name', 'twitter:title', seo.title);
    upsertMeta('name', 'twitter:description', seo.description);
    upsertMeta('name', 'twitter:image', seo.imageUrl);
    upsertMeta('name', 'twitter:image:alt', seo.imageAlt);
  }, [path]);

  const navigate = useCallback((nextPath: string) => {
    const nextPathname = nextPath.split('?')[0] || '/';
    if (nextPath !== window.location.pathname + window.location.search) {
      window.history.pushState({}, '', nextPath);
    }

    const applyNav = () => {
      setPath(nextPathname);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };

    safeStartViewTransition(applyNav);
  }, []);

  const isInternalConsole = [
    '/admin',
    '/admin/dashboard',
    '/driver',
    '/driver/dashboard',
  ].includes(path);

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#10243A]">
      <MotionShell enabled={!isInternalConsole} currentPath={path} />
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {!isInternalConsole && <Navbar currentPath={path} onNavigate={navigate} />}

      <main className="flex-1">
        {path === '/' && <HomePage onNavigate={navigate} />}
        {path === '/about' && <AboutPage onNavigate={navigate} />}
        {path === '/services' && (
          <ServicesPage
            onSelectServiceQuote={(serviceName) => {
              setQuoteServicePrefill(serviceName);
              navigate('/quote');
            }}
          />
        )}
        {path === '/fleet' && <FleetPage onNavigate={navigate} />}
        {path === '/coverage' && <CoveragePage onNavigate={navigate} />}
        {path === '/quote' && <QuotePage initialService={quoteServicePrefill} />}
        {path === '/book' && <BookTruckPage />}
        {path === '/track' && <TrackBookingPage onNavigate={navigate} />}
        {path === '/contact' && <ContactPage />}
        {path === '/login' && <LoginPage onNavigate={navigate} />}
        {path === '/reset-password' && <ResetPasswordPage onNavigate={navigate} />}

        {path === '/customer/signup' && <CustomerAuthPage mode="signup" onNavigate={navigate} />}
        {path === '/customer/login' && <CustomerAuthPage mode="login" onNavigate={navigate} />}
        {(path === '/customer/dashboard' || path === '/dashboard') && (
          <CustomerDashboard onNavigate={navigate} />
        )}

        {path === '/driver/signup' && <DriverAuthPage mode="signup" onNavigate={navigate} />}
        {path === '/driver/login' && <DriverAuthPage mode="login" onNavigate={navigate} />}
        {(path === '/driver/dashboard' || path === '/driver') && (
          <DriverDashboard onNavigate={navigate} />
        )}

        {path === '/admin/login' && <AdminLoginPage onNavigate={navigate} />}
        {(path === '/admin/dashboard' || path === '/admin') && (
          <AdminDashboard onNavigate={navigate} />
        )}

        {!KNOWN_ROUTES.includes(path) && <HomePage onNavigate={navigate} />}
      </main>

      {!isInternalConsole && <Footer onNavigate={navigate} />}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SiteProvider>
        <AppShell />
      </SiteProvider>
    </AuthProvider>
  );
}
