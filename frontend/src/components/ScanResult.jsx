import TopFeaturesChart from './charts/TopFeaturesChart.jsx';
import { highlightEvidence } from '../lib/messageHighlights.js';
import './ScanResult.css';

const ACTION_TEXT = {
  AUTOMATED_BLOCK: 'Block',
  AUTOMATED_PASS: 'Allow',
  FLAGGED_FOR_HUMAN_REVIEW: 'Send for human review',
};

function MessageText({ text, indicators, location, prefix }) {
  return highlightEvidence(text, indicators, location).map((segment, index) => (
    segment.indicator
      ? (
        <mark
          key={`${prefix}-${index}`}
          className="text-evidence__mark"
          title={segment.indicator.title}
        >
          {segment.text}
        </mark>
      )
      : <span key={`${prefix}-${index}`}>{segment.text}</span>
  ));
}

function TextEvidence({ result, source }) {
  if (!['email', 'sms'].includes(result.channel) || !source) return null;

  const indicators = Array.isArray(result.indicators) ? result.indicators : [];
  const isEmail = source.kind === 'email';
  const subject = isEmail ? source.payload.subject : '';
  const body = isEmail ? source.payload.body : source.payload.message;

  return (
    <section className="text-evidence" aria-labelledby="text-evidence-title">
      <header className="text-evidence__heading">
        <h3 id="text-evidence-title">What we noticed</h3>
        <p>These patterns can be warning signs, but none proves a message is malicious on its own.</p>
      </header>

      <div className="text-evidence__grid">
        <section className="text-evidence__message" aria-labelledby="message-preview-title">
          <h4 id="message-preview-title">Message preview</h4>
          {subject && (
            <p className="text-evidence__subject">
              <strong>Subject: </strong>
              <MessageText text={subject} indicators={indicators} location="subject" prefix="subject" />
            </p>
          )}
          <div className="text-evidence__body">
            <MessageText
              text={body ?? ''}
              indicators={indicators}
              location={isEmail ? 'body' : 'message'}
              prefix="body"
            />
          </div>
          {indicators.length > 0 && (
            <p className="text-evidence__legend">
              <span aria-hidden="true" /> Highlighted text is quoted in the signal cards.
            </p>
          )}
        </section>

        <section className="text-evidence__signals" aria-labelledby="signals-title">
          <h4 id="signals-title">Potential warning signs</h4>
          {indicators.length === 0 ? (
            <p className="text-evidence__empty">
              These checks did not find common warning patterns. That does not guarantee the message is safe.
            </p>
          ) : (
            <ul className="text-evidence__list">
              {indicators.map((indicator, index) => (
                <li className="text-evidence__card" key={`${indicator.kind}-${indicator.location}-${index}`}>
                  <h5>{indicator.title}</h5>
                  <p className="text-evidence__location">
                    Found in {indicator.location === 'body' ? 'email body' : indicator.location}
                  </p>
                  <blockquote>{indicator.evidence}</blockquote>
                  <p>{indicator.explanation}</p>
                  <p className="text-evidence__action">
                    <strong>What to do:</strong> {indicator.recommendation}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  );
}

function textVerdict(result) {
  if (result.label === 'uncertain') {
    return 'The models disagree, so treat this message cautiously and verify it independently.';
  }
  if (['phishing', 'spam'].includes(result.label)) {
    return `The message was classified as ${result.label}. Review the signals below before taking action.`;
  }
  return 'The message was classified as likely legitimate. This is not a guarantee that it is safe.';
}

export default function ScanResult({ result, source }) {
  if (!result) return null;
  const riskScore = result.risk_score ?? Math.round(result.threat_score * 100);
  const isText = ['email', 'sms'].includes(result.channel);

  return (
    <section className="scan-result" aria-live="polite">
      <h2>Scan Result</h2>
      <p>
        <strong>{result.label === 'uncertain' ? 'Uncertain — review recommended' : result.label}</strong>
        {result.category && ` - ${result.category}`}
      </p>
      {isText && <p className="scan-result__summary">{textVerdict(result)}</p>}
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
      <TextEvidence result={result} source={source} />
      {isText ? (
        <details className="scan-result__technical">
          <summary>Technical model details (optional)</summary>
          <p>
            These are terms weighted by a separate TF-IDF explainer. They describe statistical associations,
            not confirmed reasons for the ensemble's decision.
          </p>
          <TopFeaturesChart
            features={result.top_features}
            channel={result.channel}
            explainedBy={result.explained_by}
          />
        </details>
      ) : (
        <TopFeaturesChart
          features={result.top_features}
          channel={result.channel}
          explainedBy={result.explained_by}
        />
      )}
      <p className="field__hint scan-result__note">
        {result.channel === 'pe'
          ? 'PE results use static import features; files are not executed. This is not a guarantee that a file is safe.'
          : result.channel === 'android'
            ? 'Android results use API-call feature values. Raw APK files are not analyzed.'
            : 'Automated checks can miss threats or flag legitimate messages. Verify unexpected requests using a trusted channel.'}
      </p>
    </section>
  );
}
