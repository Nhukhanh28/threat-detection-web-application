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
            <strong>{result.label === 'uncertain' ? 'Uncertain — review recommended' : result.label}</strong>
            {result.category && ` - ${result.category}`}
          </p>
          {['android', 'pe'].includes(result.channel) && (
            <p><strong>Model used:</strong> {result.channel === 'pe' ? 'Windows PE' : 'Android API-call features'}</p>
          )}
          {result.candidate_label && result.label === 'uncertain' && (
            <p>Model candidate: {result.candidate_label}</p>
          )}
          <dl>
            <div><dt>Confidence</dt><dd>{(result.confidence * 100).toFixed(1)}%</dd></div>
            <div><dt>Threat score</dt><dd>{(result.threat_score * 100).toFixed(1)}%</dd></div>
            <div><dt>Recommended action</dt><dd>{result.action_status.replaceAll('_', ' ')}</dd></div>
          </dl>
          <p className="field__hint">
            {result.channel === 'pe'
              ? 'PE results use static import features; files are not executed. This is not a guarantee that a file is safe.'
              : result.channel === 'android'
                ? 'Android results use API-call feature values. Raw APK files are not analyzed.'
                : 'Model results are not a guarantee that a message is safe.'}
          </p>
        </section>
      )}
    </main>
  );
}