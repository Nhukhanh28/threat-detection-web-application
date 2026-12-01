import { useId, useState } from 'react';
import TopFeaturesChart from '../charts/TopFeaturesChart.jsx';
import { describeFeatureEffect, describeFeatureValue } from '../../dashboard/metrics.js';
import ResultActions from './ResultActions.jsx';
import { routeHref } from '../../lib/useHashRoute.js';
import './resultViews.css';

// What one signal is for each input type, said once in the intro instead of on every card
const SIGNAL_SOURCE = {
  email: 'Each signal is a word from the email subject and body.',
  sms: 'Each signal is a word from the SMS message.',
  pe: 'Each signal is a Windows API function that the file imports or does not import.',
  android: 'Each signal is an Android API call or permission feature.',
};

const INPUT_NOUN = { email: 'this email', sms: 'this message', pe: 'this file', android: 'this app' };

export default function ModelIndicators({ result, channel }) {
  const titleId = useId();
  const [showAll, setShowAll] = useState(false);
  const isTextChannel = channel === 'email' || channel === 'sms';
  const panelTitle = isTextChannel
    ? 'Signals from the TF-IDF model'
    : `Signals from ${result?.explained_by || 'the explaining model'}`;
  const features = Array.isArray(result?.top_features) ? result.top_features : [];
  const threatFeatures = features.filter((feature) => feature?.direction === 'threat');
  const safeFeatures = features.filter((feature) => feature?.direction === 'safe');
  const maxContribution = Math.max(1e-9, ...features.map((feature) => Math.abs(feature?.contribution ?? 0)));
  const signalGroups = [
    { direction: 'threat', title: 'Towards threat', features: showAll ? threatFeatures : threatFeatures.slice(0, 3) },
    { direction: 'safe', title: 'Towards safe', features: showAll ? safeFeatures : safeFeatures.slice(0, 3) },
  ];

  return (
    <section className="indicator-panel" aria-labelledby={titleId}>
      <header className="result-panel__header">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
        <h2 id={titleId}>{panelTitle}</h2>
      </header>
      <div className="indicator-panel__content">
        <p className="indicator-panel__intro">
          {SIGNAL_SOURCE[channel] ? `${SIGNAL_SOURCE[channel]} ` : ''}
          These explain this model only, not the full ensemble verdict.{' '}
          {isTextChannel && (
            <a href={`${routeHref('models')}?channel=${encodeURIComponent(channel)}`}>
              Why only this model?
            </a>
          )}
        </p>
        {features.length > 0 ? (
          <>
            <div className="indicator-groups">
              {signalGroups.map(({ direction, title, features: groupFeatures }) => groupFeatures.length > 0 && (
                <section className="indicator-group" key={direction} aria-label={`${title} signals`}>
                  <h3 className={`indicator-group__title indicator-group__title--${direction}`}>{title}</h3>
                  <div className="indicator-list">
                    {groupFeatures.map((feature, index) => {
                      const name = feature?.display_name || feature?.feature || 'Model feature';
                      const contribution = Number.isFinite(feature?.contribution) ? feature.contribution : null;
                      const contributionLabel = contribution == null
                        ? 'Not available'
                        : `${contribution > 0 ? '+' : ''}${contribution.toFixed(2)}`;
                      const impactWidth = contribution == null
                        ? 0
                        : (Math.abs(contribution) / maxContribution) * 100;

                      return (
                        <details className="indicator-card" key={`${feature?.feature ?? name}-${index}`}>
                          <summary className="indicator-card__summary">
                            <span className={`indicator-card__icon indicator-card__icon--${direction}`} aria-hidden="true">
                              {direction === 'threat' ? '!' : '✓'}
                            </span>
                            <h4>{name}</h4>
                            <span className={`indicator-card__tag indicator-card__tag--${direction}`}>
                              {direction === 'threat' ? 'Threat' : 'Safe'}
                            </span>
                            <span className={`indicator-card__impact indicator-card__impact--${direction}`}>
                              <span>{contributionLabel}</span>
                              <span className="indicator-card__impact-track" aria-hidden="true">
                                <span style={{ width: `${impactWidth}%` }} />
                              </span>
                            </span>
                            <span className="indicator-card__toggle" aria-hidden="true" />
                          </summary>
                          <dl className="indicator-card__details">
                            {Number.isFinite(feature?.value) && (
                              <div>
                                <dt>In {INPUT_NOUN[channel] ?? 'this scan'}</dt>
                                <dd>{describeFeatureValue(feature, channel)}</dd>
                              </div>
                            )}
                            <div><dt>Effect</dt><dd>{describeFeatureEffect(feature, channel)}</dd></div>
                          </dl>
                        </details>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
            {features.length > 6 && (
              <button
                type="button"
                className="indicator-panel__show-all"
                onClick={() => setShowAll((value) => !value)}
              >
                {showAll ? 'Show fewer signals' : `Show all ${features.length}`}
              </button>
            )}
          </>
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
              summary={result.explanation_summary}
            />
          </details>
        )}
      </div>
      <ResultActions />
    </section>
  );
}
