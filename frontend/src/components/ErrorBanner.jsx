const TITLES = {
  timeout: 'Scan timed out',
  too_large: 'File too large',
  network: "Can't reach the server",
  server: 'Server error',
  validation: 'Submission rejected',
  unknown: 'Something went wrong',
};

// Server-level problems (timeout, 413, 500, offline). Field-level problems stay inline.
export default function ErrorBanner({ error, onDismiss }) {
  if (!error) return null;
  return (
    <div className="banner banner--error" role="alert">
      <div>
        <strong>{TITLES[error.kind] ?? TITLES.unknown}.</strong> {error.message}
      </div>
      {onDismiss && (
        <button type="button" className="link-btn" onClick={onDismiss} aria-label="Dismiss error">
          Dismiss
        </button>
      )}
    </div>
  );
}
