import AppShell from './components/layout/AppShell.jsx';
import { useHashRoute } from './lib/useHashRoute.js';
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

export default function App() {
  const route = useHashRoute(NAV_ITEMS.map((item) => item.id), 'dashboard');

  return (
    <AppShell items={NAV_ITEMS} activeId={route}>
      {route === 'dashboard' && <DashboardPage />}
      {route === 'scan' && <NewScanPage />}
      {route === 'models' && <ModelInfoPage />}
      {route === 'history' && (
        <PlaceholderPage title="Historical Reports">
          The searchable scan history is being built separately. Recent scans are listed on the Dashboard.
        </PlaceholderPage>
      )}
    </AppShell>
  );
}
