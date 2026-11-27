import { useRef } from 'react';
import ScanForm from '../components/ScanForm/ScanForm.jsx';
import ExampleScanInput from '../components/ExampleScanInput.jsx';
import HowItWorks from '../components/HowItWorks.jsx';
import { announceScanCompleted } from '../lib/scanEvents.js';
import '../AppLayout.css';
import './pages.css';

export default function NewScanPage({ onScanComplete, onClearResult }) {
  const scanFormRef = useRef(null);

  function handleResult(result, kind, input) {
    announceScanCompleted(result); // the Dashboard refreshes as soon as a scan is saved
    onScanComplete?.({
      result,
      channel: result.channel ?? kind,
      input,
      scannedAt: new Date().toISOString(),
    });
  }

  function loadExample(channel) {
    scanFormRef.current?.loadExample(channel);
  }

  return (
    <div className="page page--scan">
      <header className="page__head">
        <h1>New Scan</h1>
        <p className="page__sub">Submit an email, a text message or a file to check it for threats.</p>
      </header>
      <div className="submission-layout">
        <div className="submission-primary">
          <ScanForm
            ref={scanFormRef}
            onResult={handleResult}
            onClearResult={onClearResult}
          />
        </div>
        <aside className="submission-sidebar" aria-label="Scan help">
          <ExampleScanInput onSelect={loadExample} />
          <HowItWorks />
        </aside>
      </div>
    </div>
  );
}
