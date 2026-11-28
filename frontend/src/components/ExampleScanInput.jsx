import ChannelIcon from './ChannelIcon.jsx';
import { SCAN_EXAMPLES } from './scanExamples.js';

// Figma "Example scan input": one example card for the tab that is open.
// Clicking it fills the form (NewScanPage passes onSelect).
export default function ExampleScanInput({ channel = 'email', onSelect }) {
  const example = SCAN_EXAMPLES[channel];
  if (!example) return null;

  return (
    <section className="example-card" aria-labelledby="example-scan-title">
      <h2 id="example-scan-title">Example scan input</h2>
      <button
        className="example-item"
        type="button"
        onClick={() => onSelect(channel)}
        aria-label={`Load the ${example.label} example into the form: ${example.preview}`}
      >
        <span className="example-item__type" aria-hidden="true">
          <ChannelIcon channel={channel} />
        </span>
        <span className="example-item__content">“{example.preview}”</span>
        <svg className="example-item__arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="m9 5 7 7-7 7" />
        </svg>
      </button>
    </section>
  );
}
