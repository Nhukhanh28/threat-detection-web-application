import { routeHref } from '../../lib/useHashRoute.js';
import './AppShell.css';

// Outline icons drawn inline (no icon package needed)
const ICONS = {
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  scan: (
    <>
      <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
      <path d="M12 7l4 2.2v4.6L12 16l-4-2.2V9.2z" />
    </>
  ),
  history: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
      <path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
    </>
  ),
  models: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.5" />
    </>
  ),
};

// The hash router uses the URL hash for pages, so the skip link moves focus itself
// instead of linking to "#main" (which would change the page)
function skipToMain(event) {
  event.preventDefault();
  document.getElementById('main')?.focus();
}

export default function AppShell({ items, activeId, children }) {
  return (
    <div className="shell">
      <a className="skip-link" href="#main" onClick={skipToMain}>Skip to main content</a>
      <header className="shell__header">
        <a className="shell__title" href={routeHref(items[0].id)}>
          Web-Based Detection of Banking Spam and Malware
        </a>
        {/* The privacy notice lives here once, instead of on every page */}
        <details className="shell__privacy">
          <summary>Demo mode: submitted content is not retained. <span>Privacy details</span></summary>
          <p>
            There are no user accounts. The message text or file you scan is never stored. A short
            summary of each scan (result, scores and time) is visible to everyone using this
            deployment for 24 hours, then deleted automatically.
          </p>
        </details>
      </header>
      <nav className="shell__nav" aria-label="Main">
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <a
                href={routeHref(item.id)}
                aria-label={item.label}
                className={`shell__link${item.id === activeId ? ' shell__link--active' : ''}`}
                aria-current={item.id === activeId ? 'page' : undefined}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="shell__icon">
                  {ICONS[item.icon]}
                </svg>
                <span className="shell__label">{item.label}</span>
                <span className="shell__label-short" aria-hidden="true">{item.short ?? item.label}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main className="shell__main" id="main" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
