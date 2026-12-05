import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { axisBottom, scaleBand, scaleLinear, select } from 'd3';
import { metricsScaleStart } from '../../dashboard/metrics.js';
import { MODEL_NAMES } from '../../data/modelCatalog.js';
import { modelColor } from '../../lib/modelColors.js';
import { useElementWidth } from '../../lib/useElementWidth.js';
import ChartDownload from './ChartDownload.jsx';
import './charts.css';
import './d3Charts.css';

const ROW_HEIGHT = 46;
const MARGIN = { top: 10, right: 24, bottom: 40, left: 150 };

function pct(value, digits = 1) {
  return `${(value * 100).toFixed(digits)}%`;
}

// Test-set metrics as a D3 dot plot: one row per metric, one dot per model in that model's own
// colour (the same colour as on the Detection Report). Click a legend entry to hide or show a model;
// hover or focus a dot for the exact score. Dots are used, not bars, because every score is
// between 70% and 100%: bars would have to start at zero to be honest and would all look the same.
export default function ModelMetricsChart({ channel, deployed = {} }) {
  const [wrapRef, width] = useElementWidth(720);
  const svgRef = useRef(null);
  const titleId = useId();
  const [hidden, setHidden] = useState(() => new Set());
  const [hover, setHover] = useState(null);

  const models = useMemo(
    () => channel.results.map((row) => ({ key: row.key, name: MODEL_NAMES[row.key] ?? row.key, values: row.values })),
    [channel],
  );
  const shownModels = useMemo(() => models.filter((m) => !hidden.has(m.key)), [models, hidden]);
  const points = useMemo(() => shownModels.flatMap((m) => channel.metricNames.map((metric, i) => ({
    id: `${m.key}:${i}`, model: m, metric, value: m.values[i],
  }))), [shownModels, channel]);
  // A shared truncated scale keeps unlike metrics comparable while preserving small score differences.
  const start = metricsScaleStart(channel.results.flatMap((r) => r.values));
  const height = MARGIN.top + channel.metricNames.length * ROW_HEIGHT + MARGIN.bottom;

  useEffect(() => {
    const svg = select(svgRef.current);
    const innerWidth = Math.max(160, width - MARGIN.left - MARGIN.right);
    const innerHeight = channel.metricNames.length * ROW_HEIGHT;
    const x = scaleLinear().domain([start, 1]).range([0, innerWidth]);
    const y = scaleBand().domain(channel.metricNames).range([0, innerHeight]).padding(0.2);
    const dodge = scaleBand().domain(models.map((m) => m.key)).range([0, y.bandwidth()]).padding(0.3);

    let root = svg.select('g.metrics__root');
    if (root.empty()) {
      root = svg.append('g').attr('class', 'metrics__root');
      root.append('g').attr('class', 'metrics__rows');
      root.append('g').attr('class', 'metrics__axis');
      root.append('text').attr('class', 'metrics__axis-label');
      root.append('g').attr('class', 'metrics__dots');
    }
    root.attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);

    const rows = root.select('g.metrics__rows').selectAll('g.metrics__row').data(channel.metricNames, (d) => d)
      .join((enter) => {
        const g = enter.append('g').attr('class', 'metrics__row');
        g.append('line').attr('class', 'metrics__rule');
        g.append('text').attr('class', 'metrics__metric').attr('text-anchor', 'end').attr('dy', '0.35em');
        return g;
      });
    rows.attr('transform', (d) => `translate(0,${y(d) + y.bandwidth() / 2})`);
    rows.select('line').attr('x1', 0).attr('x2', innerWidth);
    rows.select('text').attr('x', -12).text((d) => d);

    root.select('g.metrics__axis')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(axisBottom(x).ticks(innerWidth < 300 ? 3 : 6).tickFormat((v) => `${Math.round(v * 100)}%`));
    root.select('text.metrics__axis-label')
      .attr('x', 0).attr('y', innerHeight + 34)
      .text(`Scale starts at ${Math.round(start * 100)}% so close scores can be told apart`);

    root.select('g.metrics__dots').selectAll('circle.metrics__dot')
      .data(points, (p) => p.id)
      .join(
        (enter) => enter.append('circle').attr('class', 'metrics__dot').attr('r', 0)
          .attr('cx', (p) => x(p.value))
          .attr('cy', (p) => y(p.metric) + dodge(p.model.key) + dodge.bandwidth() / 2),
        (update) => update,
        (exit) => exit.transition().duration(250).attr('r', 0).remove(),
      )
      .attr('fill', (p) => modelColor(p.model.key))
      .attr('tabindex', 0)
      .attr('aria-label', (p) => `${p.model.name}, ${p.metric}: ${pct(p.value, 2)}`)
      .on('mouseenter focus', (event, p) => setHover({
        p,
        left: Math.min(MARGIN.left + x(p.value), width - 120),
        top: MARGIN.top + y(p.metric) + y.bandwidth(),
      }))
      .on('mouseleave blur', () => setHover(null))
      .transition().duration(450)
      .attr('r', 7)
      .attr('cx', (p) => x(p.value))
      .attr('cy', (p) => y(p.metric) + dodge(p.model.key) + dodge.bandwidth() / 2);

    return () => svg.selectAll('*').interrupt();
  }, [points, channel, models, start, width]);

  function toggle(key) {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else if (models.length - next.size > 1) next.add(key); // always keep one model visible
      return next;
    });
  }

  return (
    <figure className="metrics" ref={wrapRef} aria-labelledby={titleId} onPointerLeave={() => setHover(null)}>
      <figcaption id={titleId} className="metrics__head">
        <span>Each dot is one model&apos;s score on the held-out test set. Click a model to hide or show it.</span>
        <ChartDownload
          svgRef={svgRef}
          title={`${channel.title}: test-set results`}
          legend={shownModels.map((m) => ({ label: m.name, color: modelColor(m.key) }))}
        />
      </figcaption>
      <ul className="metrics__legend" aria-label="Show or hide models">
        {models.map((m) => (
          <li key={m.key}>
            <button type="button" aria-pressed={!hidden.has(m.key)} onClick={() => toggle(m.key)}
              className={`metrics__legend-item${hidden.has(m.key) ? ' metrics__legend-item--off' : ''}`}>
              <span className="metrics__swatch" style={{ background: modelColor(m.key) }} aria-hidden="true" />
              {m.name}{deployed[m.key] ? <span className="metrics__tag">in use</span> : null}
            </button>
          </li>
        ))}
      </ul>
      <div className="metrics__plot">
        <svg ref={svgRef} width={width} height={height} className="metrics__svg" role="group" aria-label={`${channel.title} test-set results by metric`} />
        {hover && (
          <div className="chart-tooltip" style={{ left: hover.left, top: hover.top }} role="status">
            <strong>{hover.p.model.name}</strong>
            <span>{hover.p.metric}: {pct(hover.p.value, 2)}</span>
          </div>
        )}
      </div>
    </figure>
  );
}
