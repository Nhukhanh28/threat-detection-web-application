import { useContext, useEffect, useRef, useState } from 'react';
import { submitScan } from '../api/scanApi.js';
import ScanProgress from '../components/ScanProgress.jsx';
import { ScanContext } from '../context/scanContext.js';
import { announceScanCompleted } from '../lib/scanEvents.js';
import { routeHref } from '../lib/useHashRoute.js';
import './pages.css';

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

export default function ScanProcessing({ onComplete }) {
  const { draft, setDraft } = useContext(ScanContext);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const controllerRef = useRef(null);
  const completedRef = useRef(false);

  useEffect(() => {
    if (!draft) {
      if (!completedRef.current) window.location.hash = routeHref('scan');
      return undefined;
    }

    const controller = new AbortController();
    const startedAt = Date.now();
    controllerRef.current = controller;

    async function processScan() {
      try {
        const result = await submitScan(draft.kind, draft.payload, { signal: controller.signal });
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
    controllerRef.current?.abort();
    setDraft(null);
    window.location.hash = routeHref('scan');
  }

  function retry() {
    setError(null);
    setAttempt((current) => current + 1);
  }

  return (
    <div className="page page--narrow">
      {error ? (
        <section className="card" role="alert">
          <h1>Scan could not be completed</h1>
          <p>{error.message}</p>
          <div className="scan-processing__actions">
            <button type="button" className="btn btn--primary" onClick={retry}>Retry scan</button>
            <button type="button" className="btn-quiet" onClick={cancelAndReturn}>Back to form</button>
          </div>
        </section>
      ) : (
        <>
          <ScanProgress />
          <div className="scan-processing__actions">
            <button type="button" className="btn-quiet" onClick={cancelAndReturn}>
              Cancel scan and return to form
            </button>
          </div>
        </>
      )}
    </div>
  );
}
