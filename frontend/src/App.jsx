import { useState } from 'react';
import AppShell from './components/layout/AppShell.jsx';
import { routeHref, useHashRoute } from './lib/useHashRoute.js';
import DashboardPage from './pages/DashboardPage.jsx';
import ModelInfoPage from './pages/ModelInfoPage.jsx';
import NewScanPage from './pages/NewScanPage.jsx';
import PlaceholderPage from './pages/PlaceholderPage.jsx';
import ScanResultPage from './pages/ScanResultPage.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'scan', label: 'New Scan', icon: 'scan' },
  { id: 'history', label: 'Historical Reports', icon: 'history' },
  { id: 'models', label: 'Model Info', icon: 'models' },
];

export default function App() {
  const route = useHashRoute([...NAV_ITEMS.map((item) => item.id), 'result'], 'dashboard');
  const [lastScan, setLastScan] = useState(null);

  function handleScanComplete(scan) {
    setLastScan(scan);
    window.location.hash = routeHref('result');
  }

  return (
    <AppShell items={NAV_ITEMS} activeId={route === 'result' ? 'scan' : route}>
      {route === 'dashboard' && <DashboardPage />}
      {(route === 'scan' || route === 'result') && (
        <div hidden={route !== 'scan'}>
          <NewScanPage
            onScanComplete={handleScanComplete}
            onClearResult={() => setLastScan(null)}
          />
        </div>
      )}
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
