import { useRef, useState } from 'react';
import ExampleScanInput from './components/ExampleScanInput.jsx';
import HowItWorks from './components/HowItWorks.jsx';
import ScanForm from './components/ScanForm/ScanForm.jsx';
import ScanResult from './components/ScanResult.jsx';
import './AppLayout.css';

export default function App() {
  const [result, setResult] = useState(null);
  const scanFormRef = useRef(null);

  return (
    <main className="app-shell">
      <header className="page-header">
        <h1>Message / File Submission</h1>
        <p>Scan suspicious emails, SMS or files for phishing and malware threats</p>
      </header>
      <div className="submission-layout">
        <div className="submission-primary">
          <ScanForm
            ref={scanFormRef}
            onResult={setResult}
          />
          <ScanResult result={result} />
        </div>
        <aside className="submission-sidebar" aria-label="Scanning guide">
          <HowItWorks />
          <ExampleScanInput onSelect={(channel) => scanFormRef.current?.loadExample(channel)} />
        </aside>
      </div>
    </main>
  );
}