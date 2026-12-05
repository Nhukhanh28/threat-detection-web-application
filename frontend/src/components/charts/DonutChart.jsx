import { useEffect, useMemo, useRef, useState } from 'react';
import { arc, interpolate, pie, select } from 'd3';
import { formatCount, withShares } from '../../dashboard/metrics.js';
import ChartDownload from './ChartDownload.jsx';
import './charts.css';

const SIZE = 200;
const OUTER = 93;
const INNER = 59;
const makeArc = arc().innerRadius(INNER).outerRadius(OUTER).cornerRadius(2);
const makePie = pie().sort(null).value((slice) => slice.count).padAngle(0.02);

// Chart 1 (D3): share of today's threats by category.
// Interactions: hover or focus a slice for its count; click a legend item to hide or show a
// category (shares are recalculated); click or press Enter on a slice to open those scans
// in Historical Reports (onSelect). Slices animate when the data or the filter changes.
export default function DonutChart({ slices, centerLabel = 'threats', emptyText = 'No threats detected today', onSelect }) {
  const svgRef = useRef(null);
  const previous = useRef(new Map()); // last drawn angles per category, for smooth transitions
  const [hidden, setHidden] = useState(() => new Set());
  const [activeLabel, setActiveLabel] = useState(null);

  const visibleSlices = useMemo(() => slices.filter((slice) => !hidden.has(slice.label)), [slices, hidden]);
  // Shares are recalculated only across visible categories, not across the original full list.
  const shares = useMemo(
    () => new Map(withShares(visibleSlices).map((slice) => [slice.label, slice.share])),
    [visibleSlices],
  );
  const total = visibleSlices.reduce((sum, slice) => sum + slice.count, 0);
  const active = visibleSlices.find((slice) => slice.label === activeLabel) ?? null;

  useEffect(() => {
    const layer = select(svgRef.current).select('g.donut__slices');
    const arcs = makePie(visibleSlices.filter((slice) => slice.count > 0));
    const paths = layer.selectAll('path.donut__slice').data(arcs, (d) => d.data.label)
      .join(
        (enter) => enter.append('path').attr('class', 'donut__slice').attr('tabindex', 0).attr('role', 'button'),
        (update) => update,
        (exit) => exit.remove(),
      )
      .attr('fill', (d) => d.data.color)
      .attr('aria-label', (d) => `${d.data.label}: ${d.data.count} threats.${onSelect ? ' Press Enter to see these scans.' : ''}`)
      .on('mouseenter focus', (event, d) => setActiveLabel(d.data.label))
      .on('mouseleave blur', () => setActiveLabel(null))
      .on('click', (event, d) => onSelect?.(d.data.label))
      .on('keydown', (event, d) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onSelect?.(d.data.label);
      });

    // Grow each slice from its last angles (or from zero) to the new ones
    paths.transition().duration(500).attrTween('d', (d) => {
      const start = previous.current.get(d.data.label) ?? { startAngle: d.startAngle, endAngle: d.startAngle };
      const step = interpolate(start, { startAngle: d.startAngle, endAngle: d.endAngle });
      return (t) => makeArc(step(t));
    });
    previous.current = new Map(arcs.map((d) => [d.data.label, { startAngle: d.startAngle, endAngle: d.endAngle }]));
  }, [visibleSlices, onSelect]);

  // Highlight the active slice with CSS classes, so it never fights the arc transition
  useEffect(() => {
    select(svgRef.current).selectAll('path.donut__slice')
      .classed('donut__slice--active', (d) => d.data.label === activeLabel)
      .classed('donut__slice--dim', (d) => activeLabel !== null && d.data.label !== activeLabel);
  }, [activeLabel, visibleSlices]);

  function toggle(label) {
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
    setActiveLabel(null);
  }

  const allHidden = slices.length > 0 && visibleSlices.length === 0;
  const summary = total
    ? visibleSlices.map((slice) => `${slice.label} ${slice.count} (${shares.get(slice.label)}%)`).join(', ')
    : emptyText;

  return (
    <div className="donut">
      <svg className="donut__svg" viewBox={`0 0 ${SIZE} ${SIZE}`} ref={svgRef} aria-label={`Threat distribution: ${summary}`}>
        <g transform={`translate(${SIZE / 2},${SIZE / 2})`}>
          <circle r={(OUTER + INNER) / 2} fill="none" stroke="#e7edf2" strokeWidth={OUTER - INNER} />
          <g className="donut__slices" />
          <text y="-2" textAnchor="middle" className="donut__value">
            {formatCount(active ? active.count : total)}
          </text>
          <text y="22" textAnchor="middle" className="donut__label">
            {active ? `${active.label} · ${shares.get(active.label)}%` : centerLabel}
          </text>
        </g>
      </svg>

      <div className="donut__side">
        <ul className="donut__legend" aria-label="Show or hide categories">
          {slices.map((slice) => {
            const isHidden = hidden.has(slice.label);
            return (
              <li key={slice.label}>
                <button
                  type="button"
                  className={[
                    'donut__legend-item',
                    activeLabel === slice.label ? 'donut__legend-item--active' : '',
                    isHidden ? 'donut__legend-item--off' : '',
                  ].join(' ').trim()}
                  aria-pressed={!isHidden}
                  onClick={() => toggle(slice.label)}
                  onMouseEnter={() => !isHidden && setActiveLabel(slice.label)}
                  onMouseLeave={() => setActiveLabel(null)}
                  aria-label={`${slice.label}: ${slice.count} threats. ${isHidden ? 'Hidden, click to show' : 'Shown, click to hide'}`}
                >
                  <span className="donut__swatch" style={{ background: slice.color }} aria-hidden="true" />
                  <span className="donut__name">{slice.label}</span>
                  <span className="donut__share">{isHidden ? 'hidden' : total ? `${shares.get(slice.label)}%` : '-'}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="donut__hint">
          Click a category to hide it{onSelect ? '; click a slice to see those scans' : ''}.
        </p>
        <ChartDownload
          svgRef={svgRef}
          title="Threat distribution, today"
          legend={visibleSlices.map((slice) => ({ label: `${slice.label} ${slice.count} (${shares.get(slice.label)}%)`, color: slice.color }))}
        />
      </div>
      {!total && <p className="chart-empty">{allHidden ? 'All categories are hidden.' : emptyText}</p>}
    </div>
  );
}
