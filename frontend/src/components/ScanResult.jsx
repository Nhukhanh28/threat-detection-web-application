import TopFeaturesChart from './charts/TopFeaturesChart.jsx';
import './ScanResult.css';

const ACTION_TEXT = {
  AUTOMATED_BLOCK: 'Block',
  AUTOMATED_PASS: 'Allow',
  FLAGGED_FOR_HUMAN_REVIEW: 'Send for human review',
};

// Result card shown under the scan form (moved here from App.jsx, plus risk/trust and Chart 3).
export default function ScanResult({ result }) {
  if (!result) return null;
  const riskScore = result.risk_score ?? Math.round(result.threat_score * 100);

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
      <dl className="scan-result__scores">
        <div>
          <dt>Risk score</dt>
          <dd>{riskScore}/100</dd>
        </div>
        <div>
          <dt>Trust score</dt>
          <dd>{result.trust_score}/100</dd>
        </div>
        <div>
          <dt>Confidence</dt>
          <dd>{(result.confidence * 100).toFixed(1)}%</dd>
        </div>
        <div>
          <dt>Recommended action</dt>
          <dd>{ACTION_TEXT[result.action_status] ?? result.action_status.replaceAll('_', ' ')}</dd>
        </div>
      </dl>
      <p className="field__hint">
        Risk is how dangerous the input looks. Trust is how far you can rely on this verdict; it drops when
        the models disagree, and below 85 the scan is sent for human review.
      </p>
      <TopFeaturesChart
        features={result.top_features}
        channel={result.channel}
        explainedBy={result.explained_by}
      />
      <p className="field__hint scan-result__note">
        {result.channel === 'pe'
          ? 'PE results use static import features; files are not executed. This is not a guarantee that a file is safe.'
          : result.channel === 'android'
            ? 'Android results use API-call feature values. Raw APK files are not analyzed.'
            : 'Model results are not a guarantee that a message is safe.'}
      </p>
    </section>
  );
}
