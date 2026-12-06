import { useEffect, useState } from 'react';
import { fetchHealth } from '../api/dashboardApi.js';
import ModelMetricsChart from '../components/charts/ModelMetricsChart.jsx';
import { CHANNELS, DEFAULT_ENSEMBLES, MODEL_NAMES, PE_MALWARE_THRESHOLD } from '../data/modelCatalog.js';
import './pages.css';
import './ModelInfoPage.css';

const pct = (v) => `${(v * 100).toFixed(2)}%`;

export default function ModelInfoPage() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);
  // Treat an invalid or missing hash channel as the first supported channel.
  const [channelId, setChannelId] = useState(() => {
    const requested = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('channel');
    return CHANNELS.some((item) => item.id === requested) ? requested : CHANNELS[0].id;
  });

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth({ signal: controller.signal })
      .then(setHealth)
      .catch((err) => !controller.signal.aborted && setError(err.message));
    // Prevent a completed health request from updating state after the page is unmounted.
    return () => controller.abort();
  }, []);

  const channel = CHANNELS.find((c) => c.id === channelId);
  const ensemble = health?.configured?.[channelId] ?? DEFAULT_ENSEMBLES[channelId];
  const loaded = health?.loaded?.[channelId];
  const reviewThreshold = health?.review_threshold ?? 0.85;
  // Best-by-metric values are used only to mark the strongest individual model in the table.
  const bestByMetric = channel.metricNames.map((_, m) => Math.max(...channel.results.map((r) => r.values[m])));

  return (
    <div className="page">
      <header className="page__head">
        <h1>Model Info</h1>
        <p className="page__sub">
          What each detector was trained on, how well it scored on held-out test data, and how the
          system turns model outputs into the risk and trust scores you see.
        </p>
      </header>

      {error && (
        <div className="alert alert--error" role="alert">
          <span>
            <strong>Live model status is unavailable.</strong> {error} Showing the configured defaults instead.
          </span>
        </div>
      )}

      <div className="segmented models__tabs" role="tablist" aria-label="Detection channel">
        {CHANNELS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={c.id === channelId}
            className={`segmented__btn${c.id === channelId ? ' segmented__btn--on' : ''}`}
            onClick={() => setChannelId(c.id)}
          >
            {c.title}
          </button>
        ))}
      </div>

      {(channelId === 'email' || channelId === 'sms') && (
        <article className="card">
          <h2 className="card__title">Why are the signals from only this model?</h2>
          <p className="models__summary">The word-by-word explanation comes from the simpler TF-IDF model, because DistilBERT cannot be explained word by word here.</p>
          <details className="models__more">
            <summary>Show details</summary>
          <p>
            Word-level signals come from the channel’s TF-IDF model because its linear coefficients
            can be shown as signed contributions for individual terms. DistilBERT also contributes
            to the weighted ensemble result, but this app does not calculate token-level
            attributions for it. The signals therefore explain the TF-IDF model, not the full
            ensemble verdict.
          </p>
          </details>
        </article>
      )}

      <section className="models__grid" role="tabpanel" aria-label={channel.title}>
        <article className="card">
          <h2 className="card__title">{channel.title}</h2>
          <p className="models__summary">{channel.task}</p>
          <details className="models__more">
            <summary>Dataset and training</summary>
            <dl className="models__facts">
              <div><dt>Input</dt><dd>{channel.input}</dd></div>
              <div><dt>Dataset</dt><dd>{channel.dataset}</dd></div>
              <div><dt>Data size</dt><dd>{channel.size}</dd></div>
              <div><dt>Explanations</dt><dd>{channel.explanation}</dd></div>
            </dl>
          </details>
        </article>

        <article className="card">
          <h2 className="card__title">Deployed ensemble</h2>
          <p className="models__hint">
            Each member votes with its probability; votes are averaged with these weights (weighted soft voting).
          </p>
          <ul className="models__members">
            {Object.entries(ensemble).map(([key, weight]) => {
              const status = loaded === undefined ? 'unknown' : loaded.includes(key) ? 'loaded' : 'missing';
              return (
                <li key={key}>
                  <span className="models__member-name">{MODEL_NAMES[key] ?? key}</span>
                  <span className="models__weight" aria-label={`weight ${weight}`}>
                    <span style={{ width: `${weight * 100}%` }} />
                  </span>
                  <span className="models__weight-text">{Math.round(weight * 100)}%</span>
                  <span className={`badge models__status models__status--${status}`}>
                    {status === 'loaded' ? 'Loaded' : status === 'missing' ? 'Not loaded' : 'Status unknown'}
                  </span>
                </li>
              );
            })}
          </ul>
          <dl className="models__rules">
            <div>
              <dt>Human review</dt>
              <dd>Trust score below {Math.round(reviewThreshold * 100)}</dd>
            </div>
            {channelId === 'pe' && (
              <div>
                <dt>Malware threshold</dt>
                <dd>P(malware) of at least {PE_MALWARE_THRESHOLD.toFixed(2)}</dd>
              </div>
            )}
          </dl>
        </article>
      </section>

      <article className="card">
        <h2 className="card__title">Test-set results <small>(individual models, Assignment 2 evaluation)</small></h2>
        <ModelMetricsChart key={channel.id} channel={channel} deployed={ensemble} />
        <div className="models__table-wrap">
          <table className="models__table">
            <caption className="visually-hidden">Test-set metrics for {channel.title} candidate models</caption>
            <thead>
              <tr>
                <th scope="col">Model</th>
                {channel.metricNames.map((name) => <th key={name} scope="col">{name}</th>)}
              </tr>
            </thead>
            <tbody>
              {channel.results.map((row) => (
                <tr key={row.key} className={ensemble[row.key] ? 'models__row--deployed' : undefined}>
                  <th scope="row">
                    {MODEL_NAMES[row.key]}
                    {ensemble[row.key] && <span className="models__tag">in use</span>}
                  </th>
                  {row.values.map((v, m) => (
                    <td key={channel.metricNames[m]} className={v === bestByMetric[m] ? 'models__best' : undefined}>
                      {pct(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="models__hint">
          Bold marks the best score in each column. Scores are for each model on its own; the deployed
          ensemble combines the models marked "in use". 70/30 stratified split, random seed 42.
          {channel.note ? ` ${channel.note}` : ''}
        </p>
      </article>

      <article className="card">
        <h2 className="card__title">How the scores work</h2>
        <p className="models__summary">
          Risk is how harmful the submission looks; trust is how sure and consistent the models are. The
          system recommends blocking or allowing only when trust is {Math.round(reviewThreshold * 100)} or more;
          otherwise it asks for human review.
        </p>
        <details className="models__more">
          <summary>How this model works, and its limitations</summary>
        <dl className="models__facts">
          <div>
            <dt>Risk score</dt>
            <dd>How dangerous the input looks: the ensemble's probability of the harmful class × 100.</dd>
          </div>
          <div>
            <dt>Trust score</dt>
            <dd>
              How far the verdict can be relied on: confidence in the chosen label × (0.5 + 0.5 × model
              agreement) × 100. If all models agree it equals the confidence; if they all disagree it is halved.
            </dd>
          </div>
          <div>
            <dt>Action</dt>
            <dd>
              Trust of {Math.round(reviewThreshold * 100)} or more: the system recommends blocking or allowing on its
              own. Below that: human review needed. This is decision support; nothing is blocked automatically.
            </dd>
          </div>
          <div>
            <dt>Limitations</dt>
            <dd>
              Public datasets stand in for real bank data; long emails are cut at 512 tokens and SMS at 128;
              Android scans need feature files, not APKs; the malware models exceed the 5% false-alarm target.
            </dd>
          </div>
        </dl>
        </details>
      </article>
    </div>
  );
}
