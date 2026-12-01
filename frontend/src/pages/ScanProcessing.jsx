import { useContext, useEffect, useId, useRef, useState } from 'react';
import { deleteScanRecord } from '../api/historyApi.js';
import { submitScan } from '../api/scanApi.js';
import ScanProgress from '../components/ScanProgress.jsx';
import { ScanContext } from '../context/scanContext.js';
import { announceScanCompleted } from '../lib/scanEvents.js';
import { routeHref } from '../lib/useHashRoute.js';
import './pages.css';
import './ScanProcessing.css';

const MIN_SCAN_DURATION_MS = 5000;

function waitForMinimumDuration(startedAt, signal) {
  const remaining = MIN_SCAN_DURATION_MS - (Date.now() - startedAt);
  if (remaining <= 0 || signal.aborted) return Promise.resolve();

  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, remaining);
    signal.addEventListener('abort', finish, { once: true });
  });
}

// One request per draft and attempt. React StrictMode runs effects twice in development;
// reusing the same promise means the second run never sends a second scan.
const requests = new WeakMap();

function submitOnce(draft, attempt) {
  const cached = requests.get(draft);
  if (cached?.attempt === attempt) return cached.request;
  const request = submitScan(draft.kind, draft.payload);
  request.catch(() => {}); // failures are shown by processScan
  requests.set(draft, { attempt, request });
  return request;
}

// The server saves a scan as soon as it answers, usually long before the animation ends,
// so cancelling deletes that saved scan (straight away, or as soon as the answer arrives).
// Otherwise a cancelled scan would still appear on the Dashboard and in Historical Reports.
function discardScan(request) {
  request?.then((result) => (result?.id ? deleteScanRecord(result.id) : null)).catch(() => {});
}

export default function ScanProcessing({ onComplete }) {
  const { draft, setDraft } = useContext(ScanContext);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const controllerRef = useRef(null);
  const requestRef = useRef(null);
  const completedRef = useRef(false);
  const actionRef = useRef(null); // Cancel (or Retry) button, focused when the popup opens
  const titleId = useId();

  // The popup covers the page: stop the page behind it scrolling and put keyboard focus inside
  useEffect(() => {
    document.body.classList.add('scan-overlay-open');
    return () => document.body.classList.remove('scan-overlay-open');
  }, []);

  useEffect(() => {
    actionRef.current?.focus();
  }, [error]);

  useEffect(() => {
    if (!draft) {
      if (!completedRef.current) window.location.hash = routeHref('scan');
      return undefined;
    }

    const controller = new AbortController();
    const startedAt = Date.now();
    controllerRef.current = controller;
    // Not aborted on cancel: the answer is needed to delete the saved scan (see discardScan)
    const request = submitOnce(draft, attempt);
    requestRef.current = request;

    async function processScan() {
      try {
        const result = await request;
        await waitForMinimumDuration(startedAt, controller.signal);
        if (controller.signal.aborted) return;
        completedRef.current = true;
        announceScanCompleted(result);
        onComplete?.({
          result,
          channel: result.channel ?? draft.kind,
          input: draft.payload,
          scannedAt: new Date().toISOString(),
        });
        setDraft(null);
      } catch (scanError) {
        if (!controller.signal.aborted) setError(scanError);
      }
    }

    processScan();
    return () => {
      controller.abort();
      if (controllerRef.current === controller) controllerRef.current = null;
    };
  }, [attempt, draft, onComplete, setDraft]);

  function cancelAndReturn() {
    controllerRef.current?.abort(); // stop the animation; the result page will not open
    discardScan(requestRef.current);
    setDraft(null);
    window.location.hash = routeHref('scan');
  }

  function retry() {
    setError(null);
    setAttempt((current) => current + 1);
  }

  // Popup over the blurred New Scan page: progress steps and Cancel, or the error with Retry
  return (
    <div className="scan-overlay">
      <section className="scan-overlay__dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        {error ? (
          <div className="scan-overlay__error" role="alert">
            <h2 id={titleId}>Scan could not be completed</h2>
            <p>{error.message}</p>
            <div className="scan-processing__actions">
              <button type="button" className="btn btn--primary" onClick={retry} ref={actionRef}>Retry scan</button>
              <button type="button" className="btn-quiet" onClick={cancelAndReturn}>Back to form</button>
            </div>
          </div>
        ) : (
          <>
            <ScanProgress titleId={titleId} />
            <div className="scan-processing__actions">
              <button type="button" className="btn-quiet" onClick={cancelAndReturn} ref={actionRef}>
                Cancel scan and return to form
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
