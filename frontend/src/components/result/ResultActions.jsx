import { routeHref } from '../../lib/useHashRoute.js';

export default function ResultActions() {
  return (
    <footer className="result-actions">
      {/* The PDF comes from the browser's print window, so the button and hint say so */}
      <button
        className="result-actions__print"
        type="button"
        onClick={() => window.print()}
        title="Opens the browser print dialog. Select Save as PDF as the destination."
        aria-describedby="result-actions-pdf-hint"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v12m0 0 4-4m-4 4-4-4" />
          <path d="M5 17v3h14v-3" />
        </svg>
        Download / Print PDF
      </button>
      <a className="result-actions__another" href={routeHref('scan')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 7v5h-5M4 17v-5h5" />
          <path d="M6.1 9a7 7 0 0 1 11.6-2L20 12M4 12l2.3 5a7 7 0 0 0 11.6-2" />
        </svg>
        Scan another
      </a>
      <p className="result-actions__hint" id="result-actions-pdf-hint">
        Opens your browser&apos;s print window. Choose &ldquo;Save as PDF&rdquo; to download the report.
      </p>
    </footer>
  );
}
