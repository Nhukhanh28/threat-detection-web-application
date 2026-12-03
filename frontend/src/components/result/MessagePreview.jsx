import { useId } from 'react';
import HighlightedText from './HighlightedText.jsx';
import './resultViews.css';

function metadataValue(value) {
  return typeof value === 'string' && value.trim() ? value : 'Not provided';
}

export default function MessagePreview({ channel, input: scanInput, result }) {
  const titleId = useId();
  // Reports reopened from Historical Reports or the Dashboard have no input: the backend
  // discards submitted text after scanning and keeps only the prediction (privacy by design)
  const reopened = scanInput == null;
  const input = scanInput ?? {};
  const isEmail = channel === 'email';
  const message = isEmail ? input.body : input.message ?? input.text;
  const features = Array.isArray(result?.top_features)
    ? result.top_features.slice(0, 10)
    : [];

  return (
    <section className="message-preview result-panel" aria-labelledby={titleId}>
      <header className="result-panel__header">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="1.5" />
          <path d="m4 7 8 6 8-6" />
        </svg>
        <h2 id={titleId}>Message Preview</h2>
      </header>
      {reopened ? (
        <p className="message-preview__not-kept">
          <strong>The original {isEmail ? 'email' : 'message'} is not kept.</strong> To protect what people
          submit, the text is deleted as soon as it has been scanned; only the result is saved, for 24 hours.
          The words that influenced the result are listed under <em>Signals from the TF-IDF model</em>.
        </p>
      ) : (
        <>
          <dl className="message-preview__metadata">
            {isEmail && (
              <div className="message-preview__subject">
                <dt>Subject</dt>
                <dd>
                  {input.subject
                    ? <HighlightedText text={input.subject} terms={features} />
                    : 'Not provided'}
                </dd>
              </div>
            )}
            <div>
              <dt>From</dt>
              <dd>{metadataValue(input.sender)}</dd>
            </div>
            <div>
              <dt>Received date</dt>
              <dd>{metadataValue(input.receivedAt)}</dd>
            </div>
          </dl>
          <p className="message-preview__context-note">
            The model scores {isEmail ? 'the subject and body' : 'message text'} only. Sender and received date are context, not model inputs.
          </p>
          <div className="message-preview__body">
            {message
              ? <HighlightedText text={message} terms={features} />
              : <span>No message preview is available.</span>}
          </div>
        </>
      )}
    </section>
  );
}
