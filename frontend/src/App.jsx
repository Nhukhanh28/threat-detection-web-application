import { useCallback, useContext, useState } from 'react';
import AppShell from './components/layout/AppShell.jsx';
import { ScanProvider } from './context/ScanContext.jsx';
import { ScanContext } from './context/scanContext.js';
import { routeHref, useHashRoute } from './lib/useHashRoute.js';
import DashboardPage from './pages/DashboardPage.jsx';
import ModelInfoPage from './pages/ModelInfoPage.jsx';
import NewScanPage from './pages/NewScanPage.jsx';
import PlaceholderPage from './pages/PlaceholderPage.jsx';
import ScanProcessing from './pages/ScanProcessing.jsx';
import ScanResultPage from './pages/ScanResultPage.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'scan', label: 'New Scan', icon: 'scan' },
  { id: 'history', label: 'Historical Reports', icon: 'history' },
  { id: 'models', label: 'Model Info', icon: 'models' },
];

function AppContent() {
  const route = useHashRoute([...NAV_ITEMS.map((item) => item.id), 'processing', 'result'], 'dashboard');
  const [lastScan, setLastScan] = useState(null);
  const { setDraft } = useContext(ScanContext);

  function handleScanStart(kind, payload) {
    setDraft({ kind, payload });
    window.location.hash = routeHref('processing');
  }

  const handleScanComplete = useCallback((scan) => {
    setLastScan(scan);
    window.location.hash = routeHref('result');
  }, []);

  return (
    <AppShell items={NAV_ITEMS} activeId={route === 'result' || route === 'processing' ? 'scan' : route}>
      {route === 'dashboard' && <DashboardPage />}
      {(route === 'scan' || route === 'processing' || route === 'result') && (
        <div hidden={route !== 'scan'}>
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
      {route === 'history' && (
        <PlaceholderPage title="Historical Reports">
          The searchable scan history is being built separately. Recent scans are listed on the Dashboard.
        </PlaceholderPage>
      )}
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
