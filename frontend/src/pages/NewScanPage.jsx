import { useRef, useState } from 'react';
import ScanForm from '../components/ScanForm/ScanForm.jsx';
import HowItWorks from '../components/HowItWorks.jsx';
import ExampleScanInput from '../components/ExampleScanInput.jsx';
import { announceScanCompleted } from '../lib/scanEvents.js';
import '../AppLayout.css';
import './pages.css';

// New Scan page (Figma: "Message / File Submission").
// It does not show results itself: each result goes to App through onScanComplete,
// and `loadingView` (the Loading page, added when it is merged) is shown while a scan runs.
export default function NewScanPage({ onScanComplete, loadingView = null }) {
  const formRef = useRef(null); // lets the example card fill in the form
  const [isScanning, setIsScanning] = useState(false);

  function handleResult(result, kind) {
    announceScanCompleted(result); // keeps the Dashboard's live update working
    onScanComplete?.(result, kind);
  }

  return (
    <div className="page">
      <header className="page-header">
        <h1>Message / File Submission</h1>
        <p>Scan suspicious emails, SMS or files for phishing and malware threats</p>
      </header>

      {isScanning && loadingView}

      {/* Hidden, not removed, while scanning: the request runs inside ScanForm */}
      <div className="submission-layout" hidden={isScanning && loadingView != null}>
        <div className="submission-primary">
          <ScanForm ref={formRef} onResult={handleResult} onSubmitting={setIsScanning} />
        </div>
        <aside className="submission-sidebar" aria-label="Help">
          <HowItWorks />
          <ExampleScanInput onSelect={(channel) => formRef.current?.loadExample(channel)} />
        </aside>
      </div>
    </div>
  );
}