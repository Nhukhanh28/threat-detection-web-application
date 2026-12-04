// Threat assessment card at the top of the Detection Report: verdict headline, the
// recommendation (block / allow / human review), recommended action, risk and trust scores,
// risk gauge and class probabilities, from a new scan (POST /api/predict/...) or a saved one
// reopened from Historical Reports (GET /api/history/{id}).
import { useState } from 'react';
import RiskGauge from './charts/RiskGauge.jsx';
import DecisionSummary from './result/DecisionSummary.jsx';
import FeedbackDialog from './result/FeedbackDialog.jsx';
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

// "Spam" everywhere (the SMS model was trained on spam vs ham, so "Smishing" was inconsistent)
function displayLabel(label) {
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
      label: displayLabel(label),
      value: probabilities[label],
      direction: THREAT_LABELS.has(label) ? 'threat' : 'safe',
    }));
}

export default function ScanResult({ result, input }) {
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  if (!result) return null;

  const riskScore = Number.isFinite(result.threat_score)
    ? result.threat_score * 100
    : Number.isFinite(result.risk_score) ? result.risk_score : null;
  const links = findLinkHosts(input, result.channel);
  const classification = CLASSIFICATIONS[result.label]
    ?? String(result.label || 'Not available').replaceAll('_', ' ');
  const threatHeadline = result.label === 'phishing' ? 'PHISHING'
    : result.label === 'spam' ? 'SPAM'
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
  // An "uncertain" verdict always reads as review (amber), even when its risk is low,
  // so the headline matches the "Human review needed" recommendation under it
  const headlineTone = result.label === 'uncertain' ? 'review' : tone;
  const scoreSpread = modelScores.length >= 2
    ? Math.max(...modelScores.map((model) => model.threat_score))
      - Math.min(...modelScores.map((model) => model.threat_score))
    : null;
  const hasModelDisagreement = result.models_agree === false
    || (scoreSpread != null && scoreSpread >= 0.2);
  const probabilityLabel = result.channel === 'email' ? 'Per-model phishing probabilities'
    : 'Per-model threat scores';

  return (
    <section className={`trust-assessment trust-assessment--${tone}`} aria-labelledby="trust-assessment-title" aria-live="polite">
      <h2 id="trust-assessment-title">Automated threat assessment</h2>
      <p
        className={`trust-assessment__headline trust-assessment__headline--${headlineTone}`}
      >
        {headline}
      </p>
      <button type="button" className="trust-assessment__feedback-toggle" onClick={() => setFeedbackOpen(true)}>
        Report a wrong result
      </button>
      <FeedbackDialog result={result} open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      {/* Order (UX review): verdict, plain-English recommendation, scores, then the details */}
      <DecisionSummary result={result} />
      <div className="trust-assessment__action">
        <strong>Recommended action</strong>
        <p>{recommendedAction(result, input, links, riskLevel)}</p>
      </div>

      <dl className="score-tiles">
        <div className="score-tiles__item">
          <dt>Risk score</dt>
          <dd className="score-tiles__value"><strong>{riskScore == null ? '–' : Math.round(riskScore)}</strong><span>/100</span></dd>
          <dd className="score-tiles__meaning">How strongly the models believe the submission is harmful.</dd>
        </div>
        <div className="score-tiles__item">
          <dt>Trust score</dt>
          <dd className="score-tiles__value"><strong>{Number.isFinite(result.trust_score) ? Math.round(result.trust_score) : '–'}</strong><span>/100</span></dd>
          <dd className="score-tiles__meaning">How confident and consistent the models are in this result.</dd>
        </div>
      </dl>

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
        <p>The risk band only describes how dangerous the input looks. It does not decide the recommendation: the system recommends blocking or allowing only when its trust score is high enough; otherwise it asks for human review.</p>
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
        This is a decision-support result. It does not guarantee that a message or file is safe or malicious.
      </p>
    </section>
  );
}
