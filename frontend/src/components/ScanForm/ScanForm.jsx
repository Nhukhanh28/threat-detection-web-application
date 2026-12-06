// New Scan form: Email / SMS / File tabs. Starts a scan with the validated input, and shows
// errors the server returns for an input on the field that needs fixing.
import { forwardRef, useContext, useEffect, useImperativeHandle, useRef, useState } from 'react';
import EmailForm from './EmailForm.jsx';
import SmsForm from './SmsForm.jsx';
import FileForm from './FileForm.jsx';
import { SCAN_EXAMPLES } from '../scanExamples.js';
import { ScanContext } from '../../context/scanContext.js';
import './ScanForm.css';

const TABS = [
  { id: 'email', label: 'Email', Form: EmailForm },
  { id: 'sms', label: 'SMS', Form: SmsForm },
  { id: 'malware', label: 'File', Form: FileForm },
];

// All three forms stay mounted (inactive ones are hidden), so each tab keeps its draft.
const ScanForm = forwardRef(function ScanForm({ onScanStart, isProcessing, onClearResult }, ref) {
  const [activeTab, setActiveTab] = useState('email');
  const submittingRef = useRef(false); // blocks rapid double-clicks before state updates
  const formRefs = { email: useRef(null), sms: useRef(null), malware: useRef(null) };

  const { registerFormErrors } = useContext(ScanContext);

  useEffect(() => {
    if (!isProcessing) submittingRef.current = false;
  }, [isProcessing]);

  // When the server rejects an input, the scanning popup sends the user back here: open the
  // right tab and show the server's message under the field to fix (instead of retrying it).
  const emailRef = formRefs.email;
  const smsRef = formRefs.sms;
  const fileRef = formRefs.malware;
  useEffect(() => {
    const refs = { email: emailRef, sms: smsRef, malware: fileRef };
    registerFormErrors((tab, fields) => {
      setActiveTab(tab);
      // wait one tick so the form is visible and usable again before focusing the field
      setTimeout(() => refs[tab]?.current?.setFieldErrors(fields), 0);
    });
    return () => registerFormErrors(null);
  }, [registerFormErrors, emailRef, smsRef, fileRef]);

  useImperativeHandle(ref, () => ({
    loadExample(channel) {
      const example = SCAN_EXAMPLES[channel];
      const formRef = formRefs[channel];
      if (!example || !formRef) {
        throw new Error(`No scan example exists for channel "${channel}".`);
      }
      formRef.current?.loadExample(example);
      setActiveTab(channel);
    },
  }));

  function switchTab(id) {
    if (id === activeTab) return;
    formRefs[activeTab].current?.clearErrors(); // errors are cleared, drafts are kept
    setActiveTab(id);
  }

  function clearActiveForm() {
    formRefs[activeTab].current?.resetForm();
    onClearResult?.();
  }

  function handleScan(kind, payload) {
    if (submittingRef.current || isProcessing) return;
    submittingRef.current = true;
    onScanStart(kind, payload);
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
            disabled={isProcessing}
            onClick={() => switchTab(id)}
          >
            <span className="tabs__icon" aria-hidden="true">
              {id === 'email' ? (
                <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
              ) : id === 'sms' ? (
                <svg viewBox="0 0 24 24"><path d="M20 15a3 3 0 0 1-3 3H8l-5 3V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3z" /></svg>
              ) : (
                    <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /> <polyline points="14 2 14 8 20 8" /></svg>
              )}
            </span>
            {label}
          </button>
        ))}
      </div>

      {TABS.map(({ id, Form }) => (
        <div key={id} id={`panel-${id}`} role="tabpanel" aria-labelledby={`tab-${id}`} hidden={activeTab !== id}>
          <Form
            ref={formRefs[id]}
            isSubmitting={isProcessing}
            onScan={(payload) => handleScan(id, payload)}
            onClear={clearActiveForm}
          />
        </div>
      ))}
    </section>
  );
});

export default ScanForm;
