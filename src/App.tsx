import React from 'react';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { AuthProvider } from './contexts/AuthContext';

// Components
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AuthGuard } from './components/common/AuthGuard';
import { MainApp } from './components/MainApp';
import { DriverGpsTracker } from './components/regional/DriverGpsTracker';
import { StandaloneRouteMap } from './components/regional/RouteMapModal';
import { CmrScanPage } from './components/truck-tracking/CmrScanPage';
import { CMR_SCAN_PATH } from '../shared/cmr-scan';

const AppContent = () => {
  const { t } = useLanguage();

  // Allow drivers to open GPS tracker on phone without CRM login
  const path = window.location.pathname.toLowerCase();
  const search = window.location.search.toLowerCase();
  if (path === '/gps-map') return <AuthGuard><StandaloneRouteMap /></AuthGuard>;
  // Phone scanner opened from the QR code in "Слежка авто"; the phone signs in like the CRM.
  if (path === CMR_SCAN_PATH) return <ErrorBoundary t={t}><AuthGuard><CmrScanPage /></AuthGuard></ErrorBoundary>;
  if (path.startsWith('/gps') || path.startsWith('/track') || search.includes('track=') || search.includes('driver=')) {
    return <DriverGpsTracker />;
  }

  return (
    <ErrorBoundary t={t}>
      <AuthGuard>
        <MainApp />
      </AuthGuard>
    </ErrorBoundary>
  );
};

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </LanguageProvider>
  );
}
