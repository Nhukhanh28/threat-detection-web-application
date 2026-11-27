import { useContext, useEffect, useRef } from 'react';
import ScanForm from '../components/ScanForm/ScanForm.jsx';
import { ScanContext } from '../context/scanContext.js';
import { routeHref } from '../lib/useHashRoute.js';
import './pages.css';

export default function NewScanPage() {
  const { draft, setDraft } = useContext(ScanContext);
  const formRef = useRef(null);

  useEffect(() => {
    if (draft) formRef.current?.loadDraft(draft);
  }, [draft]);

  function handleSubmit(nextDraft) {
    setDraft(nextDraft);
    window.location.hash = routeHref('processing');
  }

  return (
    <div className="page page--narrow">
      <header className="page__head">
        <h1>New Scan</h1>
        <p className="page__sub">Submit an email, a text message or a file to check it for threats.</p>
      </header>
      <ScanForm ref={formRef} onSubmit={handleSubmit} />
    </div>
  );
}
