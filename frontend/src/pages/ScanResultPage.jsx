import { useEffect, useRef } from 'react';
import ScanResult from '../components/ScanResult.jsx';
import EmailResultView from '../components/result/EmailResultView.jsx';
import ModelIndicators from '../components/result/ModelIndicators.jsx';
import SmsResultView from '../components/result/SmsResultView.jsx';
import { routeHref } from '../lib/useHashRoute.js';
import './ScanResultPage.css';
import './pages.css';

const CHANNEL_LABELS = {
  email: 'Email',
  sms: 'SMS',
  pe: 'Windows PE file',
  android: 'Android feature data',
};

function modelNames(models) {
  if (!Array.isArray(models) || models.length === 0) return 'Not available';
  return models.map((model) => {
    const name = model?.name || model?.key || 'Model';
    return Number.isFinite(model?.weight)
      ? `${name} (${Math.round(model.weight * 100)}%)`
      : name;
  }).join(' + ');
}

function issueReportUrl(result, channel, trueLabel) {
  const params = new URLSearchParams({
    title: 'Incorrect scan result',
    body: [
      `Scan ID: ${result.id ?? 'not available'}`,
      `Input type: ${CHANNEL_LABELS[channel] ?? channel}`,
      `Classification: ${result.label ?? 'not available'}`,
      `Reported correct label: ${trueLabel}`,
      '',
      'Describe why you think this result is wrong:',
    ].join('\n'),
  });
  return `https://github.com/COS30049-InnovationProjectHCMC/cos30049-2-sept2026-asm2-group-4/issues/new?${params}`;
}

export default function ScanResultPage({ scan }) {
  const headingRef = useRef(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    headingRef.current?.focus();
  }, []);

  if (!scan?.result) {
    return (
      <div className="page page--scan scan-result-page">
        <section className="scan-result-page__empty">
          <h1 ref={headingRef} tabIndex="-1">Detection Report unavailable</h1>
          <p>Run a new scan to view its result.</p>
          <a className="btn btn--primary" href={routeHref('scan')}>Start a new scan</a>
        </section>
      </div>
    );
  }

  const { result, input, channel, scannedAt } = scan;

  function reportWrongResult(trueLabel) {
    window.open(issueReportUrl(result, channel, trueLabel), '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="page page--scan scan-result-page">
      <header className="page__head scan-result-page__head">
        <div>
          <h1 ref={headingRef} tabIndex="-1">Detection Report</h1>
          <p className="page__sub">
            Scan completed · {new Date(scannedAt).toLocaleString('en-GB')}
          </p>
          <p className="scan-result-page__privacy">
            Demo mode has no user accounts. Scan summaries are visible to users of this deployment for 24 hours; submitted content is not retained.
          </p>
          <div className="scan-result-page__metadata">
            <span><strong>Input type:</strong> {CHANNEL_LABELS[channel] ?? channel}</span>
            <span><strong>Models:</strong> {modelNames(result.models)}</span>
            <span><strong>Scan ID:</strong> {result.id ?? 'Not available'}</span>
          </div>
        </div>
      </header>

      {channel === 'email' ? (
        <EmailResultView result={result} input={input} onReport={reportWrongResult} />
      ) : channel === 'sms' ? (
        <SmsResultView result={result} input={input} onReport={reportWrongResult} />
      ) : (
        <div className="scan-result-view">
          <ScanResult result={result} input={input} onReport={reportWrongResult} />
          <div className="scan-result-page__columns">
            <section className="result-panel file-result-panel" aria-labelledby="file-preview-title">
              <header className="result-panel__header">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 3h8l4 4v14H6z" />
                  <path d="M14 3v5h5M9 13h6M9 17h6" />
                </svg>
                <h2 id="file-preview-title">File Preview</h2>
              </header>
              <dl className="message-preview__metadata">
                <div><dt>Name</dt><dd>{input?.file?.name ?? 'File details unavailable'}</dd></div>
                <div><dt>Size</dt><dd>{Number.isFinite(input?.file?.size) ? `${input.file.size.toLocaleString()} bytes` : 'Not available'}</dd></div>
                <div><dt>Type</dt><dd>{channel === 'pe' ? 'Windows PE' : channel === 'android' ? 'Android file features' : channel.toUpperCase()}</dd></div>
              </dl>
            </section>
            <ModelIndicators result={result} channel={channel} />
          </div>
        </div>
      )}
    </div>
  );
}
