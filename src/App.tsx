import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { SiteProvider } from './context/SiteContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { InactivityWarningModal } from './components/InactivityWarningModal';
import { MotionShell, safeStartViewTransition } from './components/MotionShell';
import { BookTruckPromoModal } from './components/BookTruckPromoModal';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { GlassOTP } from './components/GlassOTP';
import { WhatsAppFloatingButton } from './components/WhatsAppFloatingButton';
import { resolveSeoForPath } from './lib/seoMeta';
import { testFirestoreConnection } from './lib/firebase';

import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { ServicesPage } from './pages/ServicesPage';
import { FleetPage } from './pages/FleetPage';
import { CoveragePage } from './pages/CoveragePage';
import { BookTruckPage } from './pages/BookTruckPage';
import { QuotePage } from './pages/QuotePage';
import { TrackBookingPage } from './pages/TrackBookingPage';
import { ContactPage } from './pages/ContactPage';
import { LoginPage } from './pages/LoginPage';
import {
  AdminLoginPage,
  CustomerAuthPage,
  DriverAuthPage,
  ResetPasswordPage,
} from './pages/PortalAuthPages';
import { CustomerDashboard } from './pages/CustomerDashboard';
import { DriverDashboard } from './pages/DriverDashboard';
import { AdminDashboard } from './pages/AdminDashboard';
import { GmailPage } from './pages/GmailPage';
import { FormsPage } from './pages/FormsPage';
import { DocsPage } from './pages/DocsPage';
import { FlyerPage } from './pages/FlyerPage';
import { LogoRevealPage } from './pages/LogoRevealPage';
import { SiteMapPage } from './pages/SiteMapPage';
import { LegalAndFaqPage } from './pages/LegalAndFaqPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { ClientsPage } from './pages/ClientsPage';

function normalizePath(raw: string): string {
  const onlyPath = (raw || '/').split('?')[0].split('#')[0].trim();
  if (!onlyPath || onlyPath === '/') return '/';
  const cleaned = onlyPath.replace(/\/+$/, '');
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`;
}

function isPortalDashboardRoute(path: string): boolean {
  return (
    path === '/customer/dashboard' ||
    path === '/dashboard' ||
    path === '/driver/dashboard' ||
    path === '/driver' ||
    path === '/admin/dashboard' ||
    path === '/admin'
  );
}

function AppRouter() {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));
  const [selectedServiceQuote, setSelectedServiceQuote] = useState<string>('');

  const scrollToHashOrTop = useCallback((hash?: string) => {
    const cleanHash = (hash || '').replace(/^#/, '').trim();
    if (cleanHash) {
      window.setTimeout(() => {
        const el = document.getElementById(cleanHash);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      }, 60);
      return;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigate = useCallback(
    (nextPath: string) => {
      const cleanTarget = normalizePath(nextPath);
      const hashIndex = nextPath.indexOf('#');
      const targetHash = hashIndex >= 0 ? nextPath.slice(hashIndex + 1) : '';
      safeStartViewTransition(() => {
        if (`${window.location.pathname}${window.location.hash}` !== nextPath) {
          window.history.pushState({}, '', nextPath);
        }
        setPath(cleanTarget);
        scrollToHashOrTop(targetHash);
      });
    },
    [scrollToHashOrTop]
  );

  useEffect(() => {
    if (window.location.hash) {
      scrollToHashOrTop(window.location.hash);
    }
  }, [scrollToHashOrTop]);

  useEffect(() => {
    const onPopState = () => {
      setPath(normalizePath(window.location.pathname));
      scrollToHashOrTop(window.location.hash);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [scrollToHashOrTop]);

  useEffect(() => {
    void testFirestoreConnection();
  }, []);

  useEffect(() => {
    const meta = resolveSeoForPath(path, window.location.origin);
    document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', meta.description);
    const ogTitleEl = document.querySelector('meta[property="og:title"]');
    if (ogTitleEl) ogTitleEl.setAttribute('content', meta.title);
    const ogDescEl = document.querySelector('meta[property="og:description"]');
    if (ogDescEl) ogDescEl.setAttribute('content', meta.description);
    const ogUrlEl = document.querySelector('meta[property="og:url"]');
    if (ogUrlEl) ogUrlEl.setAttribute('content', meta.url);
    const ogImageEl = document.querySelector('meta[property="og:image"]');
    if (ogImageEl) ogImageEl.setAttribute('content', meta.imageUrl);
    const twTitleEl = document.querySelector('meta[name="twitter:title"]');
    if (twTitleEl) twTitleEl.setAttribute('content', meta.title);
    const twDescEl = document.querySelector('meta[name="twitter:description"]');
    if (twDescEl) twDescEl.setAttribute('content', meta.description);
    const twImageEl = document.querySelector('meta[name="twitter:image"]');
    if (twImageEl) twImageEl.setAttribute('content', meta.imageUrl);
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute('href', meta.canonicalUrl);
  }, [path]);

  const handleSelectServiceQuote = useCallback(
    (serviceName: string) => {
      setSelectedServiceQuote(serviceName);
      navigate('/quote');
    },
    [navigate]
  );

  const renderPage = () => {
    switch (path) {
      case '/':
        return <HomePage onNavigate={navigate} />;
      case '/about':
        return <AboutPage onNavigate={navigate} />;
      case '/services':
        return <ServicesPage onSelectServiceQuote={handleSelectServiceQuote} />;
      case '/fleet':
        return <FleetPage onNavigate={navigate} />;
      case '/clients':
        return <ClientsPage onNavigate={navigate} />;
      case '/coverage':
        return <CoveragePage onNavigate={navigate} />;
      case '/book':
        return <BookTruckPage />;
      case '/quote':
        return <QuotePage initialService={selectedServiceQuote} />;
      case '/track':
        return <TrackBookingPage onNavigate={navigate} />;
      case '/contact':
        return <ContactPage />;
      case '/login':
        return <LoginPage onNavigate={navigate} />;
      case '/customer/login':
        return <CustomerAuthPage mode="login" onNavigate={navigate} />;
      case '/customer/signup':
        return <CustomerAuthPage mode="signup" onNavigate={navigate} />;
      case '/driver/login':
        return <DriverAuthPage mode="login" onNavigate={navigate} />;
      case '/driver/signup':
        return <DriverAuthPage mode="signup" onNavigate={navigate} />;
      case '/admin/login':
        return <AdminLoginPage onNavigate={navigate} />;
      case '/reset-password':
        return <ResetPasswordPage onNavigate={navigate} />;
      case '/customer/dashboard':
      case '/dashboard':
        return <CustomerDashboard onNavigate={navigate} />;
      case '/driver/dashboard':
      case '/driver':
        return <DriverDashboard onNavigate={navigate} />;
      case '/admin/dashboard':
      case '/admin':
        return <AdminDashboard onNavigate={navigate} />;
      case '/gmail':
        return <GmailPage />;
      case '/forms':
        return <FormsPage />;
      case '/docs':
        return <DocsPage />;
      case '/flyer':
        return <FlyerPage onNavigate={navigate} />;
      case '/documents':
        return <DocumentsPage onNavigate={navigate} />;
      case '/logo-reveal':
        return <LogoRevealPage onNavigate={navigate} />;
      case '/sitemap':
        return <SiteMapPage onNavigate={navigate} />;
      case '/faq':
        return <LegalAndFaqPage section="faq" onNavigate={navigate} />;
      case '/privacy-policy':
        return <LegalAndFaqPage section="privacy" onNavigate={navigate} />;
      case '/cookie-policy':
        return <LegalAndFaqPage section="cookies" onNavigate={navigate} />;
      case '/terms':
        return <LegalAndFaqPage section="terms" onNavigate={navigate} />;
      case '/cancellation-policy':
        return <LegalAndFaqPage section="cancellation" onNavigate={navigate} />;
      case '/otp-demo':
        return (
          <GlassOTP
            onBack={() => navigate('/login')}
            onContinue={() => navigate('/customer/login')}
            showDemoToolbar
          />
        );
      default:
        return <HomePage onNavigate={navigate} />;
    }
  };

  const portalActive = isPortalDashboardRoute(path);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <MotionShell enabled={!portalActive} currentPath={path} />
      <Navbar currentPath={path} onNavigate={navigate} />
      <main className="flex-1">{renderPage()}</main>
      <Footer onNavigate={navigate} />
      <WhatsAppFloatingButton />
      <BookTruckPromoModal currentPath={path} onNavigate={navigate} />
      <CookieConsentBanner onNavigate={navigate} />
      <InactivityWarningModal />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SiteProvider>
        <AppRouter />
      </SiteProvider>
    </AuthProvider>
  );
}
