import { useId, useState } from 'react';
import RiskGauge from './charts/RiskGauge.jsx';
import DecisionSummary from './result/DecisionSummary.jsx';
import { findLinkHosts, recommendedAction } from '../lib/scanContext.js';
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
  phishing: 'LIKELY PHISHING',
  spam: 'LIKELY SPAM',
  malware: 'LIKELY MALWARE',
  uncertain: 'UNCERTAIN — REVIEW RECOMMENDED',
  legitimate: 'NO THREAT DETECTED',
  ham: 'NO THREAT DETECTED',
  benign: 'NO THREAT DETECTED',
};

const PROBABILITY_ORDER = {
  email: ['phishing', 'legitimate'],
  sms: ['spam', 'ham'],
  pe: ['malware', 'benign'],
  android: ['malware', 'benign'],
};
const THREAT_LABELS = new Set(['phishing', 'spam', 'malware']);
const EXPECTED_LABELS = {
  email: ['phishing', 'legitimate'],
  sms: ['spam', 'ham'],
  pe: ['malware', 'benign'],
  android: ['malware', 'benign'],
};

function displayLabel(label, channel) {
  if (channel === 'sms' && label === 'spam') return 'Smishing';
  return CLASSIFICATIONS[label] ?? String(label).replaceAll('_', ' ');
}

function classProbabilities(result) {
  const probabilities = result.class_probabilities;
  if (!probabilities || typeof probabilities !== 'object') return [];

  const preferred = PROBABILITY_ORDER[result.channel] ?? [];
  const labels = [
    ...preferred.filter((label) => Number.isFinite(probabilities[label])),
    ...Object.keys(probabilities).filter((label) => !preferred.includes(label)),
  ];
  return labels
    .filter((label) => Number.isFinite(probabilities[label]))
    .slice(0, 2)
    .map((label) => ({
      label: displayLabel(label, result.channel),
      value: probabilities[label],
      direction: THREAT_LABELS.has(label) ? 'threat' : 'safe',
    }));
}

export default function ScanResult({ result, input, onReport }) {
  const trueLabelId = useId();
  const consentId = useId();
  const [trueLabel, setTrueLabel] = useState('');
  const [consented, setConsented] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  if (!result) return null;

  const riskScore = Number.isFinite(result.threat_score)
    ? result.threat_score * 100
    : Number.isFinite(result.risk_score) ? result.risk_score : null;
  const links = findLinkHosts(input, result.channel);
  const classification = CLASSIFICATIONS[result.label]
    ?? String(result.label || 'Not available').replaceAll('_', ' ');
  const threatHeadline = result.label === 'phishing' ? 'PHISHING'
    : result.label === 'spam' ? (result.channel === 'sms' ? 'SMISHING' : 'SPAM')
      : result.label === 'malware' ? 'MALWARE'
        : null;
  const headline = threatHeadline
    ? `${riskScore != null && riskScore >= 70 ? 'LIKELY' : 'POSSIBLE'} ${threatHeadline}`
    : HEADLINES[result.label] ?? classification.toUpperCase();
  const probabilities = classProbabilities(result);
  const modelScores = Array.isArray(result.models)
    ? result.models.filter((model) => Number.isFinite(model?.threat_score))
    : [];
  const riskLevel = riskScore == null ? 'unavailable'
    : riskScore >= 70 ? 'high'
      : riskScore >= 40 ? 'moderate' : 'low';
  const tone = riskLevel === 'high' ? 'threat'
    : riskLevel === 'moderate' ? 'review'
      : riskLevel === 'low' ? 'safe' : 'review';
  const scoreSpread = modelScores.length >= 2
    ? Math.max(...modelScores.map((model) => model.threat_score))
      - Math.min(...modelScores.map((model) => model.threat_score))
    : null;
  const hasModelDisagreement = result.models_agree === false
    || (scoreSpread != null && scoreSpread >= 0.2);
  const correctLabelDiffers = trueLabel !== '' && trueLabel !== result.label;
  const probabilityLabel = result.channel === 'email' ? 'Per-model phishing probabilities'
    : 'Per-model threat scores';

  return (
    <section className={`trust-assessment trust-assessment--${tone}`} aria-labelledby="trust-assessment-title" aria-live="polite">
      <h2 id="trust-assessment-title">Automated threat assessment</h2>
      <p
        className={`trust-assessment__headline trust-assessment__headline--${tone}`}
      >
        {headline}
      </p>
      <div className="trust-assessment__feedback">
        {!showFeedback ? (
          <button type="button" className="trust-assessment__feedback-toggle" onClick={() => setShowFeedback(true)}>
            Report a wrong result
          </button>
        ) : (
          <div className="trust-assessment__feedback-form">
            <label htmlFor={trueLabelId}>
              Correct label
              <select
                id={trueLabelId}
                value={trueLabel}
                onChange={(event) => {
                  setTrueLabel(event.target.value);
                  setConsented(false);
                }}
              >
                <option value="">Select the correct label</option>
                {(EXPECTED_LABELS[result.channel] ?? []).map((label) => (
                  <option value={label} key={label}>{displayLabel(label, result.channel)}</option>
                ))}
              </select>
            </label>
            <label className="trust-assessment__consent" htmlFor={consentId}>
              <input
                id={consentId}
                type="checkbox"
                checked={consented}
                onChange={(event) => setConsented(event.target.checked)}
              />
              I agree to open GitHub with the scan ID, input type, and labels; message content is not included.
            </label>
            <button
              type="button"
              disabled={!correctLabelDiffers || !consented}
              onClick={() => {
                if (window.confirm('Open a GitHub issue with the scan ID, input type, and labels? No message content will be shared.')) {
                  onReport?.(trueLabel);
                  setShowFeedback(false);
                  setTrueLabel('');
                  setConsented(false);
                }
              }}
            >
              Continue to report
            </button>
          </div>
        )}
      </div>
      <div className="trust-assessment__gauge">
        <RiskGauge score={riskScore} tone={tone} />
      </div>
      {probabilities.length > 0 && (
        <section className="class-probabilities" aria-label="Ensemble class probabilities">
          <div className="class-probabilities__bar" role="img" aria-label={probabilities.map((entry) => `${entry.label} ${(entry.value * 100).toFixed(1)}%`).join(', ')}>
            {probabilities.map((entry) => (
              <span
                key={entry.label}
                className={`class-probabilities__segment class-probabilities__segment--${entry.direction}`}
                style={{ width: `${entry.value * 100}%` }}
              />
            ))}
          </div>
          <div className="class-probabilities__labels">
            {probabilities.map((entry) => (
              <span key={entry.label}>
                <strong>{entry.label}</strong> {(entry.value * 100).toFixed(1)}%
              </span>
            ))}
          </div>
          <p className="class-probabilities__caption">Weighted ensemble class probabilities</p>
        </section>
      )}
      {links.length > 0 && (
        <aside className="trust-assessment__link" aria-label="Link detected in message">
          <strong>Link found:</strong> {links.join(', ')}
          <span>Destination details are context only; they are not scored by the model.</span>
        </aside>
      )}
      <details className="trust-assessment__calculation">
        <summary>How is this calculated?</summary>
        <p>Class probabilities are the weighted ensemble outputs. The risk band uses the threat probability: high ≥70%, moderate 40–69.9%, low &lt;40%.</p>
        <p>The risk band only describes how dangerous the input looks. It does not decide what happens: the system blocks or allows on its own only when its trust is high enough (see Decision below), otherwise it holds the scan for review.</p>
        {modelScores.length > 0 && (
          <p><strong>{probabilityLabel}:</strong> {modelScores.map((model) => `${model.name} ${(model.threat_score * 100).toFixed(1)}%`).join(' · ')}</p>
        )}
        <p>Model disagreement is flagged when predicted classes differ or model threat scores differ by at least 20 percentage points.</p>
      </details>
      {hasModelDisagreement && (
        <p className="trust-assessment__warning" role="status">
          {scoreSpread != null && scoreSpread >= 0.2
            ? `The model threat scores differ by ${(scoreSpread * 100).toFixed(1)} percentage points. Treat this classification with caution.`
            : 'The models disagree on the predicted class. Treat this classification with caution.'}
        </p>
      )}
      <p className="trust-assessment__disclaimer">
        Automated assessment; predictions may be wrong. Verify suspicious content independently.
      </p>
      <DecisionSummary result={result} />
      <div className="trust-assessment__action">
        <strong>Recommended action</strong>
        <p>{recommendedAction(result, input, links, riskLevel)}</p>
      </div>
    </section>
  );
}
