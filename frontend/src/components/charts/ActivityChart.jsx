import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  area,
  axisBottom,
  axisLeft,
  bisector,
  brushX,
  curveMonotoneX,
  line,
  pointer,
  scaleLinear,
  scaleTime,
  select,
  timeFormat,
} from 'd3';
import { formatCount, niceAxis } from '../../dashboard/metrics.js';
import { useElementWidth } from '../../lib/useElementWidth.js';
import ChartDownload from './ChartDownload.jsx';
import './charts.css';

const HEIGHT = 240;
const PAD = { top: 12, right: 16, bottom: 30, left: 44 };
const HOUR = 3600000;
const SERIES = [
  { key: 'scans', label: 'Scans', color: 'var(--chart-scans)' },
  { key: 'threats', label: 'Threats', color: 'var(--chart-threats)' },
];
const hourLabel = timeFormat('%H:%M');
const plural = (n, word) => `${formatCount(n)} ${word}${n === 1 ? '' : 's'}`;
const findHour = bisector((bucket) => bucket.time).center;

// Chart 2 (D3): scans and threats per hour over the last 24 hours, in the user's local time.
// Interactions: hover or arrow keys for one hour, drag across the chart to zoom into a time
// range, and the legend buttons hide or show each line. New data animates in (real-time).
export default function ActivityChart({ buckets }) {
  const [wrapRef, width] = useElementWidth(640);
  const svgRef = useRef(null);
  const drawnData = useRef(null); // lines animate only for new data, not for zoom or resize
  const [visible, setVisible] = useState({ scans: true, threats: true });
  const [zoom, setZoom] = useState(null); // [startMs, endMs] while zoomed in
  const [active, setActive] = useState(null); // index of the hour being read
  const titleId = useId();
  const gradientId = titleId.replace(/[^a-zA-Z0-9-]/g, ''); // useId has ':' which url(#…) dislikes

  const data = useMemo(
    () => (buckets ?? []).map((bucket) => ({ ...bucket, time: new Date(bucket.start).getTime() })),
    [buckets],
  );
  // Zoom is local UI state: retain at least two points or fall back to the full 24-hour view.
  const shown = useMemo(() => {
    if (!zoom) return data;
    const inRange = data.filter((d) => d.time >= zoom[0] && d.time <= zoom[1]);
    return inRange.length >= 2 ? inRange : data; // a stale zoom (data moved on) falls back to all
  }, [data, zoom]);
  const isZoomed = shown !== data;

  const innerWidth = Math.max(width - PAD.left - PAD.right, 10);
  const innerHeight = HEIGHT - PAD.top - PAD.bottom;
  const scales = useMemo(() => {
    const visibleMax = Math.max(0, ...shown.flatMap((d) => SERIES.filter((s) => visible[s.key]).map((s) => d[s.key])));
    const axis = niceAxis(visibleMax); // tidy whole-number gridlines (same helper as before)
    return {
      axis,
      x: scaleTime()
        .domain(shown.length > 1 ? [shown[0].time, shown.at(-1).time] : [0, HOUR]) // no data yet: placeholder range
        .range([0, innerWidth]),
      y: scaleLinear().domain([0, axis.max]).range([innerHeight, 0]),
    };
  }, [shown, visible, innerWidth, innerHeight]);

  // Draw axes, areas, lines and the brush with D3
  useEffect(() => {
    const svg = select(svgRef.current);
    const { axis, x, y } = scales;
    const animate = drawnData.current !== data;
    drawnData.current = data;

    let chart = svg.select('g.activity__chart');
    if (chart.empty()) {
      chart = svg.append('g').attr('class', 'activity__chart');
      chart.append('g').attr('class', 'activity__grid-layer');
      chart.append('g').attr('class', 'activity__x-axis');
      chart.append('g').attr('class', 'activity__y-axis');
      chart.append('g').attr('class', 'activity__series');
      chart.append('g').attr('class', 'activity__focus');
      chart.append('g').attr('class', 'activity__brush');
    }
    chart.attr('transform', `translate(${PAD.left},${PAD.top})`);

    chart.select('.activity__grid-layer').selectAll('line').data(axis.ticks).join('line')
      .attr('class', 'activity__grid')
      .attr('x1', 0).attr('x2', innerWidth)
      .attr('y1', (tick) => y(tick)).attr('y2', (tick) => y(tick));
    chart.select('.activity__y-axis')
      .call(axisLeft(y).tickValues(axis.ticks).tickFormat(formatCount).tickSize(0).tickPadding(8))
      .call((g) => g.select('.domain').remove());
    chart.select('.activity__x-axis')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(axisBottom(x).ticks(width < 520 ? 4 : 6).tickFormat(hourLabel).tickSize(0).tickPadding(10))
      .call((g) => g.select('.domain').remove());

    const series = chart.select('.activity__series').selectAll('g.activity__layer')
      .data(SERIES.filter((s) => visible[s.key]), (s) => s.key)
      .join((enter) => {
        const g = enter.append('g').attr('class', 'activity__layer');
        g.append('path').attr('class', 'activity__area');
        g.append('path').attr('class', 'activity__line');
        return g;
      });
    series.each(function drawLayer(s) {
      const layer = select(this);
      const makeLine = line().curve(curveMonotoneX).x((d) => x(d.time)).y((d) => y(d[s.key]));
      const makeArea = area().curve(curveMonotoneX).x((d) => x(d.time)).y0(innerHeight).y1((d) => y(d[s.key]));
      const areaPath = layer.select('.activity__area').attr('fill', `url(#${gradientId}-${s.key})`);
      const linePath = layer.select('.activity__line').attr('stroke', s.color);
      (animate ? areaPath.transition().duration(600) : areaPath).attr('d', makeArea(shown));
      (animate ? linePath.transition().duration(600) : linePath).attr('d', makeLine(shown));
    });

    // Drag across the chart to zoom into that time range (whole hours, at least 2 hours)
    const brush = brushX()
      .extent([[0, 0], [innerWidth, innerHeight]])
      .on('end', (event) => {
        if (!event.selection) return;
        const [from, to] = event.selection.map((px) => Math.round(x.invert(px).getTime() / HOUR) * HOUR);
        chart.select('.activity__brush').call(brush.move, null); // clear the grey selection box
        if (to - from >= 2 * HOUR) setZoom([from, to]);
      });
    chart.select('.activity__brush').call(brush);
    chart.select('.activity__brush .overlay')
      .on('pointermove.read', (event) => {
        const [px] = pointer(event, chart.node()); // position inside the plot area
        setActive(findHour(shown, x.invert(px).getTime()));
      })
      .on('pointerleave.read', () => setActive(null))
      .on('dblclick.reset', () => setZoom(null));
  }, [scales, shown, data, visible, innerWidth, innerHeight, width, gradientId]);

  // Guide line and dots for the hour being read
  useEffect(() => {
    const focus = select(svgRef.current).select('.activity__focus');
    const point = active === null ? null : shown[active];
    focus.selectAll('*').remove();
    if (!point) return;
    const { x, y } = scales;
    focus.append('line').attr('class', 'activity__guide')
      .attr('x1', x(point.time)).attr('x2', x(point.time)).attr('y1', 0).attr('y2', innerHeight);
    focus.selectAll('circle').data(SERIES.filter((s) => visible[s.key])).join('circle')
      .attr('cx', x(point.time)).attr('cy', (s) => y(point[s.key])).attr('r', 5)
      .attr('fill', (s) => s.color).attr('stroke', '#fff').attr('stroke-width', 2);
  }, [active, shown, scales, visible, innerHeight]);

  function onKeyDown(event) {
    if (!shown.length) return;
    if (event.key === 'ArrowRight') setActive((i) => Math.min(shown.length - 1, (i ?? -1) + 1));
    else if (event.key === 'ArrowLeft') setActive((i) => Math.max(0, (i ?? shown.length) - 1));
    else if (event.key === 'Escape') { setActive(null); setZoom(null); } else return;
    event.preventDefault();
  }

  const toggle = (key) => setVisible((current) => {
    const next = { ...current, [key]: !current[key] };
    return next.scans || next.threats ? next : current; // keep at least one line visible
  });

  const totalScans = data.reduce((sum, d) => sum + d.scans, 0);
  const totalThreats = data.reduce((sum, d) => sum + d.threats, 0);
  const point = active === null ? null : shown[active];
  const tooltipLeft = point ? Math.min(Math.max(PAD.left + scales.x(point.time), 90), width - 90) : 0;

  return (
    <div className="activity" ref={wrapRef}>
      <div className="activity__toolbar">
        <div className="chart-legend" role="group" aria-label="Show or hide lines">
          {SERIES.map((s) => (
            <button
              key={s.key}
              type="button"
              className={`chart-legend__toggle${visible[s.key] ? '' : ' chart-legend__toggle--off'}`}
              aria-pressed={visible[s.key]}
              onClick={() => toggle(s.key)}
            >
              <i style={{ background: s.color }} />{s.label}
            </button>
          ))}
        </div>
        {isZoomed ? (
          <button type="button" className="btn-quiet" onClick={() => setZoom(null)}>
            Reset zoom ({hourLabel(shown[0].time)}–{hourLabel(shown.at(-1).time)})
          </button>
        ) : (
          <span className="activity__hint">Drag across the chart to zoom</span>
        )}
        <ChartDownload
          svgRef={svgRef}
          title="Scan activity, last 24 hours"
          legend={SERIES.filter((s) => visible[s.key]).map((s) => ({ label: s.label, color: s.color }))}
        />
      </div>
      <div className="activity__plot">
        <svg
          ref={svgRef}
          width={width}
          height={HEIGHT}
          role="img"
          tabIndex={0}
          aria-labelledby={titleId}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          className="activity__svg"
        >
          <title id={titleId}>
            {`Scan activity over the last 24 hours: ${totalScans} scans, ${totalThreats} threats. Use the left and right arrow keys to read each hour, Escape to reset the zoom.`}
          </title>
          <defs>
            {SERIES.map((s) => (
              <linearGradient key={s.key} id={`${gradientId}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity={s.key === 'scans' ? 0.28 : 0.22} />
                <stop offset="100%" stopColor={s.color} stopOpacity="0.02" />
              </linearGradient>
            ))}
          </defs>
        </svg>
        {point && (
          <div className="chart-tooltip" style={{ left: tooltipLeft, top: 4 }} role="status">
            <strong>{hourLabel(point.time)} to {hourLabel(point.time + HOUR)}</strong>
            {visible.scans && <span>{plural(point.scans, 'scan')}</span>}
            {visible.threats && <span>{plural(point.threats, 'threat')}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
