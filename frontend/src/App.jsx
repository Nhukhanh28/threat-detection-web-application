import { useEffect, useRef, useState } from 'react';
import ExampleScanInput from './components/ExampleScanInput.jsx';
import HowItWorks from './components/HowItWorks.jsx';
import ScanForm from './components/ScanForm/ScanForm.jsx';
import ScanProgress from './components/ScanProgress.jsx';
import ScanResult from './components/ScanResult.jsx';
import './AppLayout.css';

export default function App() {
  const [result, setResult] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scanFormRef = useRef(null);
  const submissionStartedAt = useRef(null);
  const hideProgressTimer = useRef(null);
  const isLoadingPreview = new URLSearchParams(window.location.search).get('preview') === 'loading';

  useEffect(() => () => {
    if (hideProgressTimer.current !== null) {
      clearTimeout(hideProgressTimer.current);
    }
  }, []);

  function handleSubmitting(submitting) {
    if (hideProgressTimer.current !== null) {
      clearTimeout(hideProgressTimer.current);
      hideProgressTimer.current = null;
    }

    if (submitting) {
      submissionStartedAt.current = Date.now();
      setIsSubmitting(true);
      return;
    }

    const elapsedMs = submissionStartedAt.current === null
      ? 5000
      : Date.now() - submissionStartedAt.current;
    const remainingMs = Math.max(0, 5000 - elapsedMs);

    hideProgressTimer.current = setTimeout(() => {
      setIsSubmitting(false);
      submissionStartedAt.current = null;
      hideProgressTimer.current = null;
    }, remainingMs);
  }

  return (
    <>
      <main className="app-shell" hidden={isSubmitting || isLoadingPreview}>
        <header className="page-header">
          <h1>Message / File Submission</h1>
          <p>Scan suspicious emails, SMS or files for phishing, spam and malware threats</p>
        </header>
        <div className="submission-layout">
          <div className="submission-primary">
            <ScanForm
              ref={scanFormRef}
              onResult={setResult}
              onSubmitting={handleSubmitting}
            />
            <ScanResult result={result} />
          </div>
          <aside className="submission-sidebar" aria-label="Scanning guide">
            <HowItWorks />
            <ExampleScanInput onSelect={(channel) => scanFormRef.current?.loadExample(channel)} />
          </aside>
        </div>
      </main>
      {(isSubmitting || isLoadingPreview) && <ScanProgress />}
    </>
  );
}
