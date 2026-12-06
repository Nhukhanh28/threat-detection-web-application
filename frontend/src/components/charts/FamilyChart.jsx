import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { axisBottom, scaleBand, scaleLinear, select } from 'd3';
import { useElementWidth } from '../../lib/useElementWidth.js';
import { familyRows } from '../../lib/fileResult.js';
import ChartDownload from './ChartDownload.jsx';
import './charts.css';
import './d3Charts.css';

const ROW_HEIGHT = 32;
const MARGIN = { top: 8, right: 58, bottom: 28, left: 130 };
const TOP_COUNT = 3;

function percent(value) {
  return `${(value * 100).toFixed(1)}%`;
}

// Android malware family probabilities as a ranked D3 bar chart. The predicted family is
// highlighted; the toggle filters between the top 3 families and all of them.
export default function FamilyChart({ probabilities, predicted }) {
  const [wrapRef, width] = useElementWidth(480);
  const svgRef = useRef(null);
  const animatedRows = useRef(null); // bars grow only for new data, not when the width changes
  const [showAll, setShowAll] = useState(false);
  const [hover, setHover] = useState(null);
  const titleId = useId();
  const allRows = useMemo(() => familyRows(probabilities), [probabilities]);
  // Keep the default compact while allowing users to inspect every returned probability.
  const rows = useMemo(() => (showAll ? allRows : allRows.slice(0, TOP_COUNT)), [allRows, showAll]);
  const height = MARGIN.top + rows.length * ROW_HEIGHT + MARGIN.bottom;

  useEffect(() => {
    const svg = select(svgRef.current);
    svg.selectAll('*').remove();
    if (!rows.length) return undefined;

    const innerWidth = Math.max(100, width - MARGIN.left - MARGIN.right);
    const innerHeight = rows.length * ROW_HEIGHT;
    const x = scaleLinear().domain([0, 1]).range([0, innerWidth]);
    const y = scaleBand().domain(rows.map((row) => row.key)).range([0, innerHeight]).padding(0.3);
    const chart = svg.append('g').attr('transform', `translate(${MARGIN.left},${MARGIN.top})`);
    const animate = animatedRows.current !== rows;
    animatedRows.current = rows;

    chart.append('g')
      .attr('class', 'family-chart__axis')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(axisBottom(x).ticks(innerWidth < 220 ? 2 : 4).tickFormat((value) => `${Math.round(value * 100)}%`));

    const bars = chart.selectAll('rect.family-chart__bar').data(rows, (row) => row.key).join('rect')
      .attr('class', (row) => `family-chart__bar${row.key === predicted ? ' family-chart__bar--predicted' : ''}`)
      .attr('x', 0).attr('y', (row) => y(row.key))
      .attr('height', y.bandwidth()).attr('rx', 4);
    (animate ? bars.attr('width', 0).transition().duration(450) : bars)
      .attr('width', (row) => Math.max(2, x(row.value))); // a 0% family still shows a sliver

    chart.selectAll('text.family-chart__name').data(rows).join('text')
      .attr('class', (row) => `family-chart__name${row.key === predicted ? ' family-chart__name--predicted' : ''}`)
      .attr('x', -10).attr('y', (row) => y(row.key) + y.bandwidth() / 2)
      .attr('dy', '0.35em').attr('text-anchor', 'end')
      .text((row) => row.name);

    chart.selectAll('text.family-chart__value').data(rows).join('text')
      .attr('class', 'family-chart__value')
      .attr('x', (row) => x(row.value) + 6).attr('y', (row) => y(row.key) + y.bandwidth() / 2)
      .attr('dy', '0.35em')
      .text((row) => percent(row.value));

    chart.selectAll('rect.family-chart__hit').data(rows).join('rect')
      .attr('class', 'family-chart__hit')
      .attr('x', -MARGIN.left).attr('y', (row) => y(row.key) - 3)
      .attr('width', innerWidth + MARGIN.left + MARGIN.right).attr('height', y.bandwidth() + 6)
      .attr('tabindex', 0)
      .attr('aria-label', (row) => `${row.name}: ${percent(row.value)}`)
      .on('mouseenter focus', (event, row) => setHover({
        row,
        left: Math.min(MARGIN.left + x(row.value), width - 190), // keep the tooltip inside the panel
        top: MARGIN.top + y(row.key) + y.bandwidth() + 6,
      }))
      .on('mouseleave blur', () => setHover(null));

    return () => svg.selectAll('*').interrupt();
  }, [rows, width, predicted]);

  if (!allRows.length) return null;

  return (
    <figure className="family-chart" ref={wrapRef} aria-labelledby={titleId} onPointerLeave={() => setHover(null)}>
      <figcaption id={titleId} className="family-chart__head">
        <span>Probability of each malware family</span>
        <span className="family-chart__actions">
          {allRows.length > TOP_COUNT && (
            <button type="button" className="btn-quiet" onClick={() => setShowAll((value) => !value)} aria-pressed={showAll}>
              {showAll ? `Top ${TOP_COUNT} only` : `Show all ${allRows.length}`}
            </button>
          )}
          <ChartDownload svgRef={svgRef} title="Malware family probabilities" />
        </span>
      </figcaption>
      <svg ref={svgRef} width={width} height={height} className="family-chart__svg" />
      {hover && (
        <div className="chart-tooltip" style={{ left: hover.left, top: hover.top }} role="status">
          <strong>{hover.row.name}</strong>
          <span>{percent(hover.row.value)} probability{hover.row.key === predicted ? ' · predicted family' : ''}</span>
        </div>
      )}
      <div className="sr-only-wrap">
        <table>
          <caption>Malware family probabilities</caption>
          <tbody>
            {allRows.map((row) => <tr key={row.key}><td>{row.name}</td><td>{percent(row.value)}</td></tr>)}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
