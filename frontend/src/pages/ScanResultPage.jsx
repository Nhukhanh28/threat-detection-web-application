import { useEffect, useState } from 'react';
import { fetchScanResult } from '../api/scanApi.js';
import ScanResult from '../components/ScanResult.jsx';
import { routeHref } from '../lib/useHashRoute.js';
import './pages.css';

export default function ScanResultPage({ scanId }) {
  const [state, setState] = useState({ scanId: null, loading: true, result: null, error: null });

  useEffect(() => {
    const controller = new AbortController();

    fetchScanResult(scanId, { signal: controller.signal })
      .then((result) => setState({ scanId, loading: false, result, error: null }))
      .catch((error) => {
        if (!controller.signal.aborted) setState({ scanId, loading: false, result: null, error });
      });

    return () => controller.abort();
  }, [scanId]);

  return (
    <div className="page page--narrow">
      <header className="page__head">
        <h1>Scan Result</h1>
        <p className="page__sub">Saved scan report #{scanId}</p>
      </header>
      {(state.loading || state.scanId !== scanId) && <p role="status">Loading scan result…</p>}
      {state.scanId === scanId && state.error && <p className="alert alert--error" role="alert">{state.error.message}</p>}
      {state.scanId === scanId && state.result && <ScanResult result={state.result} />}
      <a className="btn-quiet scan-result__back" href={routeHref('scan')}>Start a new scan</a>
    </div>
  );
}
