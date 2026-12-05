import { SCAN_EXAMPLES } from './scanExamples.js';

export default function ExampleScanInput({ onSelect }) {
  return (
    <section className="example-card" aria-labelledby="example-scan-title">
      <h2 id="example-scan-title" tabIndex={-1}>Not sure? Try an example</h2>
      <p className="example-card__caption">Each one fills the form so you can scan it straight away.</p>
      <div className="example-list">
        {/* Example labels and fields come from the channel configuration, preserving one path for all channels. */}
        {Object.entries(SCAN_EXAMPLES).map(([channel, example]) => (
          <button
            className="example-item"
            type="button"
            key={channel}
            onClick={() => onSelect(channel)}
            aria-label={`${example.tryLabel ?? `Try an ${example.label} example`}: fills the form`}
          >
            <span className="example-item__type" aria-hidden="true">
              {channel === 'email' ? (
                <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m4 7 8 6 8-6" /></svg>
              ) : channel === 'sms' ? (
                <svg viewBox="0 0 24 24"><path d="M20 15a3 3 0 0 1-3 3H8l-5 3V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3z" /></svg>
              ) : (
                    <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /> <polyline points="14 2 14 8 20 8" /></svg>
              )}
            </span>
            <span className="example-item__content">
              <strong>{example.tryLabel ?? example.label}</strong>
              <span>{example.preview}</span>
            </span>
            <span className="example-item__arrow" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
    </section>
  );
}
