import RiskGauge from './charts/RiskGauge.jsx';
import './ScanResult.css';

const CLASSIFICATIONS = {
  phishing: 'Phishing',
  spam: 'Spam',
  malware: 'Malware',
  uncertain: 'Uncertain',
  legitimate: 'Legitimate',
  ham: 'Legitimate',
  benign: 'Benign',
};

const HEADLINES = {
  phishing: 'PHISHING DETECTED',
  spam: 'SPAM DETECTED',
  malware: 'MALWARE DETECTED',
  uncertain: 'UNCERTAIN — REVIEW RECOMMENDED',
  legitimate: 'NO THREAT DETECTED',
  ham: 'NO THREAT DETECTED',
  benign: 'NO THREAT DETECTED',
};

function recommendedAction(result) {
  if (result.channel === 'pe' || result.channel === 'android') {
    if (result.action_status === 'AUTOMATED_PASS') {
      return 'No malware was detected. This static scan is not a guarantee that the file is safe.';
    }
    return 'Do not open or run this file. Have it reviewed before use.';
  }
  if (result.action_status === 'AUTOMATED_BLOCK') {
    return 'Do not click links or reply. Block the sender and verify through your bank’s official channel.';
  }
  if (result.action_status === 'AUTOMATED_PASS') {
    return 'No threat was detected. Verify unexpected requests through an official channel.';
  }
  return 'Do not act on this yet. Review the message before proceeding.';
}

export default function ScanResult({ result }) {
  if (!result) return null;

  const riskScore = Number.isFinite(result.risk_score)
    ? result.risk_score
    : Number.isFinite(result.threat_score)
      ? Math.round(result.threat_score * 100)
      : null;
  const confidence = Number.isFinite(result.confidence)
    ? `${(result.confidence * 100).toFixed(1)}%`
    : 'Not available';
  const trustScore = Number.isFinite(result.trust_score) ? `${result.trust_score}/100` : 'Not available';
  const classification = CLASSIFICATIONS[result.label]
    ?? String(result.label || 'Not available').replaceAll('_', ' ');
  const headline = HEADLINES[result.label] ?? classification.toUpperCase();
  const tone = result.action_status === 'FLAGGED_FOR_HUMAN_REVIEW' || result.label === 'uncertain'
    ? 'review'
    : ['phishing', 'spam', 'malware'].includes(result.label) || result.action_status === 'AUTOMATED_BLOCK'
      ? 'threat'
      : 'safe';
  const indicatorsDetected = Array.isArray(result.top_features) ? result.top_features.length : 0;

  return (
    <section className={`trust-assessment trust-assessment--${tone}`} aria-labelledby="trust-assessment-title" aria-live="polite">
      <h2 id="trust-assessment-title">Risk and trust assessment</h2>
      <div className="trust-assessment__overview">
        <div className="trust-assessment__summary">
          <p className={`trust-assessment__headline trust-assessment__headline--${tone}`}>
            {headline}
          </p>
          <p className="trust-assessment__explanation">
            Risk measures potential danger. Trust measures confidence in the classification; they are separate scores.
          </p>
        </div>
        <div className="trust-assessment__gauge">
          <RiskGauge score={riskScore} tone={tone} />
        </div>
      </div>
      <div className={`trust-assessment__metrics trust-assessment__metrics--${tone}`}>
        <div>
          <span>Indicators detected</span>
          <strong>{indicatorsDetected}</strong>
        </div>
        <div><span>Trust score</span><strong>{trustScore}</strong></div>
        <div><span>Confidence</span><strong>{confidence}</strong></div>
        <div><span>Classification</span><strong>{classification}</strong></div>
      </div>
      {result.models_agree === false && (
        <p className="trust-assessment__warning" role="status">
          The models disagree. Treat this classification with caution.
        </p>
      )}
      <div className="trust-assessment__action">
        <strong>Recommended action</strong>
        <p>{recommendedAction(result)}</p>
      </div>
    </section>
  );
}
