import { useState } from 'react';
import ScanForm from './components/ScanForm/ScanForm.jsx';

export default function App() {
  const [result, setResult] = useState(null);

  return (
    <main style={{ maxWidth: 760, margin: '32px auto', padding: '0 16px' }}>
      <ScanForm onResult={setResult} />
      {result && (
        <section className="scan-result" aria-live="polite">
          <h2>Scan Result</h2>
          <p>
            <strong>{result.label}</strong>
            {result.category && ` - ${result.category}`}
          </p>
          <dl>
            <div><dt>Confidence</dt><dd>{(result.confidence * 100).toFixed(1)}%</dd></div>
            <div><dt>Threat score</dt><dd>{(result.threat_score * 100).toFixed(1)}%</dd></div>
            <div><dt>Recommended action</dt><dd>{result.action_status.replaceAll('_', ' ')}</dd></div>
          </dl>
          <p className="field__hint">
            This result is based on the model's static PE import features; it is not a guarantee that a file is safe.
          </p>
        </section>
      )}
    </main>
  );
}