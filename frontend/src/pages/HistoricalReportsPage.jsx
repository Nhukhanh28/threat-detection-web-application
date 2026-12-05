import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { deleteScanRecord, fetchHistory } from '../api/historyApi.js';
import { fetchScanResult } from '../api/scanApi.js';
import ChannelIcon from '../components/ChannelIcon.jsx';
import Skeleton from '../components/Skeleton.jsx';
import RiskTimeline from '../components/charts/RiskTimeline.jsx';
import { resultBadge } from '../dashboard/metrics.js';
import { exportHistoryCsv } from '../lib/exportUtils.js';
import {
  SOURCE_FILTERS,
  TIME_FILTERS,
  dateParts,
  filtersFromHash,
  pageSummary,
  savedReport,
  signalCount,
  sourceInfo,
  statusBadge,
} from '../lib/historyFormat.js';
import { forgetCache, readCache, writeCache } from '../lib/pageCache.js';
import { subscribeToScans } from '../lib/scanEvents.js';
import './pages.css';
import './HistoricalReportsPage.css';

const PAGE_SIZE = 10;
const SEARCH_DELAY_MS = 300; // wait for the user to stop typing before asking the server
const PLACEHOLDER_ROWS = PAGE_SIZE; // a full page, the usual case once scans exist
const cacheKeyFor = (filtersKey) => `history:${filtersKey}`;

// First-visit rows: same height and columns as real rows, so the table does not jump
function PlaceholderRows() {
  const columns = ['Date & time', 'Submission type', 'Result', 'High signals', 'Medium signals', 'Low signals', 'Recommended action', ''];
  return Array.from({ length: PLACEHOLDER_ROWS }, (_, row) => (
    <tr key={row} className="history__row--placeholder">
      {columns.map((label, column) => (
        <td key={label || 'actions'} data-label={label || undefined} className={column >= 3 && column <= 5 ? 'history__num' : undefined}>
          <Skeleton width={column >= 3 && column <= 5 ? 24 : `${75 - ((row + column) % 3) * 15}%`} height={18} inline={column >= 3 && column <= 5} />
        </td>
      ))}
    </tr>
  ));
}

function Icon({ children }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

const MENU_HEIGHT = 96; // two items; used to decide whether the menu fits below the button

function RowMenu({ scan, canView, onView, onDelete }) {
  // null when closed, otherwise fixed screen coordinates (the table scrolls, which would clip it)
  const [position, setPosition] = useState(null);
  const menuId = useId();
  const wrapRef = useRef(null);
  const open = position !== null;

  // Close on a click outside, Escape, scrolling or resizing, like a native menu
  useEffect(() => {
    if (!open) return undefined;
    const close = () => setPosition(null);
    const onPointer = (event) => !wrapRef.current?.contains(event.target) && close();
    const onKey = (event) => event.key === 'Escape' && close();
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  function toggle(event) {
    if (open) {
      setPosition(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const right = window.innerWidth - rect.right;
    const fitsBelow = rect.bottom + MENU_HEIGHT + 8 < window.innerHeight;
    setPosition(fitsBelow
      ? { top: rect.bottom + 4, right }
      : { bottom: window.innerHeight - rect.top + 4, right });
  }

  const choose = (action) => () => {
    setPosition(null);
    action(scan);
  };

  return (
    <div className="history-menu" ref={wrapRef}>
      <button
        type="button"
        className="history-menu__toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`More actions for the scan from ${dateParts(scan.created_at).date}`}
        onClick={toggle}
      >
        <Icon><path d="M4 7h16M4 12h16M4 17h16" /></Icon>
      </button>
      {open && (
        <ul className="history-menu__list" id={menuId} role="menu" style={position}>
          <li role="none">
            <button type="button" role="menuitem" onClick={choose(onView)} disabled={!canView}>
              View report
            </button>
          </li>
          <li role="none">
            <button type="button" role="menuitem" className="history-menu__danger" onClick={choose(onDelete)}>
              Delete
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}

export default function HistoricalReportsPage({ onOpenReport }) {
  // A Dashboard donut slice opens this page with ?source=…&search=… already applied
  const [initial] = useState(() => filtersFromHash(window.location.hash));
  const [filters, setFilters] = useState({ ...initial, hours: TIME_FILTERS[0].value, start: null, end: null, offset: 0 });
  // Coming back to the page shows the last rows for these filters at once, then refreshes them
  const [cached] = useState(() => readCache(cacheKeyFor(JSON.stringify(filters))));
  const [page, setPage] = useState(cached ?? { items: [], total: 0 });
  const [loadedKey, setLoadedKey] = useState(cached ? JSON.stringify(filters) : null); // which filters the table currently shows
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState(null);
  // Feedback for Try again: a request can take up to 10 s to fail, so show that it is trying
  const [retrying, setRetrying] = useState(false);
  const [failedAt, setFailedAt] = useState(null);
  const [searchText, setSearchText] = useState(initial.search);
  // start/end (ms) come from brushing the risk timeline; null shows the whole time range
  // Brushed timestamps are kept separately from the named time-range filter.
  const [reloadCount, setReloadCount] = useState(0);
  const filtersKey = JSON.stringify(filters);
  const loading = loadedKey !== filtersKey; // derived, so no state is set before the request
  const firstLoad = loading && loadedKey === null; // nothing loaded yet: show placeholders, not "No scans"
  const reload = useCallback(() => setReloadCount((count) => count + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const key = JSON.stringify(filters);
    fetchHistory({ ...filters, limit: PAGE_SIZE, signal: controller.signal })
      .then((next) => {
        const loaded = { items: next.items ?? [], total: next.total ?? 0 };
        setPage(loaded);
        setError(null);
        setFailedAt(null);
        setRetrying(false);
        setLoadedKey(key);
        writeCache(cacheKeyFor(key), loaded);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err.message);
        setFailedAt(new Date());
        setRetrying(false);
        setLoadedKey(key);
      });
    return () => controller.abort();
  }, [filters, reloadCount]);

  // Real-time: refresh when a scan finishes in this tab or in another tab/window.
  useEffect(() => subscribeToScans(reload), [reload]);

  // Search after a short pause in typing, starting again from the first page
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => (current.search === searchText ? current : { ...current, search: searchText, offset: 0 }));
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  const setFilter = (key) => (event) => {
    const value = key === 'hours' ? Number(event.target.value) : event.target.value;
    // A new time range menu choice replaces any range brushed on the timeline
    const brushed = key === 'hours' ? { start: null, end: null } : {};
    setFilters((current) => ({ ...current, [key]: value, ...brushed, offset: 0 }));
  };

  // Linked views: the timeline's brush filters the table
  const selectTimeRange = useCallback((range) => {
    setFilters((current) => ({ ...current, start: range?.[0] ?? null, end: range?.[1] ?? null, offset: 0 }));
  }, []);

  const openFromTimeline = useCallback(async (scan) => {
    try {
      const result = await fetchScanResult(scan.id);
      onOpenReport(savedReport(scan, result));
    } catch (err) {
      setError(err.message);
    }
  }, [onOpenReport]);

  async function withResult(scan, action) {
    setBusyId(scan.id);
    setNotice(null);
    try {
      const result = await fetchScanResult(scan.id);
      await action(result);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const viewReport = (scan) => withResult(scan, (result) => onOpenReport(savedReport(scan, result)));

  // Same PDF as the Detection Report's own button: open the report, then its Save as PDF dialog
  const downloadPdf = (scan) => withResult(scan, (result) => onOpenReport(savedReport(scan, result, { printOnOpen: true })));

  async function deleteScan(scan) {
    const { date, time } = dateParts(scan.created_at);
    if (!window.confirm(`Delete the scan from ${date} ${time}? This cannot be undone.`)) return;
    setBusyId(scan.id);
    try {
      await deleteScanRecord(scan.id);
      // Other pages and filters may still hold the deleted scan: load them fresh next time
      forgetCache();
      setNotice('Scan deleted.');
      if (page.items.length === 1 && filters.offset > 0) {
        // The last row of this page was removed: step back one page
        setFilters((current) => ({ ...current, offset: Math.max(0, current.offset - PAGE_SIZE) }));
      } else {
        reload();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const { items, total } = page;
  const { offset } = filters;

  return (
    <div className="page history">
      <header className="page__head">
        <h1>Historical Reports</h1>
        <p className="page__sub">View and manage your past scans and detection results</p>
      </header>

      <div className="history__filters" role="search">
        <label className="history__search">
          <span className="visually-hidden">Search scans</span>
          <input
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search by result, source or scan ID..."
            maxLength={100}
          />
          <Icon><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Icon>
        </label>
        <label className="history__select">
          <span className="visually-hidden">Source</span>
          <select value={filters.channel} onChange={setFilter('channel')}>
            {SOURCE_FILTERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <Icon><path d="M12 5v14M6 13l6 6 6-6" /></Icon>
        </label>
        <label className="history__select history__select--date">
          <span className="visually-hidden">Time range</span>
          <Icon><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></Icon>
          <select value={filters.hours} onChange={setFilter('hours')}>
            {TIME_FILTERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <Icon><path d="M12 5v14M6 13l6 6 6-6" /></Icon>
        </label>
      </div>

      {error && (
        <div className="alert alert--error" role="alert">
          <span>
            <strong>Something went wrong.</strong> {error}{' '}
            {retrying
              ? 'Trying again…'
              : failedAt && `Last tried at ${failedAt.toLocaleTimeString()}. Check that the backend is running, then try again.`}
          </span>
          <button
            type="button"
            className="btn-quiet"
            onClick={() => { setRetrying(true); reload(); }}
            disabled={retrying}
            aria-busy={retrying}
          >
            {retrying ? 'Trying…' : 'Try again'}
          </button>
        </div>
      )}
      <p className="history__notice" role="status">{notice}</p>

      <RiskTimeline
        channel={filters.channel}
        search={filters.search}
        hours={filters.hours}
        selection={filters.start != null ? [filters.start, filters.end] : null}
        onSelect={selectTimeRange}
        onOpenScan={openFromTimeline}
        refreshKey={reloadCount}
      />
      {filters.start != null && (
        <p className="history__range" role="status">
          Table shows scans from {new Date(filters.start).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} to{' '}
          {new Date(filters.end).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} only.
          <button type="button" className="btn-quiet" onClick={() => selectTimeRange(null)}>Clear time selection</button>
        </p>
      )}

      <p className="history__legend">
        <strong>Threat signals:</strong> how many words or features in each report pushed strongly (high),
        moderately (medium) or slightly (low) towards a threat.
      </p>
      <div className="history__table-wrap">
        <table className="history__table" aria-busy={loading}>
          <caption className="visually-hidden">
            Stored scans, newest first. High, Medium and Low count the report&apos;s threat signals by strength.
          </caption>
          <thead>
            <tr>
              <th scope="col">Date &amp; Time</th>
              <th scope="col">Submission type</th>
              <th scope="col">Result</th>
              <th scope="col" className="history__num" title="Strong threat signals in the report">High signals</th>
              <th scope="col" className="history__num" title="Medium threat signals in the report">Medium signals</th>
              <th scope="col" className="history__num" title="Weak threat signals in the report">Low signals</th>
              <th scope="col">Recommended action</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody className={firstLoad ? undefined : `fade-in${loading ? ' history__rows--stale' : ''}`}>
            {firstLoad && <PlaceholderRows />}
            {!firstLoad && items.length === 0 && (
              <tr>
                <td colSpan="8" className="history__empty">
                  {loading ? 'Loading scans…' : 'No scans match these filters. Scans are kept for 24 hours.'}
                </td>
              </tr>
            )}
            {items.map((scan) => {
              const { date, time } = dateParts(scan.created_at);
              const source = sourceInfo(scan.channel);
              const result = resultBadge(scan.label);
              const status = statusBadge(scan);
              const busy = busyId === scan.id;
              // Scans saved before full results were stored have no report to open or print
              const hasReport = scan.threat_signals != null;
              return (
                <tr key={scan.id} aria-busy={busy}>
                  <td className="history__date" data-label="Date & time"><span>{date}</span><span>{time}</span></td>
                  <td data-label="Submission type">
                    <span className="history__source" title={source.detail}>
                      {source.icon && <ChannelIcon channel={source.icon} className="history__source-icon" />}
                      {source.label}
                    </span>
                  </td>
                  <td data-label="Result"><span className={`badge badge--${result.tone}`}>{result.text}</span></td>
                  <td className="history__num" data-label="High signals">{signalCount(scan, 'high')}</td>
                  <td className="history__num" data-label="Medium signals">{signalCount(scan, 'medium')}</td>
                  <td className="history__num" data-label="Low signals">{signalCount(scan, 'low')}</td>
                  <td data-label="Recommended action"><span className={`badge badge--${status.tone}`}>{status.text}</span></td>
                  <td className="history__actions-cell">
                    <div className="history__actions">
                      <button
                        type="button"
                        className="history__download"
                        onClick={() => downloadPdf(scan)}
                        disabled={busy || !hasReport}
                        title={hasReport ? 'Opens the report and the browser print dialog. Select Save as PDF.' : 'The full report was not saved for this older scan'}
                        aria-label={`Download the PDF report for the scan from ${date} ${time}`}
                      >
                        <Icon><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></Icon>
                        {busy ? 'Opening…' : 'Download PDF'}
                      </button>
                      <RowMenu scan={scan} canView={hasReport} onView={viewReport} onDelete={deleteScan} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <footer className="history__footer">
        <p>
          {firstLoad ? 'Loading scans…' : pageSummary(offset, items.length, total)}
        </p>
        <div className="history__pager">
          <button
            type="button"
            className="btn-quiet"
            onClick={() => {
              exportHistoryCsv(items);
              setNotice(`Download started: scan-history.csv (${items.length} scan${items.length === 1 ? '' : 's'} on this page).`);
            }}
            disabled={!items.length}
          >
            Export CSV
          </button>
          <button
            type="button"
            className="btn-quiet"
            onClick={() => setFilters((current) => ({ ...current, offset: Math.max(0, offset - PAGE_SIZE) }))}
            disabled={offset === 0 || loading}
          >
            Previous
          </button>
          <button
            type="button"
            className="btn-quiet"
            onClick={() => setFilters((current) => ({ ...current, offset: offset + PAGE_SIZE }))}
            disabled={offset + items.length >= total || loading}
          >
            Next
          </button>
        </div>
      </footer>
    </div>
  );
}
