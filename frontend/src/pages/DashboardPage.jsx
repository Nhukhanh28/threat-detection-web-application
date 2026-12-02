import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDashboard } from '../api/dashboardApi.js';
import { fetchScanResult } from '../api/scanApi.js';
import ActivityChart from '../components/charts/ActivityChart.jsx';
import DonutChart from '../components/charts/DonutChart.jsx';
import {
  channelLabel,
  compareWithYesterday,
  decisionBadge,
  formatCount,
  historyLinkFor,
  newScanIds,
  resultBadge,
  riskBand,
} from '../dashboard/metrics.js';
import { savedReport } from '../lib/historyFormat.js';
import { routeHref } from '../lib/useHashRoute.js';
import { subscribeToScans } from '../lib/scanEvents.js';
import './pages.css';
import './DashboardPage.css';

const POLL_MS = 30000; // also catches scans made on other computers
// Same hues as the result badges (phishing blue, spam amber, malware red). Checked with a
// colour-vision validator: the old two teal shades for Phishing and Malware looked the same.
const CATEGORY_COLORS = {
  Phishing: '#257de0',
  Malware: '#ec4647',
  Spam: '#f2a600',
};

const CARDS = [
  { key: 'total', title: 'Total Scans Today', icon: 'scan', higherIsGood: true },
  { key: 'threats', title: 'Potential Threats', icon: 'alert', higherIsGood: false },
  { key: 'safe', title: 'Safe Submissions', icon: 'shield', higherIsGood: true },
  { key: 'review', title: 'Recent Incidents', hint: 'Need human review', icon: 'clipboard', higherIsGood: false },
];

const CARD_ICONS = {
  scan: <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M12 8l3.5 2v4L12 16l-3.5-2v-4z" />,
  alert: <path d="M12 4l9 16H3zM12 10v4M12 17v.5" />,
  shield: <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4" />,
  clipboard: <path d="M9 4h6v3H9zM7 5.5H5.5V20h13V5.5H17M9 11h6M9 15h6" />,
};

function timeOfDay(iso) {
  return new Date(iso).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

// Risk as a small bar coloured by band, with trust (how far the verdict can be relied on) underneath
function RiskCell({ scan }) {
  const band = riskBand(scan.risk_score);
  const trust = scan.trust_score == null ? null : `trust ${scan.trust_score}%`;
  if (!band) {
    // Scans saved before risk scores existed only have the model confidence
    return <span className="feed__risk-note">Confidence {Math.round((scan.confidence ?? 0) * 100)}%</span>;
  }
  return (
    <div className={`feed__risk feed__risk--${band.level}`}>
      <div className="feed__risk-row">
        <span
          className="feed__risk-track"
          role="img"
          aria-label={`Risk ${band.score} out of 100, ${band.text.toLowerCase()}${trust ? `, ${trust}` : ''}`}
        >
          <span className="feed__risk-fill" style={{ width: `${band.score}%` }} />
        </span>
        <strong aria-hidden="true">{band.score}</strong>
      </div>
      <span className="feed__risk-note" aria-hidden="true">
        {band.text}{trust ? ` · ${trust}` : ''}
      </span>
    </div>
  );
}

// Clicking a donut slice opens Historical Reports filtered to that threat type
function openHistory(category) {
  window.location.hash = historyLinkFor(category);
}

export default function DashboardPage({ onOpenReport }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [openingId, setOpeningId] = useState(null);
  const [reportError, setReportError] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [freshIds, setFreshIds] = useState(new Set());
  const seenIds = useRef(null);
  const inFlight = useRef(null);

  const load = useCallback(async () => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    try {
      const next = await fetchDashboard({ signal: controller.signal });
      setFreshIds(newScanIds(seenIds.current, next.recent));
      seenIds.current = new Set(next.recent.map((r) => r.id));
      setData(next);
      setError(null);
      setUpdatedAt(new Date());
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
    const unsubscribe = subscribeToScans(() => load()); // real-time: refresh after every scan
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      unsubscribe();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      inFlight.current?.abort();
    };
  }, [load]);

  // "View report" fetches the saved result and opens it on the Detection Report, like History does
  async function viewReport(scan) {
    setOpeningId(scan.id);
    setReportError(null);
    try {
      const result = await fetchScanResult(scan.id);
      onOpenReport?.(savedReport(scan, result));
    } catch (err) {
      setReportError(err.message);
    } finally {
      setOpeningId(null);
    }
  }

  const cards = data?.cards;
  const slices = (data?.distribution ?? []).map((d) => ({
    label: d.category,
    count: d.count,
    color: CATEGORY_COLORS[d.category] ?? 'var(--chart-other)',
  }));
  const scans24h = (data?.activity ?? []).reduce((sum, b) => sum + b.scans, 0);

  return (
    <div className="page">
      <header className="page__head dash__head">
        <div>
          <h1>Overview</h1>
          {/* First-run explanation: what the system does, and that it only recommends */}
          <p className="page__sub dash__intro">
            <strong>What this system does:</strong> checks emails, SMS messages, Android feature files and
            Windows programs for possible phishing, spam and malware. It recommends an action for a
            person to take; it does not block or protect anything by itself.
          </p>
        </div>
        <div className="dash__status" aria-live="polite">
          <span className={`dash__dot${error ? ' dash__dot--off' : ''}`} aria-hidden="true" />
          {error ? 'Offline' : updatedAt ? `Live · updated ${updatedAt.toLocaleTimeString()}` : 'Loading…'}
          <button type="button" className="btn-quiet" onClick={load}>Refresh</button>
        </div>
      </header>

      {error && (
        <div className="alert alert--error" role="alert">
          <span><strong>Could not load the dashboard.</strong> {error}</span>
          <button type="button" className="btn-quiet" onClick={load}>Try again</button>
        </div>
      )}

      {reportError && (
        <div className="alert alert--error" role="alert">
          <span><strong>Could not open the report.</strong> {reportError}</span>
          <button type="button" className="btn-quiet" onClick={() => setReportError(null)}>Dismiss</button>
        </div>
      )}

      <section className="dash__cards" aria-label="Today's summary">
        {CARDS.map((card) => {
          const today = cards?.[`${card.key}_today`];
          const change = cards
            ? compareWithYesterday(today, cards[`${card.key}_yesterday`], { higherIsGood: card.higherIsGood })
            : null;
          return (
            <article key={card.key} className="card stat">
              <div className="stat__top">
                <span className="stat__icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">{CARD_ICONS[card.icon]}</svg>
                </span>
                <h2 className="stat__title">
                  {card.title}
                  {card.hint && <small>{card.hint}</small>}
                </h2>
              </div>
              <p className="stat__value">{cards ? formatCount(today) : '—'}</p>
              {change && (
                <p className={`stat__change stat__change--${change.tone}`}>
                  <span aria-hidden="true">{change.direction === 'up' ? '↑' : change.direction === 'down' ? '↓' : '→'}</span>{' '}
                  {change.text}
                </p>
              )}
            </article>
          );
        })}
      </section>

      <section className="dash__charts">
        <article className="card">
          <h2 className="card__title">Threat Distribution <small>(today)</small></h2>
          <DonutChart slices={slices} onSelect={openHistory} />
        </article>
        <article className="card">
          <div className="dash__chart-head">
            <h2 className="card__title">Scan Activity <small>(Last 24 Hours)</small></h2>
            <span className="pill">{formatCount(scans24h)} scans</span>
          </div>
          <ActivityChart buckets={data?.activity ?? []} />
        </article>
      </section>

      <section className="card feed" aria-labelledby="feed-title">
        <div className="dash__chart-head">
          <h2 className="card__title" id="feed-title">Recent Scan Feed</h2>
          <a className="btn-quiet" href={routeHref('scan')}>New scan</a>
        </div>
        {data && data.recent.length === 0 ? (
          <p className="chart-empty">No scans yet. Run a scan and it will appear here straight away.</p>
        ) : (
          <table className="feed__table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Type</th>
                <th scope="col">Result</th>
                <th scope="col">Risk</th>
                <th scope="col">Decision</th>
                <th scope="col"><span className="visually-hidden">Report</span></th>
              </tr>
            </thead>
            <tbody>
              {(data?.recent ?? []).map((scan) => {
                const badge = resultBadge(scan.label);
                const decision = decisionBadge(scan);
                const opening = openingId === scan.id;
                return (
                  <tr key={scan.id} className={freshIds.has(scan.id) ? 'feed__row--new' : undefined}>
                    <td data-label="Time">{timeOfDay(scan.created_at)}</td>
                    <td data-label="Type">{channelLabel(scan.channel)}</td>
                    <td data-label="Result">
                      <span className={`badge badge--${badge.tone}`}>{badge.text}</span>
                    </td>
                    <td data-label="Risk"><RiskCell scan={scan} /></td>
                    <td data-label="Decision">
                      <span className={`badge badge--${decision.tone}`}>{decision.text}</span>
                    </td>
                    <td data-label="" className="feed__action">
                      <button
                        type="button"
                        className="btn-quiet"
                        onClick={() => viewReport(scan)}
                        disabled={openingId != null}
                        aria-label={`View report for the ${channelLabel(scan.channel)} scan at ${timeOfDay(scan.created_at)}`}
                      >
                        {opening ? 'Opening…' : 'View report'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
