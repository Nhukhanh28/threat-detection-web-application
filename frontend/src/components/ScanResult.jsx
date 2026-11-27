import ProbabilityChart from './charts/ProbabilityChart.jsx';
import TrustGauge from './charts/TrustGauge.jsx';
import './ScanResult.css';

export default function ScanResult({ result }) {
  if (!result) return null;

  return (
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
      {result.class_probabilities && Object.keys(result.class_probabilities).length > 0 && (
        <div className="scan-result__chart">
          <h3>Class probabilities</h3>
          <ProbabilityChart
            probabilities={result.class_probabilities}
            label={result.label}
            confidence={result.confidence}
          />
        </div>
      )}

      <p className="scan-result__hint">
        {result.channel === 'pe'
          ? 'PE results use static import features; files are not executed. This is not a guarantee that a file is safe.'
          : result.channel === 'android'
            ? 'Android results use API-call feature values. Raw APK files are not analyzed.'
            : 'Model results are not a guarantee that a message is safe.'}
      </p>
    </section>
  );
}
