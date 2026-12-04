// Scanning popup shown over the blurred New Scan page. It sends the scan to the backend,
// shows the progress steps while waiting, opens the Detection Report on success, and on
// failure explains what went wrong and offers the right next step (fix the input or try again).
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
// A failed scan keeps the progress steps up for at least this long, so "Try again" never
// flashes the animation for a split second before the same error comes back.
const MIN_ERROR_DURATION_MS = 1200;

// Errors caused by the input itself: sending it again cannot help, so the popup sends the
// user back to fix it. Other errors (network, timeout, busy or failing server) can pass,
// so those offer "Try again".
const INPUT_ERROR_KINDS = new Set(['validation', 'too_large']);

// The field that shows a server message when it names no field
const MAIN_FIELD = { email: 'body', sms: 'message', malware: 'file' };

function waitForMinimumDuration(startedAt, signal, minimumMs = MIN_SCAN_DURATION_MS) {
  const remaining = minimumMs - (Date.now() - startedAt);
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
  const { draft, setDraft, showFormErrors } = useContext(ScanContext);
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
        await waitForMinimumDuration(startedAt, controller.signal, MIN_ERROR_DURATION_MS);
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

  // Back to the form with the server's message under the field to fix (no retry).
  // Nothing was saved for a rejected input, so there is no scan to discard.
  function fixInput() {
    const tab = draft?.kind;
    const fields = tab === 'malware' || !error?.fieldErrors
      ? { [MAIN_FIELD[tab] ?? 'file']: error?.message }
      : error.fieldErrors;
    controllerRef.current?.abort();
    setDraft(null);
    window.location.hash = routeHref('scan');
    if (tab) showFormErrors(tab, fields);
  }

  const isInputError = INPUT_ERROR_KINDS.has(error?.kind);
  const isFile = draft?.kind === 'malware';

  // Popup over the blurred New Scan page: the progress steps with Cancel, a rejected input
  // with "Choose another file" / "Edit and try again", or a temporary problem with "Try again"
  return (
    <div className="scan-overlay">
      <section className="scan-overlay__dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        {error && isInputError ? (
          // The input was rejected: explain why and what is accepted, then send the user back to fix it
          <div className="scan-overlay__error" role="alert">
            <h2 id={titleId}>{isFile ? 'This file can\'t be scanned' : 'This message can\'t be scanned'}</h2>
            <p>{error.message}</p>
            {isFile && (
              <div className="scan-overlay__help">
                <h3>You can upload</h3>
                <ul>
                  <li><strong>A Windows program</strong> (.exe)</li>
                  <li>
                    <strong>An Android or Windows PE feature file</strong>: a .csv with a header row and exactly
                    one row of values, or a .json shaped like {'{"features": {"name": 1}}'}
                  </li>
                </ul>
                <p className="scan-overlay__help-note">Up to 25 MB. Not supported: APK, PDF, Word, Excel or ZIP files.</p>
              </div>
            )}
            <div className="scan-processing__actions">
              <button type="button" className="btn btn--primary" onClick={fixInput} ref={actionRef}>
                {isFile ? 'Choose another file' : 'Edit and try again'}
              </button>
            </div>
          </div>
        ) : error ? (
          // A connection or server problem that may pass: the same scan can be tried again
          <div className="scan-overlay__error" role="alert">
            <h2 id={titleId}>Scan could not be completed</h2>
            <p>{error.message}</p>
            <div className="scan-processing__actions">
              <button type="button" className="btn btn--primary" onClick={retry} ref={actionRef}>Try again</button>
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
