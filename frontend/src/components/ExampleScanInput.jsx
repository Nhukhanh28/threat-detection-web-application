import { SCAN_EXAMPLES } from './scanExamples.js';

export default function ExampleScanInput({ onSelect }) {
  return (
    <section className="example-card" aria-labelledby="example-scan-title">
      <h2 id="example-scan-title">Example scan input</h2>
      <div className="example-list">
        {Object.entries(SCAN_EXAMPLES).map(([channel, example]) => (
          <button
            className="example-item"
            type="button"
            key={channel}
            onClick={() => onSelect(channel)}
            aria-label={`Load ${example.label} example into the form`}
          >
            <span className="example-item__type" aria-hidden="true">
              {channel === 'email' ? '✉' : channel === 'sms' ? '▢' : '▤'}
            </span>
            <span className="example-item__content">
              <strong>{example.label}</strong>
              <span>{example.preview}</span>
            </span>
            <span className="example-item__arrow" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
    </section>
  );
}
