import { useState } from 'react';
import ScanForm from '../components/ScanForm/ScanForm.jsx';
import ScanResult from '../components/ScanResult.jsx';
import { announceScanCompleted } from '../lib/scanEvents.js';
import './pages.css';

export default function NewScanPage() {
  const [result, setResult] = useState(null);
  const [source, setSource] = useState(null);

  function handleResult(next, submitted) {
    setResult(next);
    setSource(submitted);
    announceScanCompleted(next); // the Dashboard refreshes as soon as a scan is saved
  }

  return (
    <div className="page page--narrow">
      <header className="page__head">
        <h1>New Scan</h1>
        <p className="page__sub">Submit an email, a text message or a file to check it for threats.</p>
      </header>
      <ScanForm onResult={handleResult} />
      <ScanResult result={result} source={source} />
    </div>
  );
}
