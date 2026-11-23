import { useRef, useState } from 'react';
import EmailForm from './EmailForm.jsx';
import SmsForm from './SmsForm.jsx';
import FileForm from './FileForm.jsx';
import ErrorBanner from '../ErrorBanner.jsx';
import { submitScan } from '../../api/scanApi.js';
import './ScanForm.css';

const TABS = [
  { id: 'email', label: 'Email', Form: EmailForm },
  { id: 'sms', label: 'SMS', Form: SmsForm },
  { id: 'malware', label: 'Malware', Form: FileForm },
];

// Holds the active tab, submit state and server errors.
// All three forms stay mounted (inactive ones are hidden), so each tab keeps its draft.
export default function ScanForm({ onResult }) {
  const [activeTab, setActiveTab] = useState('email');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState(null);

  const submittingRef = useRef(false); // blocks rapid double-clicks before state updates
  const formRefs = { email: useRef(null), sms: useRef(null), malware: useRef(null) };

  function switchTab(id) {
    if (id === activeTab) return;
    formRefs[activeTab].current?.clearErrors(); // errors are cleared, drafts are kept
    setServerError(null);
    setActiveTab(id);
  }

  async function handleScan(kind, payload) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setServerError(null);
    try {
      const result = await submitScan(kind, payload);
      onResult?.(result, kind);
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        formRefs[kind].current?.setFieldErrors(err.fieldErrors);
      } else {
        setServerError(err);
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <section className="scan-form" aria-label="Message and file submission">
      <div className="tabs" role="tablist">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={activeTab === id}
            aria-controls={`panel-${id}`}
            className={`tabs__tab${activeTab === id ? ' tabs__tab--active' : ''}`}
            disabled={isSubmitting}
            onClick={() => switchTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <ErrorBanner error={serverError} onDismiss={() => setServerError(null)} />

      {TABS.map(({ id, Form }) => (
        <div key={id} id={`panel-${id}`} role="tabpanel" aria-labelledby={`tab-${id}`} hidden={activeTab !== id}>
          <Form ref={formRefs[id]} isSubmitting={isSubmitting} onScan={(payload) => handleScan(id, payload)} />
        </div>
      ))}
    </section>
  );
}
