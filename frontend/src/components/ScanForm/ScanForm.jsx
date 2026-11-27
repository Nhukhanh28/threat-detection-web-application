import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import EmailForm from './EmailForm.jsx';
import SmsForm from './SmsForm.jsx';
import FileForm from './FileForm.jsx';
import ErrorBanner from '../ErrorBanner.jsx';
import { SCAN_EXAMPLES } from '../scanExamples.js';
import './ScanForm.css';

const TABS = [
  { id: 'email', label: 'Email', Form: EmailForm },
  { id: 'sms', label: 'SMS', Form: SmsForm },
  { id: 'malware', label: 'File', Form: FileForm },
];
// Holds the active tab, submit state and server errors.
// All three forms stay mounted (inactive ones are hidden), so each tab keeps its draft.
const ScanForm = forwardRef(function ScanForm({ onSubmit }, ref) {
  const [activeTab, setActiveTab] = useState('email');
  const [serverError, setServerError] = useState(null);

  const formRefs = { email: useRef(null), sms: useRef(null), malware: useRef(null) };

  useImperativeHandle(ref, () => ({
    loadExample(channel) {
      const example = SCAN_EXAMPLES[channel];
      const formRef = formRefs[channel];
      if (!example || !formRef) {
        throw new Error(`No scan example exists for channel "${channel}".`);
      }
      formRef.current?.loadExample(example);
      setServerError(null);
      setActiveTab(channel);
    },
    loadDraft(draft) {
      if (!draft || !formRefs[draft.kind]) return;
      formRefs[draft.kind].current?.setDraft(draft.payload);
      setActiveTab(draft.kind);
      setServerError(null);
    },
  }));

  function switchTab(id) {
    if (id === activeTab) return;
    formRefs[activeTab].current?.clearErrors(); // errors are cleared, drafts are kept
    setServerError(null);
    setActiveTab(id);
  }

  function handleScan(kind, payload) {
    setServerError(null);
    onSubmit?.({ kind, payload });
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
            onClick={() => switchTab(id)}
          >
            <span className="tabs__icon" aria-hidden="true">
              {id === 'email' ? (
                <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
              ) : id === 'sms' ? (
                <svg viewBox="0 0 24 24"><path d="M20 15a3 3 0 0 1-3 3H8l-5 3V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3z" /></svg>
              ) : (
                <svg viewBox="0 0 24 24"><path d="M8 3h8l4 4v14H8z" /><path d="M16 3v5h5M5 7H4v14h12v-1" /></svg>
              )}
            </span>
            {label}
          </button>
        ))}
      </div>

      <ErrorBanner error={serverError} onDismiss={() => setServerError(null)} />

      {TABS.map(({ id, Form }) => (
        <div key={id} id={`panel-${id}`} role="tabpanel" aria-labelledby={`tab-${id}`} hidden={activeTab !== id}>
          <Form ref={formRefs[id]} onScan={(payload) => handleScan(id, payload)} />
        </div>
      ))}
    </section>
  );
});

export default ScanForm;
