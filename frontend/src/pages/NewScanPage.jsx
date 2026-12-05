import { useRef } from 'react';
import ScanForm from '../components/ScanForm/ScanForm.jsx';
import ExampleScanInput from '../components/ExampleScanInput.jsx';
import HowItWorks from '../components/HowItWorks.jsx';
import '../AppLayout.css';
import './pages.css';

export default function NewScanPage({ onScanStart, isProcessing, onClearResult }) {
  const scanFormRef = useRef(null);

  function loadExample(channel) {
    scanFormRef.current?.loadExample(channel);
  }

  function showExamples() {
    // Move both keyboard focus and viewport to the example section on small screens.
    const heading = document.getElementById('example-scan-title');
    heading?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    heading?.focus({ preventScroll: true });
  }

  return (
    <div className="page page--scan">
      <header className="page__head">
        <h1>New Scan</h1>
        <p className="page__sub">Submit an email, a text message or a file to check it for threats.</p>
        {/* Phones: the three steps and the examples link come before the form (the full
            "How it works" card is in the sidebar, which sits below the form on a phone) */}
        <ol className="scan-steps" aria-label="How to scan">
          <li><span aria-hidden="true">1</span>Choose Email, SMS or File</li>
          <li><span aria-hidden="true">2</span>Enter or upload the content</li>
          <li><span aria-hidden="true">3</span>Review the result and recommendation</li>
        </ol>
        <button type="button" className="scan-steps__examples" onClick={showExamples}>
          Not sure what to enter? Try an example
        </button>
      </header>
      <div className="submission-layout">
        <div className="submission-primary">
          <ScanForm
            ref={scanFormRef}
            onScanStart={onScanStart}
            isProcessing={isProcessing}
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
