import { useState } from 'react';
import { formatCount, withShares } from '../../dashboard/metrics.js';
import './charts.css';

const SIZE = 200;
const RADIUS = 76;
const STROKE = 34;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// Chart 1: share of today's threats by category. Hover or focus a slice or legend row to read it.
export default function DonutChart({ slices, centerLabel = 'threats', emptyText = 'No threats detected today' }) {
  const [activeIndex, setActiveIndex] = useState(null);
  const data = withShares(slices);
  const total = data.reduce((sum, s) => sum + s.count, 0);
  const active = activeIndex === null ? null : data[activeIndex];

  let offset = 0;
  const arcs = data.map((slice, index) => {
    const length = total ? (slice.count / total) * CIRCUMFERENCE : 0;
    const gap = length > 4 ? 2 : 0; // thin white gap between slices
    const arc = { slice, index, dash: `${Math.max(length - gap, 0)} ${CIRCUMFERENCE}`, offset: -offset };
    offset += length;
    return arc;
  });

  const summary = total
    ? data.map((s) => `${s.label} ${s.count} (${s.share}%)`).join(', ')
    : emptyText;

  return (
    <div className="donut">
      <svg
        className="donut__svg"
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label={`Threat distribution: ${summary}`}
      >
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="#e7edf2" strokeWidth={STROKE} />
        {total > 0 &&
          arcs.map(({ slice, index, dash, offset: dashOffset }) => (
            <circle
              key={slice.label}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke={slice.color}
              strokeWidth={activeIndex === index ? STROKE + 8 : STROKE}
              strokeDasharray={dash}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
              opacity={activeIndex === null || activeIndex === index ? 1 : 0.35}
              className="donut__slice"
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
            />
          ))}
        <text x="50%" y="48%" textAnchor="middle" className="donut__value">
          {formatCount(active ? active.count : total)}
        </text>
        <text x="50%" y="62%" textAnchor="middle" className="donut__label">
          {active ? active.label : centerLabel}
        </text>
      </svg>

      <ul className="donut__legend">
        {data.map((slice, index) => (
          <li key={slice.label}>
            <button
              type="button"
              className={`donut__legend-item${activeIndex === index ? ' donut__legend-item--active' : ''}`}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
              onFocus={() => setActiveIndex(index)}
              onBlur={() => setActiveIndex(null)}
              aria-label={`${slice.label}: ${slice.count} threats, ${slice.share} percent`}
            >
              <span className="donut__swatch" style={{ background: slice.color }} aria-hidden="true" />
              <span className="donut__name">{slice.label}</span>
              <span className="donut__share">{total ? `${slice.share}%` : '-'}</span>
            </button>
          </li>
        ))}
      </ul>
      {!total && <p className="chart-empty">{emptyText}</p>}
    </div>
  );
}
