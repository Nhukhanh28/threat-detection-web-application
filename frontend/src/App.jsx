import AppShell from './components/layout/AppShell.jsx';
import { useHashRoute } from './lib/useHashRoute.js';
import { ScanProvider } from './context/ScanContext.jsx';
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

export default function App() {
  const route = useHashRoute(
    [...NAV_ITEMS.map((item) => item.id), 'processing', 'result'],
    'dashboard',
  );
  const [routeName, scanId] = route.split('/');
  const activeId = routeName === 'processing' || routeName === 'result' ? 'scan' : routeName;

  return (
    <ScanProvider>
      <AppShell items={NAV_ITEMS} activeId={activeId}>
        {routeName === 'dashboard' && <DashboardPage />}
        {routeName === 'scan' && <NewScanPage />}
        {routeName === 'processing' && <ScanProcessing />}
        {routeName === 'result' && <ScanResultPage scanId={scanId} />}
        {routeName === 'models' && <ModelInfoPage />}
        {routeName === 'history' && (
          <PlaceholderPage title="Historical Reports">
            The searchable scan history is being built separately. Recent scans are listed on the Dashboard.
          </PlaceholderPage>
        )}
      </AppShell>
    </ScanProvider>
  );
}
