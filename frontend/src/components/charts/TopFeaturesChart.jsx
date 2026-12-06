import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { scaleBand, scaleLinear, select } from 'd3';
import { describeFeatureValue, filterFeatures, sortFeatures } from '../../dashboard/metrics.js';
import { useElementWidth } from '../../lib/useElementWidth.js';
import ChartDownload from './ChartDownload.jsx';
import './charts.css';
import './d3Charts.css';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'threat', label: 'Towards threat' },
  { id: 'safe', label: 'Towards safe' },
];

const SORTS = [
  { id: 'strength', label: 'strongest first' },
  { id: 'name', label: 'name (A–Z)' },
];

const HOW_TO_READ = {
  email: 'Words from the cleaned subject and body, scored by the TF-IDF Logistic Regression model.',
  sms: 'Words from the cleaned message, scored by the TF-IDF Linear SVM model.',
  android: 'API and system calls, scored by the XGBoost model (contribution in log-odds). Calls the app never makes can count too; hover a bar to see.',
  pe: 'Imported Windows API functions, scored by the XGBoost model (contribution in log-odds). Functions the file does not import can count too; hover a bar to see.',
};

const RESIDUAL_KEY = '__other_words_baseline__';
const ROW_HEIGHT = 30;
const MARGIN = { top: 26, right: 56, bottom: 8 };
const DURATION = 450;

// Shown name: the readable name when the API sends one, otherwise the raw feature name
function nameOf(f) {
  return String(f.display_name || f.feature || 'Feature');
}

function describeRow(f, channel) {
  return f.feature === RESIDUAL_KEY ? 'Remaining words and the model intercept' : describeFeatureValue(f, channel);
}

function signed(value, digits = 2) {
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}`;
}

// Chart 3: top contributing features for one prediction, as a D3 diverging bar chart.
// Bars to the right pushed the result towards "threat", bars to the left towards "safe".
// Bars are joined by feature name, so changing the filter, the number shown or the sort order
// moves each bar to its new place instead of redrawing it (enter, update and exit transitions).
export default function TopFeaturesChart({ features, channel, explainedBy, summary }) {
  const [direction, setDirection] = useState('all');
  const [limit, setLimit] = useState(10);
  const [sortBy, setSortBy] = useState('strength');
  const [hover, setHover] = useState(null);
  const [wrapRef, width] = useElementWidth(560);
  const svgRef = useRef(null);
  const titleId = useId();

  const all = useMemo(() => (Array.isArray(features) ? features : []), [features]);
  const residual = useMemo(() => (Number.isFinite(summary?.residual) ? {
    feature: RESIDUAL_KEY,
    display_name: 'Other words + baseline',
    contribution: summary.residual,
    direction: summary.residual >= 0 ? 'threat' : 'safe',
  } : null), [summary]);
  // Append the residual separately so named features and the model baseline are not mixed together.
  const shown = useMemo(() => {
    const picked = sortFeatures(filterFeatures(all, direction, limit), sortBy);
    return direction === 'all' && residual ? [...picked, residual] : picked; // residual always last
  }, [all, direction, limit, sortBy, residual]);
  // One scale for every filter, so a bar keeps its length when the filter changes
  const maxAbs = Math.max(1e-9, ...[...all, ...(residual ? [residual] : [])].map((f) => Math.abs(f.contribution)));
  const height = MARGIN.top + shown.length * ROW_HEIGHT + MARGIN.bottom;

  useEffect(() => {
    const svg = select(svgRef.current);
    if (!shown.length) {
      svg.selectAll('*').remove();
      return undefined;
    }
    const left = Math.min(190, Math.max(110, width * 0.34));
    const innerWidth = Math.max(120, width - left - MARGIN.right);
    const innerHeight = shown.length * ROW_HEIGHT;
    // Room for the value labels on both sides, so a long bar's "-0.99" never runs into the names
    const valueRoom = 48;
    const x = scaleLinear().domain([-maxAbs, maxAbs]).range([valueRoom, innerWidth - valueRoom]);
    const y = scaleBand().domain(shown.map((f) => f.feature)).range([0, innerHeight]).padding(0.28);
    const maxChars = Math.floor((left - 12) / 6.6);

    // Layers are created once and reused, so bars can move between renders
    let root = svg.select('g.features-d3__root');
    if (root.empty()) {
      root = svg.append('g').attr('class', 'features-d3__root');
      root.append('g').attr('class', 'features-d3__heads');
      root.append('line').attr('class', 'features-d3__zero');
      root.append('g').attr('class', 'features-d3__rows');
    }
    root.attr('transform', `translate(${left},${MARGIN.top})`);

    const heads = root.select('g.features-d3__heads').selectAll('text')
      .data([['Towards safe', 'end', x(0) - 8], ['Towards threat', 'start', x(0) + 8]])
      .join('text')
      .attr('class', 'features-d3__head')
      .attr('y', -10).attr('x', (d) => d[2]).attr('text-anchor', (d) => d[1])
      .text((d) => d[0]);
    heads.raise();
    root.select('line.features-d3__zero')
      .attr('x1', x(0)).attr('x2', x(0)).attr('y1', -4).attr('y2', innerHeight);

    const rows = root.select('g.features-d3__rows').selectAll('g.features-d3__row')
      .data(shown, (f) => f.feature)
      .join(
        (enter) => {
          const row = enter.append('g').attr('class', 'features-d3__row')
            .attr('transform', (f) => `translate(0,${y(f.feature)})`)
            .attr('opacity', 0);
          row.append('text').attr('class', 'features-d3__name').attr('text-anchor', 'end');
          row.append('rect').attr('class', 'features-d3__bar').attr('rx', 3)
            .attr('x', x(0)).attr('width', 0);
          row.append('text').attr('class', 'features-d3__value');
          row.append('rect').attr('class', 'features-d3__hit').attr('tabindex', 0);
          return row;
        },
        (update) => update,
        (exit) => exit.transition().duration(DURATION / 2).attr('opacity', 0).remove(),
      );

    rows.transition().duration(DURATION)
      .attr('transform', (f) => `translate(0,${y(f.feature)})`)
      .attr('opacity', 1);

    rows.select('text.features-d3__name')
      .attr('x', -10).attr('y', y.bandwidth() / 2).attr('dy', '0.35em')
      .text((f) => (nameOf(f).length > maxChars ? `${nameOf(f).slice(0, maxChars - 1)}…` : nameOf(f)));
    rows.select('rect.features-d3__bar')
      .attr('class', (f) => `features-d3__bar features-d3__bar--${f.feature === RESIDUAL_KEY ? 'residual' : f.direction}`)
      .attr('height', y.bandwidth())
      .transition().duration(DURATION)
      .attr('x', (f) => Math.min(x(0), x(f.contribution)))
      .attr('width', (f) => Math.max(2, Math.abs(x(f.contribution) - x(0))));
    rows.select('text.features-d3__value')
      .attr('class', (f) => `features-d3__value features-d3__value--${f.direction}`)
      .attr('y', y.bandwidth() / 2).attr('dy', '0.35em')
      .attr('text-anchor', (f) => (f.contribution >= 0 ? 'start' : 'end'))
      .text((f) => signed(f.contribution))
      .transition().duration(DURATION)
      .attr('x', (f) => (f.contribution >= 0 ? x(f.contribution) + 6 : x(f.contribution) - 6));

    // Full-row targets: hover or keyboard focus shows the tooltip
    rows.select('rect.features-d3__hit')
      .attr('x', -left).attr('y', -4)
      .attr('width', innerWidth + left + MARGIN.right).attr('height', y.bandwidth() + 8)
      .attr('aria-label', (f) => `${nameOf(f)}: pushes towards ${f.direction}, contribution ${signed(f.contribution, 3)}. ${describeRow(f, channel)}.`)
      .on('mouseenter focus', (event, f) => setHover({
        f,
        left: Math.min(left + x(Math.max(0, f.contribution)), width - 220),
        top: MARGIN.top + y(f.feature) + y.bandwidth() + 6,
      }))
      .on('mouseleave blur', () => setHover(null));

    return () => svg.selectAll('*').interrupt();
  }, [shown, width, maxAbs, channel]);

  return (
    <section className="features" aria-labelledby={titleId}>
      <div className="features__head">
        <div>
          <h3 id={titleId}>Why this result: top contributing features</h3>
          <p className="features__sub">
            {HOW_TO_READ[channel] ?? 'Features ranked by how strongly they moved this result.'}
            {explainedBy ? ` Explained by ${explainedBy}.` : ''}
            {summary?.unit === 'log-odds' ? ' Contributions are in log-odds.' : ''}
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
            <label className="features__limit">
              Sort
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
            <ChartDownload svgRef={svgRef} title="Top contributing features" />
          </div>
        )}
      </div>

      {all.length === 0 && (
        <p className="chart-empty">No explanation is available for this scan (the explaining model is not loaded).</p>
      )}
      {all.length > 0 && shown.length === 0 && (
        <p className="chart-empty">No features in this result push towards {direction}.</p>
      )}

      <figure className="features-d3" ref={wrapRef} hidden={shown.length === 0} onPointerLeave={() => setHover(null)}>
        <svg ref={svgRef} width={width} height={height} className="features-d3__svg" role="group" aria-labelledby={titleId} />
        {hover && (
          <div className="chart-tooltip" style={{ left: hover.left, top: hover.top }} role="status">
            <strong>{nameOf(hover.f)}</strong>
            <span>Pushes towards {hover.f.direction} ({signed(hover.f.contribution, 3)})</span>
            <span>{describeRow(hover.f, channel)}</span>
          </div>
        )}
      </figure>

      {shown.length > 0 && (
        <div className="sr-only-wrap">
          <table>
            <caption>Top contributing features</caption>
            <thead><tr><th>Feature</th><th>Pushes towards</th><th>Contribution</th><th>In this input</th></tr></thead>
            <tbody>
              {shown.map((f) => (
                <tr key={f.feature}>
                  <td>{nameOf(f)}</td>
                  <td>{f.direction}</td>
                  <td>{signed(f.contribution, 3)}</td>
                  <td>{describeRow(f, channel)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
