import { SCAN_EXAMPLES } from './scanExamples.js';

export default function ExampleScanInput({ onSelect }) {
  return (
    <section className="example-card" aria-labelledby="example-scan-title">
      <h2 id="example-scan-title">Example scan input</h2>
      <p className="example-card__caption">Click to fill the form</p>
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
              {channel === 'email' ? (
                <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
              ) : channel === 'sms' ? (
                <svg viewBox="0 0 24 24"><path d="M20 15a3 3 0 0 1-3 3H8l-5 3V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3z" /></svg>
              ) : (
                <svg viewBox="0 0 24 24"><path d="M8 3h8l4 4v14H8z" /><path d="M16 3v5h5M5 7H4v14h12v-1" /></svg>
              )}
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
