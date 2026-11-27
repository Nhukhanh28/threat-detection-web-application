import { useId } from 'react';
import TopFeaturesChart from '../charts/TopFeaturesChart.jsx';
import ResultActions from './ResultActions.jsx';
import './resultViews.css';

function sourceLabel(channel) {
  if (channel === 'email') return 'Email content';
  if (channel === 'sms') return 'SMS message';
  if (channel === 'pe') return 'Windows PE imports';
  if (channel === 'android') return 'Android API-call features';
  return 'Scanned content';
}

function recommendation(actionStatus) {
  if (actionStatus === 'AUTOMATED_BLOCK') return 'Avoid interacting with this content.';
  if (actionStatus === 'AUTOMATED_PASS') return 'No immediate action is recommended.';
  return 'Review this result before taking action.';
}

export default function ModelIndicators({ result, channel }) {
  const titleId = useId();
  const features = Array.isArray(result?.top_features) ? result.top_features : [];
  const visibleFeatures = features.slice(0, 5);

  return (
    <section className="indicator-panel" aria-labelledby={titleId}>
      <header className="result-panel__header">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
        <h2 id={titleId}>Indicators</h2>
        <span className="indicator-panel__count">{features.length}</span>
      </header>
      <div className="indicator-panel__content">
        <p className="indicator-panel__intro">
          Top model signals from the {channel === 'email' ? 'email' : channel === 'sms' ? 'message' : 'file'} analysis.
          Select a signal for details.
        </p>
        {visibleFeatures.length > 0 ? (
          <div className="indicator-list">
            {visibleFeatures.map((feature, index) => {
              const direction = feature?.direction === 'threat' ? 'threat' : 'safe';
              const name = feature?.display_name || feature?.feature || 'Model feature';
              const contribution = Number.isFinite(feature?.contribution)
                ? `${feature.contribution > 0 ? '+' : ''}${feature.contribution.toFixed(2)}`
                : 'Not available';

              return (
                <details className="indicator-card" key={`${feature?.feature ?? name}-${index}`}>
                  <summary className="indicator-card__summary">
                    <span className={`indicator-card__icon indicator-card__icon--${direction}`} aria-hidden="true">
                      {direction === 'threat' ? '!' : '✓'}
                    </span>
                    <h3>{name}</h3>
                    <span className={`indicator-card__tag indicator-card__tag--${direction}`}>
                      {direction === 'threat' ? 'Threat signal' : 'Safe signal'}
                    </span>
                    <span className="indicator-card__toggle" aria-hidden="true" />
                  </summary>
                  <dl className="indicator-card__details">
                    <div><dt>Source</dt><dd>{sourceLabel(channel)}</dd></div>
                    <div>
                      <dt>Impact</dt>
                      <dd>{direction === 'threat' ? 'Moved the model toward a threat' : 'Moved the model away from a threat'}</dd>
                    </div>
                    <div><dt>Contribution</dt><dd>{contribution}</dd></div>
                    {Number.isFinite(feature?.value) && (
                      <div><dt>Feature value</dt><dd>{feature.value.toFixed(3)}</dd></div>
                    )}
                    <div><dt>Recommended action</dt><dd>{recommendation(result.action_status)}</dd></div>
                  </dl>
                </details>
              );
            })}
          </div>
        ) : (
          <p className="indicator-panel__empty">
            No model explanation signals were returned for this scan.
          </p>
        )}
        {features.length > 0 && (
          <details className="indicator-panel__details">
            <summary>Detailed model explanation</summary>
            <TopFeaturesChart
              features={features}
              channel={channel}
              explainedBy={result.explained_by}
            />
          </details>
        )}
      </div>
      <ResultActions />
    </section>
  );
}
