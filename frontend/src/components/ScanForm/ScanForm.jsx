import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import EmailForm from './EmailForm.jsx';
import SmsForm from './SmsForm.jsx';
import FileForm from './FileForm.jsx';
import ErrorBanner from '../ErrorBanner.jsx';
<<<<<<< Updated upstream
import ChannelIcon from '../ChannelIcon.jsx';
import { SCAN_EXAMPLES } from '../scanExamples.js';
=======
>>>>>>> Stashed changes
import './ScanForm.css';

const TABS = [
  { id: 'email', label: 'Email', Form: EmailForm },
  { id: 'sms', label: 'SMS', Form: SmsForm },
  { id: 'malware', label: 'File', Form: FileForm },
];
// Holds the active tab, submit state and server errors.
// All three forms stay mounted (inactive ones are hidden), so each tab keeps its draft.
// onTabChange (optional) tells the page which tab is open, e.g. to show the matching example.
const ScanForm = forwardRef(function ScanForm({ onSubmit, onTabChange }, ref) {
  const [activeTab, setActiveTab] = useState('email');
  const [serverError, setServerError] = useState(null);

  const formRefs = { email: useRef(null), sms: useRef(null), malware: useRef(null) };

  // Every tab change goes through here so the page is always told about it.
  function selectTab(id) {
    setActiveTab(id);
    onTabChange?.(id);
  }

  useImperativeHandle(ref, () => ({
<<<<<<< Updated upstream
    loadExample(channel) {
      const example = SCAN_EXAMPLES[channel];
      const formRef = formRefs[channel];
      if (!example || !formRef) {
        throw new Error(`No scan example exists for channel "${channel}".`);
      }
      formRef.current?.loadExample(example);
      setServerError(null);
      selectTab(channel);
    },
=======
>>>>>>> Stashed changes
    loadDraft(draft) {
      if (!draft || !formRefs[draft.kind]) return;
      formRefs[draft.kind].current?.setDraft(draft.payload);
      selectTab(draft.kind);
      setServerError(null);
    },
  }));

  function switchTab(id) {
    if (id === activeTab) return;
    formRefs[activeTab].current?.clearErrors(); // errors are cleared, drafts are kept
    setServerError(null);
    selectTab(id);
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
              <ChannelIcon channel={id} />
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
