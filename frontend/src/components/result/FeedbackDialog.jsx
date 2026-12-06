import { useEffect, useId, useRef, useState } from 'react';
import { submitFeedback } from '../../api/scanApi.js';
import './FeedbackDialog.css';

const LABELS = {
  email: [['phishing', 'Phishing'], ['legitimate', 'Legitimate']],
  sms: [['spam', 'Spam'], ['ham', 'Legitimate (not spam)']],
  android: [['malware', 'Malware'], ['benign', 'Benign']],
  pe: [['malware', 'Malware'], ['benign', 'Benign']],
};
const CHANNEL_NAMES = { email: 'Email', sms: 'SMS', android: 'Android feature file', pe: 'Windows PE file' };
const MAX_COMMENT = 500;

// "Report a wrong result" dialog: the native <dialog> element manages focus, Escape,
// and the page backdrop. Feedback is sent separately from the scanned message or file.
export default function FeedbackDialog({ result, open, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const labelId = useId();
  const commentId = useId();
  const selectRef = useRef(null);
  const [missingChoice, setMissingChoice] = useState(false);
  const [correctLabel, setCorrectLabel] = useState('');
  const [comment, setComment] = useState('');
  const [state, setState] = useState({ status: 'idle', message: '' }); // idle | sending | done | error

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Synchronize the native dialog with React state without reopening an already-open modal.
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  function handleClose() {
    // Reset all user-entered feedback so a later report starts with a clean form.
    setCorrectLabel('');
    setComment('');
    setMissingChoice(false);
    setState({ status: 'idle', message: '' });
    onClose();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (state.status === 'sending') return;
    // Same rule as the scan forms: the button stays enabled and explains what is missing
    if (!correctLabel) {
      setMissingChoice(true);
      selectRef.current?.focus();
      return;
    }
    setState({ status: 'sending', message: '' });
    try {
      const response = await submitFeedback({ scanId: result?.id, correctLabel, comment });
      setState({ status: 'done', message: response.message });
    } catch (err) {
      setState({ status: 'error', message: err.message });
    }
  }

  const choices = (LABELS[result?.channel] ?? []).filter(([value]) => value !== result?.label);
  const ourResult = (LABELS[result?.channel] ?? []).find(([value]) => value === result?.label)?.[1]
    ?? (result?.label === 'uncertain' ? 'Unclear result' : result?.label);

  return (
    <dialog ref={dialogRef} className="feedback-dialog" aria-labelledby={titleId} onClose={handleClose}>
      {state.status === 'done' ? (
        <div className="feedback-dialog__done" role="status">
          <span className="feedback-dialog__tick" aria-hidden="true">✓</span>
          <h2 id={titleId}>We received your feedback</h2>
          <p>{state.message}</p>
          <button type="button" className="btn btn--primary" onClick={handleClose} autoFocus>Close</button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <h2 id={titleId}>Report a wrong result</h2>
          <p className="feedback-dialog__intro">
            Tell us what this scan should have been. Your report is saved on this site; the message or
            file itself is never sent.
          </p>
          <dl className="feedback-dialog__facts">
            <div><dt>Scan ID</dt><dd>{result?.id ?? 'Not available'}</dd></div>
            <div><dt>Input type</dt><dd>{CHANNEL_NAMES[result?.channel] ?? result?.channel}</dd></div>
            <div><dt>Our result</dt><dd>{ourResult}</dd></div>
          </dl>
          <label className="feedback-dialog__field" htmlFor={labelId}>
            <span>What should the result be? <span aria-hidden="true">*</span></span>
            <select
              id={labelId}
              ref={selectRef}
              value={correctLabel}
              required
              aria-invalid={missingChoice ? 'true' : 'false'}
              aria-describedby={missingChoice ? `${labelId}-error` : undefined}
              onChange={(e) => { setCorrectLabel(e.target.value); setMissingChoice(false); }}
            >
              <option value="">Choose the correct result</option>
              {choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
            {missingChoice && (
              <span className="feedback-dialog__field-error" id={`${labelId}-error`} role="alert">
                Choose the correct result before sending.
              </span>
            )}
          </label>
          <label className="feedback-dialog__field" htmlFor={commentId}>
            <span>Why do you think it is wrong? <span className="feedback-dialog__optional">(optional)</span></span>
            <textarea
              id={commentId}
              rows={4}
              maxLength={MAX_COMMENT}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              aria-describedby={`${commentId}-hint`}
            />
            <span className="feedback-dialog__hint" id={`${commentId}-hint`}>
              {comment.length}/{MAX_COMMENT} characters. Do not paste the message or personal details.
            </span>
          </label>
          {state.status === 'error' && <p className="feedback-dialog__error" role="alert">{state.message}</p>}
          <div className="feedback-dialog__actions">
            <button type="button" className="btn-quiet" onClick={handleClose}>Cancel</button>
            <button type="submit" className="btn btn--primary" disabled={state.status === 'sending'}>
              {state.status === 'sending' ? 'Sending…' : 'Send feedback'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
