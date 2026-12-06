import './charts.css';

function percentage(value) {
  if (!Number.isFinite(value)) return null;
  // Clamp backend values to the gauge scale so malformed scores cannot break the SVG.
  return Math.max(0, Math.min(100, value));
}

function riskLabel(value) {
  if (value == null) return 'Risk data unavailable';
  // These thresholds define the low, moderate, and high risk bands displayed by the gauge.
  if (value >= 70) return 'High risk';
  if (value >= 40) return 'Moderate risk';
  return 'Low risk';
}

export default function RiskGauge({ score, tone }) {
  const pct = percentage(score);
  const gaugeTone = pct == null ? 'unavailable' : tone;
  const ariaLabel = pct == null
    ? 'Risk data unavailable'
    : `Risk ${pct.toFixed(1)} percent, ${riskLabel(pct).toLowerCase()}`;

  return (
    <figure
      className={`risk-gauge risk-gauge--${gaugeTone}`}
      role="img"
      aria-label={ariaLabel}
    >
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
      <strong className="risk-gauge__number">{pct == null ? '—' : riskLabel(pct).replace(' risk', '')}</strong>
      <span className="risk-gauge__label">{pct == null ? 'Risk data unavailable' : 'risk band'}</span>
      <div className="risk-gauge__range" aria-hidden="true">
        <span>0</span>
        <span>100</span>
      </div>
    </figure>
  );
}
