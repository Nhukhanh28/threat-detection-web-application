import { useState } from 'react';
import { formatCount, niceAxis, smoothPath } from '../../dashboard/metrics.js';
import { useElementWidth } from '../../lib/useElementWidth.js';
import './charts.css';

const HEIGHT = 240;
const PAD = { top: 12, right: 16, bottom: 30, left: 44 };

function hourLabel(iso) {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

// Chart 2: scans and threats per hour over the last 24 hours, in the user's local time.
// Hover, or focus the chart and use the arrow keys, to read one hour.
export default function ActivityChart({ buckets }) {
  const [ref, width] = useElementWidth(640);
  const [active, setActive] = useState(null);
  const data = buckets ?? [];

  const innerW = Math.max(width - PAD.left - PAD.right, 10);
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const axis = niceAxis(Math.max(0, ...data.map((b) => b.scans)));
  const x = (i) => PAD.left + (data.length > 1 ? (i / (data.length - 1)) * innerW : innerW / 2);
  const y = (v) => PAD.top + innerH - (v / axis.max) * innerH;

  const scanPoints = data.map((b, i) => [x(i), y(b.scans)]);
  const threatPoints = data.map((b, i) => [x(i), y(b.threats)]);
  const baseline = PAD.top + innerH;
  const area = (points) =>
    points.length ? `${smoothPath(points)} L${points.at(-1)[0]},${baseline} L${points[0][0]},${baseline} Z` : '';

  function indexFromPointer(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left - PAD.left) / innerW;
    return Math.min(data.length - 1, Math.max(0, Math.round(ratio * (data.length - 1))));
  }

  function onKeyDown(event) {
    if (!data.length) return;
    if (event.key === 'ArrowRight') setActive((i) => Math.min(data.length - 1, (i ?? -1) + 1));
    else if (event.key === 'ArrowLeft') setActive((i) => Math.max(0, (i ?? data.length) - 1));
    else if (event.key === 'Escape') setActive(null);
    else return;
    event.preventDefault();
  }

  const labelEvery = width < 520 ? 6 : 4;
  const lastLabelled = Math.floor((data.length - 1) / labelEvery) * labelEvery;
  const showLabel = (i) =>
    i % labelEvery === 0 || (i === data.length - 1 && i - lastLabelled >= labelEvery / 2);

  const totalScans = data.reduce((s, b) => s + b.scans, 0);
  const totalThreats = data.reduce((s, b) => s + b.threats, 0);
  const point = active === null ? null : data[active];
  const tooltipLeft = active === null ? 0 : Math.min(Math.max(x(active), 90), width - 90);

  return (
    <div className="activity" ref={ref}>
      <div className="chart-legend" aria-hidden="true">
        <span><i style={{ background: 'var(--chart-scans)' }} />Scans</span>
        <span><i style={{ background: 'var(--chart-threats)' }} />Threats</span>
      </div>
      <div className="activity__plot">
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          tabIndex={0}
          aria-label={`Scan activity over the last 24 hours: ${totalScans} scans, ${totalThreats} threats. Use the left and right arrow keys to read each hour.`}
          onMouseMove={(e) => data.length && setActive(indexFromPointer(e))}
          onMouseLeave={() => setActive(null)}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          className="activity__svg"
        >
          <defs>
            <linearGradient id="scansFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-scans)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--chart-scans)" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="threatsFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-threats)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--chart-threats)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {axis.ticks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} className="activity__grid" />
              <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="activity__tick">
                {formatCount(tick)}
              </text>
            </g>
          ))}
          {data.map((b, i) =>
            showLabel(i) ? (
              <text key={b.start} x={x(i)} y={HEIGHT - 8} textAnchor="middle" className="activity__tick">
                {hourLabel(b.start)}
              </text>
            ) : null,
          )}

          <path d={area(scanPoints)} fill="url(#scansFill)" />
          <path d={area(threatPoints)} fill="url(#threatsFill)" />
          <path d={smoothPath(scanPoints)} className="activity__line" stroke="var(--chart-scans)" />
          <path d={smoothPath(threatPoints)} className="activity__line" stroke="var(--chart-threats)" />

          {point && (
            <g>
              <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={baseline} className="activity__guide" />
              <circle cx={x(active)} cy={y(point.scans)} r="5" fill="var(--chart-scans)" stroke="#fff" strokeWidth="2" />
              <circle cx={x(active)} cy={y(point.threats)} r="5" fill="var(--chart-threats)" stroke="#fff" strokeWidth="2" />
            </g>
          )}
        </svg>
        {point && (
          <div className="chart-tooltip" style={{ left: tooltipLeft, top: 4 }} role="status">
            <strong>
              {hourLabel(point.start)} to {hourLabel(new Date(new Date(point.start).getTime() + 3600000).toISOString())}
            </strong>
            <span>{formatCount(point.scans)} scans</span>
            <span>{formatCount(point.threats)} threats</span>
          </div>
        )}
      </div>
    </div>
  );
}
