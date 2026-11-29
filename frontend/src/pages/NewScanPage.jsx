import { useContext, useEffect, useRef, useState } from 'react';
import ScanForm from '../components/ScanForm/ScanForm.jsx';
import HowItWorks from '../components/HowItWorks.jsx';
import ExampleScanInput from '../components/ExampleScanInput.jsx';
import { ScanContext } from '../context/scanContext.js';
import { routeHref } from '../lib/useHashRoute.js';
import '../AppLayout.css';
import './pages.css';

// New Scan page (Figma: "Message / File Submission").
// The form only builds a draft; ScanProcessing sends it and then opens the result page.
export default function NewScanPage() {
  const { draft, setDraft } = useContext(ScanContext);
  const formRef = useRef(null); // lets the draft and the example card fill in the form
  const [channel, setChannel] = useState('email'); // open tab, so the example card matches it

  // Coming back from Processing/Result: refill the form with the last draft
  useEffect(() => {
    if (draft) formRef.current?.loadDraft(draft);
  }, [draft]);

  function handleSubmit(nextDraft) {
    setDraft(nextDraft);
    window.location.hash = routeHref('processing');
  }

  return (
    <div className="page">
      <header className="page-header">
        <h1>Message / File Submission</h1>
        <p>Scan suspicious emails, SMS or files for phishing and malware threats</p>
      </header>

      <div className="submission-layout">
        <div className="submission-primary">
          <ScanForm ref={formRef} onSubmit={handleSubmit} onTabChange={setChannel} />
        </div>
        <aside className="submission-sidebar" aria-label="Help">
          <HowItWorks />
          <ExampleScanInput
            channel={channel}
            onSelect={(id) => formRef.current?.loadExample(id)}
          />
        </aside>
      </div>
    </div>
  );
}
