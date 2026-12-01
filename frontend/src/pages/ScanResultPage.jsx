import { useEffect, useRef, useState } from 'react';
import { fetchHealth } from '../api/dashboardApi.js';
import EmailResultView from '../components/result/EmailResultView.jsx';
import FileResultView from '../components/result/FileResultView.jsx';
import SmsResultView from '../components/result/SmsResultView.jsx';
import { decisionSummary } from '../dashboard/metrics.js';
import { reportTitle } from '../lib/historyFormat.js';
import { routeHref } from '../lib/useHashRoute.js';
import './ScanResultPage.css';
import './pages.css';

// Reports already printed from a History "Download PDF" click, so a re-render or React's
// development double-run of effects never opens the dialog twice
const printedReports = new WeakSet();
const PRINT_DELAY_MS = 900; // lets the charts finish their entry animation before printing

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
  const [reviewThreshold, setReviewThreshold] = useState(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    headingRef.current?.focus();
  }, []);

  // The review threshold for the decision sentence comes from the backend, never a copy here
  useEffect(() => {
    const controller = new AbortController();
    fetchHealth({ signal: controller.signal })
      .then((health) => setReviewThreshold(health?.review_threshold ?? null))
      .catch(() => {}); // the sentence simply leaves out the threshold part
    return () => controller.abort();
  }, []);

  // The page title becomes the suggested file name in the browser's Save as PDF dialog
  useEffect(() => {
    if (!scan?.result) return undefined;
    const previous = document.title;
    document.title = reportTitle(scan.channel, scan.scannedAt);
    return () => { document.title = previous; };
  }, [scan]);

  // History's "Download PDF" opens this page and then the same Save as PDF dialog as the
  // report's own button, so both downloads give exactly this Detection Report
  useEffect(() => {
    if (!scan?.printOnOpen || printedReports.has(scan)) return undefined;
    const timer = setTimeout(() => {
      printedReports.add(scan);
      window.print();
    }, PRINT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [scan]);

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
  const summary = decisionSummary(result, reviewThreshold);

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
          <p className={`scan-result-page__decision scan-result-page__decision--${summary.tone}`}>
            <strong>Decision:</strong> {summary.text}
          </p>
        </div>
      </header>

      {channel === 'email' ? (
        <EmailResultView result={result} input={input} onReport={reportWrongResult} />
      ) : channel === 'sms' ? (
        <SmsResultView result={result} input={input} onReport={reportWrongResult} />
      ) : (
        <FileResultView result={result} input={input} channel={channel} onReport={reportWrongResult} />
      )}
    </div>
  );
}
