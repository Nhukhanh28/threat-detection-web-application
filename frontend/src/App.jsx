import { useCallback, useContext, useState } from 'react';
import AppShell from './components/layout/AppShell.jsx';
import { ScanProvider } from './context/ScanContext.jsx';
import { ScanContext } from './context/scanContext.js';
import { routeHref, useHashRoute } from './lib/useHashRoute.js';
import DashboardPage from './pages/DashboardPage.jsx';
import HistoricalReportsPage from './pages/HistoricalReportsPage.jsx';
import ModelInfoPage from './pages/ModelInfoPage.jsx';
import NewScanPage from './pages/NewScanPage.jsx';
import ScanProcessing from './pages/ScanProcessing.jsx';
import ScanResultPage from './pages/ScanResultPage.jsx';

// Keep a shorter label for the phone bottom navigation bar.
const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', short: 'Dashboard', icon: 'dashboard' },
  { id: 'scan', label: 'New Scan', short: 'New Scan', icon: 'scan' },
  { id: 'history', label: 'Historical Reports', short: 'History', icon: 'history' },
  { id: 'models', label: 'Model Info', short: 'Models', icon: 'models' },
];

function AppContent() {
  const route = useHashRoute([...NAV_ITEMS.map((item) => item.id), 'processing', 'result'], 'dashboard');
  const [lastScan, setLastScan] = useState(null);
  const { setDraft } = useContext(ScanContext);

  function handleScanStart(kind, payload) {
    // Draft state survives the hash-route transition while the scan runs.
    setDraft({ kind, payload });
    window.location.hash = routeHref('processing');
  }

  // A finished scan, or a saved one reopened from Historical Reports or the Dashboard feed, goes to the Detection Report
  const handleScanComplete = useCallback((scan) => {
    setLastScan(scan);
    window.location.hash = routeHref('result');
  }, []);

  return (
    <AppShell items={NAV_ITEMS} activeId={route === 'result' || route === 'processing' ? 'scan' : route}>
      {route === 'dashboard' && <DashboardPage onOpenReport={handleScanComplete} />}
      {(route === 'scan' || route === 'processing' || route === 'result') && (
        // While scanning, the form stays visible (blurred behind the popup) but cannot be used
        <div hidden={route === 'result'} inert={route === 'processing'}>
          <NewScanPage
            onScanStart={handleScanStart}
            isProcessing={route === 'processing'}
            onClearResult={() => setLastScan(null)}
          />
        </div>
      )}
      {route === 'processing' && <ScanProcessing onComplete={handleScanComplete} />}
      {route === 'result' && <ScanResultPage scan={lastScan} />}
      {route === 'models' && <ModelInfoPage />}
      {route === 'history' && <HistoricalReportsPage onOpenReport={handleScanComplete} />}
    </AppShell>
  );
}

export default function App() {
  return (
    <ScanProvider>
      <AppContent />
    </ScanProvider>
  );
}
