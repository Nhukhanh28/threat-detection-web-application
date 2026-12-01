import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { axisBottom, scaleBand, scaleLinear, select } from 'd3';
import { useElementWidth } from '../../lib/useElementWidth.js';
import { decisionThreshold, voteRows } from '../../lib/fileResult.js';
import './charts.css';
import './d3Charts.css';

const ROW_HEIGHT = 40;
const MARGIN = { top: 26, right: 52, bottom: 30, left: 128 };

function percent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

// Model votes: each ensemble member's threat probability as a D3 bar chart, with the
// weighted ensemble bar and the decision line the verdict is based on. Hover or focus a
// row for its weight and vote (the Week 11 D3 pattern: select, bind data, scales, axis).
export default function ModelVotesChart({ result }) {
  const [wrapRef, width] = useElementWidth(560);
  const svgRef = useRef(null);
  const animatedRows = useRef(null); // bars grow only for new data, not when the width changes
  const [hover, setHover] = useState(null);
  const titleId = useId();
  const rows = useMemo(() => voteRows(result), [result]);
  const threshold = decisionThreshold(result?.channel);
  const harmful = result?.channel === 'email' ? 'phishing' : result?.channel === 'sms' ? 'spam' : 'malware';
  const height = MARGIN.top + rows.length * ROW_HEIGHT + MARGIN.bottom;

  useEffect(() => {
    const svg = select(svgRef.current);
    svg.selectAll('*').remove(); // redraw from scratch when the data or width changes
    if (!rows.length) return undefined;

    const innerWidth = Math.max(120, width - MARGIN.left - MARGIN.right);
    const innerHeight = rows.length * ROW_HEIGHT;
    const x = scaleLinear().domain([0, 1]).range([0, innerWidth]);
    const y = scaleBand().domain(rows.map((row) => row.key)).range([0, innerHeight]).padding(0.3);
    const chart = svg.append('g').attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);
    const animate = animatedRows.current !== rows;
    animatedRows.current = rows;

    chart.append('g')
      .attr('class', 'votes-chart__axis')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(axisBottom(x).ticks(innerWidth < 260 ? 2 : 5).tickFormat((value) => `${Math.round(value * 100)}%`));

    chart.selectAll('rect.votes-chart__track').data(rows).join('rect')
      .attr('class', 'votes-chart__track')
      .attr('x', 0).attr('y', (row) => y(row.key))
      .attr('width', innerWidth).attr('height', y.bandwidth()).attr('rx', 4);

    // Bars coloured by which side of the decision line they fall; they grow from 0 for new data
    const bars = chart.selectAll('rect.votes-chart__bar').data(rows).join('rect')
      .attr('class', (row) => [
        'votes-chart__bar',
        `votes-chart__bar--${row.threat >= threshold ? 'threat' : 'safe'}`,
        row.isEnsemble ? 'votes-chart__bar--ensemble' : '',
      ].join(' ').trim())
      .attr('x', 0).attr('y', (row) => y(row.key))
      .attr('height', y.bandwidth()).attr('rx', 4);
    (animate ? bars.attr('width', 0).transition().duration(500) : bars)
      .attr('width', (row) => x(row.threat));

    chart.selectAll('text.votes-chart__value').data(rows).join('text')
      .attr('class', 'votes-chart__value')
      .attr('x', (row) => x(row.threat) + 6)
      .attr('y', (row) => y(row.key) + y.bandwidth() / 2)
      .attr('dy', '0.35em')
      .text((row) => percent(row.threat));

    const labels = chart.selectAll('g.votes-chart__label').data(rows).join('g')
      .attr('class', 'votes-chart__label')
      .attr('transform', (row) => `translate(-12,${y(row.key) + y.bandwidth() / 2})`);
    labels.append('text').attr('class', 'votes-chart__name').attr('dy', '-0.1em').text((row) => row.name);
    labels.append('text').attr('class', 'votes-chart__weight').attr('dy', '1.05em')
      .text((row) => (row.isEnsemble ? 'decides the verdict' : `${Math.round((row.weight ?? 0) * 100)}% weight`));

    // Decision line: at or above it the ensemble calls the input harmful
    const line = chart.append('g').attr('transform', `translate(${x(threshold)},0)`);
    line.append('line').attr('class', 'votes-chart__threshold').attr('y1', -8).attr('y2', innerHeight);
    line.append('text').attr('class', 'votes-chart__threshold-label').attr('y', -12).attr('text-anchor', 'middle')
      .text(`${harmful} at ${Math.round(threshold * 100)}%`);

    // Invisible full-width rows give a large, keyboard-focusable target for the tooltip
    chart.selectAll('rect.votes-chart__hit').data(rows).join('rect')
      .attr('class', 'votes-chart__hit')
      .attr('x', -MARGIN.left).attr('y', (row) => y(row.key) - 4)
      .attr('width', innerWidth + MARGIN.left + MARGIN.right).attr('height', y.bandwidth() + 8)
      .attr('tabindex', 0)
      .attr('aria-label', (row) => `${row.name}: ${percent(row.threat)} ${harmful} probability`)
      .on('mouseenter focus', (event, row) => setHover({
        row,
        left: Math.min(MARGIN.left + x(row.threat), width - 190), // keep the tooltip inside the panel
        top: MARGIN.top + y(row.key) + y.bandwidth() + 8,
      }))
      .on('mouseleave blur', () => setHover(null));

    return () => svg.selectAll('*').interrupt();
  }, [rows, width, threshold, harmful]);

  if (!rows.length) return <p className="chart-empty">No model votes were returned for this scan.</p>;

  return (
    <figure className="votes-chart" ref={wrapRef} aria-labelledby={titleId}>
      <figcaption id={titleId} className="visually-hidden">
        Threat probability from each model, with the decision line at {Math.round(threshold * 100)}%
      </figcaption>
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
      <table className="visually-hidden">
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
    </figure>
  );
}
