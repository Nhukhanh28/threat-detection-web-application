import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { axisBottom, scaleBand, scaleLinear, select } from 'd3';
import { decisionZones, splitVoteAlwaysHeld } from '../../dashboard/metrics.js';
import { voteRows } from '../../lib/fileResult.js';
import { modelColor } from '../../lib/modelColors.js';
import { useElementWidth } from '../../lib/useElementWidth.js';
import { useReviewThreshold } from '../../lib/useReviewThreshold.js';
import ChartDownload from './ChartDownload.jsx';
import './charts.css';
import './d3Charts.css';

const ROW_HEIGHT = 40;
const ROW_HEIGHT_WRAPPED = 52; // room for a model name on two lines plus its weight
const MARGIN = { top: 30, right: 52, bottom: 30 };
const NAME_PX = 8; // approximate width of one character of a 14px semi-bold model name

// Long names ("TF-IDF + Logistic Regression") wrap after the "+" when the label column is narrow
function nameLines(name, room) {
  if (name.length * NAME_PX <= room || !name.includes(' + ')) return [name];
  const [first, ...rest] = name.split(' + ');
  return [`${first} +`, rest.join(' + ')];
}
const HARMFUL = { email: 'phishing', sms: 'spam', android: 'malware', pe: 'malware' };

function percent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

// Model votes: each model's threat probability as a D3 bar chart, plus the weighted ensemble
// that decides the verdict. Each model keeps one colour on every page (lib/modelColors.js) and
// the ensemble is always blue. The background shows the three recommendations (Allow / Human review /
// Blocked) from the backend's review threshold. Hover or focus a row for its weight and own vote.
export default function ModelVotesChart({ result }) {
  const [wrapRef, width] = useElementWidth(560);
  const svgRef = useRef(null);
  const animatedRows = useRef(null); // bars grow only for new data, not when the width changes
  const [hover, setHover] = useState(null);
  const titleId = useId();
  const reviewThreshold = useReviewThreshold();
  const rows = useMemo(() => voteRows(result), [result]);
  // Memoised so the chart is not redrawn on every hover (a redraw under the pointer
  // swallowed the "mouse left" event and left the tooltip stuck on screen)
  const zones = useMemo(() => decisionZones(reviewThreshold), [reviewThreshold]);
  const harmful = HARMFUL[result?.channel] ?? 'threat';
  // Label column sized to the longest model name, but never more than 42% of the chart
  const longest = Math.max(0, ...rows.map((row) => row.name.length));
  const left = Math.min(Math.max(120, longest * NAME_PX + 16), Math.round(width * 0.42));
  const wraps = rows.some((row) => nameLines(row.name, left - 16).length > 1);
  const rowHeight = wraps ? ROW_HEIGHT_WRAPPED : ROW_HEIGHT;
  const height = MARGIN.top + rows.length * rowHeight + MARGIN.bottom;
  const severalModels = rows.some((row) => row.isEnsemble);
  const splitAlwaysHeld = splitVoteAlwaysHeld(rows.filter((row) => !row.isEnsemble).map((row) => row.weight), reviewThreshold);

  useEffect(() => {
    const svg = select(svgRef.current);
    svg.selectAll('*').remove(); // redraw from scratch when the data or width changes
    if (!rows.length) return undefined;

    const innerWidth = Math.max(120, width - left - MARGIN.right);
    const innerHeight = rows.length * rowHeight;
    const x = scaleLinear().domain([0, 1]).range([0, innerWidth]);
    const y = scaleBand().domain(rows.map((row) => row.key)).range([0, innerHeight]).padding(0.3);
    const chart = svg.append('g').attr('transform', `translate(${left},${MARGIN.top})`);
    const animate = animatedRows.current !== rows;
    animatedRows.current = rows;

    // Outcome zones behind the bars, labelled so colour is never the only cue
    if (zones) {
      const zone = chart.selectAll('g.votes-chart__zone').data(zones).join('g')
        .attr('class', (z) => `votes-chart__zone votes-chart__zone--${z.key}`);
      zone.append('rect')
        .attr('x', (z) => x(z.from)).attr('y', -6)
        .attr('width', (z) => x(z.to) - x(z.from)).attr('height', innerHeight + 6);
      // Labels inside the chart only where every zone is wide enough; the key below always shows them
      if (zones.every((z) => x(z.to) - x(z.from) >= 60)) {
        zone.append('text')
          .attr('class', 'votes-chart__zone-label')
          .attr('x', (z) => x((z.from + z.to) / 2)).attr('y', -12)
          .attr('text-anchor', 'middle')
          .text((z) => z.short);
      }
    }

    chart.append('g')
      .attr('class', 'votes-chart__axis')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(axisBottom(x).ticks(innerWidth < 260 ? 2 : 5).tickFormat((value) => `${Math.round(value * 100)}%`));

    const bars = chart.selectAll('rect.votes-chart__bar').data(rows).join('rect')
      .attr('class', (row) => `votes-chart__bar${row.isEnsemble ? ' votes-chart__bar--ensemble' : ''}`)
      .attr('fill', (row) => modelColor(row.isEnsemble ? 'ensemble' : row.key))
      .attr('x', 0).attr('y', (row) => y(row.key))
      .attr('height', y.bandwidth()).attr('rx', 4);
    (animate ? bars.attr('width', 0).transition().duration(500) : bars)
      .attr('width', (row) => Math.max(2, x(row.threat)));

    chart.selectAll('text.votes-chart__value').data(rows).join('text')
      .attr('class', 'votes-chart__value')
      .attr('x', (row) => x(row.threat) + 6)
      .attr('y', (row) => y(row.key) + y.bandwidth() / 2)
      .attr('dy', '0.35em')
      .text((row) => percent(row.threat));

    const labels = chart.selectAll('g.votes-chart__label').data(rows).join('g')
      .attr('class', 'votes-chart__label')
      .attr('transform', (row) => `translate(-12,${y(row.key) + y.bandwidth() / 2})`);
    labels.each(function drawLabel(row) {
      const lines = nameLines(row.name, left - 16);
      const name = select(this).append('text').attr('class', 'votes-chart__name');
      lines.forEach((line, i) => {
        name.append('tspan').attr('x', 0).attr('dy', i === 0 ? `${-0.1 - (lines.length - 1) * 0.6}em` : '1.15em').text(line);
      });
      select(this).append('text').attr('class', 'votes-chart__weight')
        .attr('dy', `${1.05 + (lines.length - 1) * 0.6}em`)
        .text(row.isEnsemble ? 'decides the verdict' : `${Math.round((row.weight ?? 0) * 100)}% weight`);
    });

    // Invisible full-width rows give a large, keyboard-focusable target for the tooltip
    chart.selectAll('rect.votes-chart__hit').data(rows).join('rect')
      .attr('class', 'votes-chart__hit')
      .attr('x', -left).attr('y', (row) => y(row.key) - 4)
      .attr('width', innerWidth + left + MARGIN.right).attr('height', y.bandwidth() + 8)
      .attr('tabindex', 0)
      .attr('aria-label', (row) => `${row.name}: ${percent(row.threat)} ${harmful} probability`)
      .on('mouseenter focus', (event, row) => setHover({
        row,
        left: Math.min(left + x(row.threat), width - 190), // keep the tooltip inside the panel
        top: MARGIN.top + y(row.key) + y.bandwidth() + 8,
      }))
      .on('mouseleave blur', () => setHover(null));

    return () => svg.selectAll('*').interrupt();
  }, [rows, width, zones, harmful, left, rowHeight]);

  if (!rows.length) return <p className="chart-empty">No model votes were returned for this scan.</p>;

  return (
    <figure className="votes-chart" ref={wrapRef} aria-labelledby={titleId} onPointerLeave={() => setHover(null)}>
      <figcaption id={titleId} className="visually-hidden">
        {harmful} probability from each model{severalModels ? ' and the weighted ensemble' : ''}
        {zones ? `, over the zones allowed (up to ${Math.round(zones[0].to * 100)}%), held for review, and blocked (from ${Math.round(zones[2].from * 100)}%)` : ''}
      </figcaption>
      <div className="votes-chart__toolbar">
        <ChartDownload
          svgRef={svgRef}
          title="How each model voted"
          legend={zones ? [
            { label: `Allow recommended: up to ${Math.round(zones[0].to * 100)}%`, color: '#e8f5ec' },
            { label: `Human review: ${Math.round(zones[1].from * 100)}-${Math.round(zones[1].to * 100)}%`, color: '#fdf3e1' },
            { label: `Block recommended: ${Math.round(zones[2].from * 100)}% and above`, color: '#fbe9e7' },
          ] : []}
        />
      </div>
      <svg ref={svgRef} width={width} height={height} className="votes-chart__svg" />
      {hover && (
        <div className="chart-tooltip" style={{ left: hover.left, top: hover.top }} role="status">
          <strong>{hover.row.name}</strong>
          <span>{percent(hover.row.threat)} {harmful} probability</span>
          {hover.row.isEnsemble
            ? <span>Weighted average of the models above</span>
            : <span>Weight {Math.round((hover.row.weight ?? 0) * 100)}% · own vote: {hover.row.vote}</span>}
        </div>
      )}
      {zones && (
        <ul className="votes-chart__key" aria-label="What the background zones mean">
          <li className="votes-chart__key-item votes-chart__key-item--allowed">Allow recommended: up to {Math.round(zones[0].to * 100)}%</li>
          <li className="votes-chart__key-item votes-chart__key-item--review">Human review: {Math.round(zones[1].from * 100)}–{Math.round(zones[1].to * 100)}%</li>
          <li className="votes-chart__key-item votes-chart__key-item--blocked">Block recommended: {Math.round(zones[2].from * 100)}% and above</li>
        </ul>
      )}
      {zones && (
        <p className="votes-chart__note">
          The background shows what the system does with the {severalModels ? 'ensemble' : 'model'} score
          {severalModels ? ' when every model votes the same way.' : '.'}
          {severalModels && (splitAlwaysHeld
            ? ' If the models disagree, the scan is always held for review.'
            : ' If the models disagree, trust drops, so the scan is more likely to be held for review.')}
        </p>
      )}
      <div className="sr-only-wrap">
        <table>
          <caption>Model votes</caption>
          <thead><tr><th>Model</th><th>Weight</th><th>Vote</th><th>{harmful} probability</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <td>{row.name}</td>
                <td>{row.isEnsemble ? '—' : `${Math.round((row.weight ?? 0) * 100)}%`}</td>
                <td>{row.vote}</td>
                <td>{percent(row.threat)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
