import { useState } from 'react';
import AppShell from './components/layout/AppShell.jsx';
import ScanResult from './components/ScanResult.jsx';
import { routeHref, useHashRoute } from './lib/useHashRoute.js';
import DashboardPage from './pages/DashboardPage.jsx';
import ModelInfoPage from './pages/ModelInfoPage.jsx';
import NewScanPage from './pages/NewScanPage.jsx';
import PlaceholderPage from './pages/PlaceholderPage.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'scan', label: 'New Scan', icon: 'scan' },
  { id: 'history', label: 'Historical Reports', icon: 'history' },
  { id: 'models', label: 'Model Info', icon: 'models' },
];
// 'report' is reached after a scan, so it is a valid route but not a menu item
const ROUTES = [...NAV_ITEMS.map((item) => item.id), 'report'];

export default function App() {
  const route = useHashRoute(ROUTES, 'dashboard');
  const [lastResult, setLastResult] = useState(null); // the most recent scan result

  function handleScanComplete(result) {
    setLastResult(result);
    window.location.hash = routeHref('report'); // go to the report page
  }

  return (
    // On the report page, keep "New Scan" highlighted in the menu
    <AppShell items={NAV_ITEMS} activeId={route === 'report' ? 'scan' : route}>
      {route === 'dashboard' && <DashboardPage />}
      {route === 'scan' && <NewScanPage onScanComplete={handleScanComplete} />}
      {route === 'models' && <ModelInfoPage />}
      {route === 'history' && (
        <PlaceholderPage title="Historical Reports">
          The searchable scan history is being built separately. Recent scans are listed on the Dashboard.
        </PlaceholderPage>
      )}
      {/* TEMPORARY: replaced by the Detection Report page when it is merged */}
      {route === 'report' &&
        (lastResult ? (
          <div className="page page--narrow">
            <ScanResult result={lastResult} />
          </div>
        ) : (
          <PlaceholderPage title="Detection Report">
            No scan yet. <a href={routeHref('scan')}>Start a new scan</a>.
          </PlaceholderPage>
        ))}
    </AppShell>
  );
}
