import './charts.css';

function percentage(value) {
  if (!Number.isFinite(value)) return null;
  return Math.max(0, Math.min(100, value));
}

function riskLabel(value, tone) {
  if (value == null) return 'Risk data unavailable';
  if (tone === 'review') return 'Review needed';
  return tone === 'safe' ? 'Low risk' : 'High risk';
}

export default function RiskGauge({ score, tone }) {
  const pct = percentage(score);
  const gaugeTone = pct == null ? 'unavailable' : tone;
  const ariaLabel = pct == null
    ? 'Risk data unavailable'
    : `Risk score ${Math.round(pct)} out of 100, ${riskLabel(pct, tone)}`;

  return (
    <figure className={`risk-gauge risk-gauge--${gaugeTone}`} role="img" aria-label={ariaLabel}>
      <svg viewBox="0 0 220 118" aria-hidden="true">
        <path className="risk-gauge__track" d="M20 110 A90 90 0 0 1 200 110" pathLength="100" />
        {pct != null && (
          <path
            className="risk-gauge__value"
            d="M20 110 A90 90 0 0 1 200 110"
            pathLength="100"
            strokeDasharray={`${pct} 100`}
          />
        )}
      </svg>
      <strong className="risk-gauge__number">{pct == null ? '—' : `${Math.round(pct)}%`}</strong>
      <span className="risk-gauge__label">{riskLabel(pct, tone)}</span>
      <div className="risk-gauge__range" aria-hidden="true">
        <span>0</span>
        <span>100</span>
      </div>
    </figure>
  );
}
