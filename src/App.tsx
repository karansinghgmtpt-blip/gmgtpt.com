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
import { CustomerDashboard } from './pages/CustomerDashboard';
import { DriverDashboard } from './pages/DriverDashboard';
import { AdminDashboard } from './pages/AdminDashboard';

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

  const navigate = useCallback((nextPath: string) => {
    if (nextPath !== window.location.pathname) {
      window.history.pushState({}, '', nextPath);
    }
    setPath(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const isInternalConsole = path === '/admin' || path === '/driver';

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#10243A]">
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
        {path === '/dashboard' && <CustomerDashboard onNavigate={navigate} />}
        {path === '/driver' && <DriverDashboard onNavigate={navigate} />}
        {path === '/admin' && <AdminDashboard onNavigate={navigate} />}
        {![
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
          '/dashboard',
          '/driver',
          '/admin',
        ].includes(path) && <HomePage onNavigate={navigate} />}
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
