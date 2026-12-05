import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  axisBottom,
  axisLeft,
  brushX,
  scaleLinear,
  scaleTime,
  select,
  symbol,
  symbolCircle,
  symbolDiamond,
  symbolTriangle,
} from 'd3';
import { fetchHistory } from '../../api/historyApi.js';
import Skeleton from '../Skeleton.jsx';
import { timelinePoint } from '../../lib/historyFormat.js';
import { readCache, writeCache } from '../../lib/pageCache.js';
import { useElementWidth } from '../../lib/useElementWidth.js';
import ChartDownload from './ChartDownload.jsx';
import './charts.css';
import './d3Charts.css';

const HEIGHT = 230;
const PAD = { top: 14, right: 16, bottom: 30, left: 44 };
const MAX_POINTS = 500; // the API's largest page
const HOUR = 3600 * 1000;

// What the system did: the same words and colours as the Decision box, plus a shape so the
// meaning never depends on colour alone (red and green look alike to many colour-blind users)
const DECISIONS = [
  { key: 'blocked', label: 'Block recommended', color: '#c0392b', shape: symbolTriangle },
  { key: 'review', label: 'Human review needed', color: '#c27a17', shape: symbolDiamond },
  { key: 'allowed', label: 'Allow recommended', color: '#2e7d46', shape: symbolCircle },
];
const BY_KEY = Object.fromEntries(DECISIONS.map((d) => [d.key, d]));

function clock(ms) {
  return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function Swatch({ decision }) {
  return (
    <svg width="14" height="14" viewBox="-7 -7 14 14" aria-hidden="true">
      <path d={symbol(decision.shape, 70)()} fill={decision.color} />
    </svg>
  );
}

// History risk timeline: every scan in the current filters as a point (time across, risk score up).
// Drag across it to show only that time range in the table below (linked views); double-click
// or "Clear" to show everything again. Click a point to open its Detection Report.
export default function RiskTimeline({ channel, search, hours, selection, onSelect, onOpenScan, refreshKey }) {
  const [wrapRef, width] = useElementWidth(900);
  const svgRef = useRef(null);
  const titleId = useId();
  const [hover, setHover] = useState(null);
  const requestKey = JSON.stringify({ channel, search, hours, refreshKey });
  // Coming back to History redraws the last points at once, then refreshes them (lib/pageCache.js)
  const [data, setData] = useState(() => {
    const cached = readCache(`timeline:${JSON.stringify({ channel, search, hours })}`);
    return cached ? { ...cached, key: requestKey } : { key: null, points: [], total: 0, fetchedAt: 0, error: null };
  });
  const loading = data.key !== requestKey;
  const firstLoad = loading && !data.fetchedAt; // nothing drawn yet: placeholders instead of zero counts

  useEffect(() => {
    const controller = new AbortController();
    const key = JSON.stringify({ channel, search, hours, refreshKey });
    fetchHistory({ channel, search, hours, limit: MAX_POINTS, signal: controller.signal })
      .then((page) => {
        const loaded = {
          points: (page.items ?? []).map(timelinePoint).filter(Boolean),
          total: page.total ?? 0,
          fetchedAt: Date.now(),
          error: null,
        };
        setData({ ...loaded, key });
        writeCache(`timeline:${JSON.stringify({ channel, search, hours })}`, loaded);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setData((current) => ({ ...current, key, error: err.message }));
      });
    return () => controller.abort();
  }, [channel, search, hours, refreshKey]);

  const { points, fetchedAt } = data;
  const counts = useMemo(() => Object.fromEntries(DECISIONS.map((d) => [d.key, points.filter((p) => p.decision === d.key).length])), [points]);
  // The x-axis is anchored to fetch time so cached and freshly loaded timelines use the same window.
  const innerWidth = Math.max(160, width - PAD.left - PAD.right);
  const innerHeight = HEIGHT - PAD.top - PAD.bottom;
  const scales = useMemo(() => {
    const end = fetchedAt || 0;
    return {
      x: scaleTime().domain([end - hours * HOUR, end]).range([0, innerWidth]),
      y: scaleLinear().domain([0, 100]).range([innerHeight, 0]),
    };
  }, [fetchedAt, hours, innerWidth, innerHeight]);

  // Draw axes, points and the brush
  useEffect(() => {
    const svg = select(svgRef.current);
    svg.selectAll('*').remove();
    if (!fetchedAt) return undefined;
    const { x, y } = scales;
    const chart = svg.append('g').attr('transform', `translate(${PAD.left},${PAD.top})`);

    chart.append('g').attr('class', 'timeline__grid')
      .call(axisLeft(y).tickValues([0, 25, 50, 75, 100]).tickSize(-innerWidth).tickFormat(''));
    chart.append('g').attr('class', 'timeline__axis')
      .call(axisLeft(y).tickValues([0, 50, 100]).tickSize(0).tickPadding(8));
    chart.append('g').attr('class', 'timeline__axis')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(axisBottom(x).ticks(innerWidth < 420 ? 4 : 8).tickSize(4).tickFormat((d) => clock(d)));
    chart.append('text').attr('class', 'timeline__ylabel')
      .attr('transform', 'rotate(-90)').attr('x', -innerHeight / 2).attr('y', -34)
      .attr('text-anchor', 'middle').text('Risk score');

    const inRange = (p) => !selection || (p.time >= selection[0] && p.time < selection[1]);
    chart.append('g').attr('class', 'timeline__points')
      .selectAll('path').data(points, (p) => p.id).join('path')
      .attr('class', (p) => `timeline__point${inRange(p) ? '' : ' timeline__point--dim'}`)
      .attr('transform', (p) => `translate(${x(p.time)},${y(p.risk)})`)
      .attr('d', (p) => symbol(BY_KEY[p.decision].shape, 64)())
      .attr('fill', (p) => BY_KEY[p.decision].color);

    // Nearest point to the pointer, within 14px, for the tooltip and for clicks
    const nearest = (event) => {
      const [mx, my] = [event.offsetX - PAD.left, event.offsetY - PAD.top];
      let best = null;
      let bestDistance = 14;
      for (const p of points) {
        const distance = Math.hypot(x(p.time) - mx, y(p.risk) - my);
        if (distance < bestDistance) { best = p; bestDistance = distance; }
      }
      return best;
    };

    const brush = brushX()
      .extent([[0, 0], [innerWidth, innerHeight]])
      .on('end', (event) => {
        if (!event.sourceEvent) return; // moved by code, not by the user
        if (event.selection) {
          const [a, b] = event.selection.map((px) => x.invert(px).getTime());
          if (b - a >= 60 * 1000) onSelect([Math.floor(a / 60000) * 60000, Math.ceil(b / 60000) * 60000]);
        } else {
          const hit = nearest(event.sourceEvent); // a plain click, not a drag
          if (hit) onOpenScan?.(hit.scan);
        }
      });
    const brushLayer = chart.append('g').attr('class', 'timeline__brush').call(brush);
    if (selection) brushLayer.call(brush.move, [x(selection[0]), x(selection[1])].map((v) => Math.max(0, Math.min(innerWidth, v))));
    brushLayer.select('.overlay')
      .on('pointermove.tip', (event) => {
        const hit = nearest(event);
        setHover(hit ? { p: hit, left: PAD.left + x(hit.time), top: PAD.top + y(hit.risk) } : null);
        brushLayer.select('.overlay').style('cursor', hit ? 'pointer' : 'crosshair');
      })
      .on('pointerleave.tip', () => setHover(null))
      .on('dblclick.clear', () => onSelect(null));

    return () => svg.selectAll('*').interrupt();
  }, [points, scales, selection, innerWidth, innerHeight, fetchedAt, onSelect, onOpenScan]);

  const legend = DECISIONS.map((d) => ({ label: `${d.label} (${counts[d.key] ?? 0})`, color: d.color }));
  const tipLeft = hover ? Math.min(Math.max(hover.left, 110), width - 110) : 0;

  return (
    <section className="timeline card" aria-labelledby={titleId}>
      <div className="timeline__head">
        <div>
          <h2 id={titleId} className="timeline__title">Risk timeline</h2>
          <p className="timeline__sub">
            Each mark is one scan. Drag across the chart to show only that time in the table; double-click to clear. Click a mark to open its report.
          </p>
        </div>
        <ChartDownload svgRef={svgRef} title={`Risk timeline, last ${hours} hours`} legend={legend} />
      </div>
      <ul className="timeline__legend" aria-label="What each mark means">
        {DECISIONS.map((d) => (
          <li key={d.key}>
            <Swatch decision={d} /> {d.label}{' '}
            {firstLoad
              ? <Skeleton width={18} height={14} inline />
              : <span className="timeline__count">{counts[d.key] ?? 0}</span>}
          </li>
        ))}
      </ul>
      {data.error && <p className="chart-empty" role="alert">Could not load the timeline: {data.error}</p>}
      {!data.error && !loading && points.length === 0 && (
        <p className="chart-empty">No scans with a risk score match these filters.</p>
      )}
      <div className="timeline__plot" ref={wrapRef} hidden={!points.length && !loading} aria-busy={firstLoad}>
        {firstLoad && <Skeleton height={HEIGHT} className="timeline__placeholder" />}
        <svg ref={svgRef} width={width} height={HEIGHT} className={`timeline__svg${fetchedAt ? ' fade-in' : ''}`} role="img"
          aria-label={firstLoad ? 'Risk timeline: loading scans' : `Risk timeline: ${points.length} scans; ${DECISIONS.map((d) => `${counts[d.key] ?? 0} ${d.label.toLowerCase()}`).join(', ')}. The table below lists the same scans.`} />
        {hover && (
          <div className="chart-tooltip" style={{ left: tipLeft, top: hover.top + 12 }} role="status">
            <strong>{clock(hover.p.time)} · risk {hover.p.risk}</strong>
            <span>{BY_KEY[hover.p.decision].label} · {hover.p.channel}</span>
            <span>Click to open the report</span>
          </div>
        )}
      </div>
      {data.total > points.length && !loading && (
        <p className="timeline__note">Showing the latest {points.length} of {data.total} scans.</p>
      )}
    </section>
  );
}
