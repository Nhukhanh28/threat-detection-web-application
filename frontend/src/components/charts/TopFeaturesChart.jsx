import { useId, useState } from 'react';
import { describeFeatureValue, filterFeatures } from '../../dashboard/metrics.js';
import './charts.css';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'threat', label: 'Towards threat' },
  { id: 'safe', label: 'Towards safe' },
];

const HOW_TO_READ = {
  email: 'Statistical word weights from the TF-IDF explainer; they are not confirmed reasons by themselves.',
  sms: 'Statistical word weights from the TF-IDF explainer; they are not confirmed reasons by themselves.',
  android: 'API and system calls, scored by the XGBoost model (contribution in log-odds).',
  pe: 'Imported Windows API functions, scored by the XGBoost model (contribution in log-odds).',
};

// Chart 3: top contributing features for one prediction, as a diverging horizontal bar chart.
// Bars to the right pushed the result towards "threat", bars to the left towards "safe".
export default function TopFeaturesChart({ features, channel, explainedBy }) {
  const [direction, setDirection] = useState('all');
  const [limit, setLimit] = useState(10);
  const [active, setActive] = useState(null);
  const titleId = useId();

  const all = Array.isArray(features) ? features : [];
  const shown = filterFeatures(all, direction, limit);
  const maxAbs = Math.max(1e-9, ...all.map((f) => Math.abs(f.contribution)));

  return (
    <section className="features" aria-labelledby={titleId}>
      <div className="features__head">
        <div>
          <h3 id={titleId}>{['email', 'sms'].includes(channel) ? 'Text model term scores' : 'Top contributing features'}</h3>
          <p className="features__sub">
            {HOW_TO_READ[channel] ?? 'Features ranked by how strongly they moved this result.'}
            {explainedBy ? ` Explained by ${explainedBy}.` : ''}
          </p>
        </div>
        {all.length > 0 && (
          <div className="features__controls">
            <div className="segmented" role="group" aria-label="Show features that push">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={direction === f.id}
                  className={`segmented__btn${direction === f.id ? ' segmented__btn--on' : ''}`}
                  onClick={() => setDirection(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <label className="features__limit">
              Show
              <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                <option value={5}>top 5</option>
                <option value={10}>top 10</option>
              </select>
            </label>
          </div>
        )}
      </div>

      {all.length === 0 && (
        <p className="chart-empty">No explanation is available for this scan (the explaining model is not loaded).</p>
      )}
      {all.length > 0 && shown.length === 0 && (
        <p className="chart-empty">No features in this result push towards {direction}.</p>
      )}

      {shown.length > 0 && (
        <>
          <div className="features__axis" aria-hidden="true">
            <span>Towards safe</span>
            <span>Towards threat</span>
          </div>
          <ul className="features__list">
            {shown.map((f, i) => {
              const widthPct = (Math.abs(f.contribution) / maxAbs) * 50;
              const sign = f.contribution > 0 ? '+' : '';
              const detail = describeFeatureValue(f, channel);
              return (
                <li
                  key={f.feature}
                  className={`features__row${active === i ? ' features__row--active' : ''}`}
                  tabIndex={0}
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  aria-label={`${f.display_name}: pushes towards ${f.direction}, contribution ${sign}${f.contribution}. ${detail}.`}
                >
                  <span className="features__name" title={f.feature}>{f.display_name}</span>
                  <span className="features__track">
                    <span className="features__zero" />
                    <span
                      className={`features__bar features__bar--${f.direction}`}
                      style={
                        f.direction === 'threat'
                          ? { left: '50%', width: `${widthPct}%` }
                          : { right: '50%', width: `${widthPct}%` }
                      }
                    />
                  </span>
                  <span className={`features__value features__value--${f.direction}`}>
                    {sign}{f.contribution.toFixed(2)}
                  </span>
                  {active === i && (
                    <span className="chart-tooltip features__tooltip" role="status">
                      <strong>{f.display_name}</strong>
                      <span>Pushes towards {f.direction} ({sign}{f.contribution.toFixed(3)})</span>
                      <span>{detail}</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
