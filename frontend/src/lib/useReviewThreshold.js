import { useEffect, useState } from 'react';
import { fetchHealth } from '../api/dashboardApi.js';

// The trust needed for an automatic decision (CONFIDENCE_THRESHOLD in backend/app/config.py),
// read once from GET /api/health and shared by every component that needs it.
// null while loading or when the backend cannot be reached: callers then leave the number out
// rather than guessing it.
let request = null;

function loadThreshold() {
  if (!request) {
    request = fetchHealth()
      .then((health) => (Number.isFinite(health?.review_threshold) ? health.review_threshold : null))
      .catch(() => {
        request = null; // try again next time instead of caching the failure
        return null;
      });
  }
  return request;
}

export function useReviewThreshold() {
  const [threshold, setThreshold] = useState(null);
  useEffect(() => {
    let active = true;
    loadThreshold().then((value) => { if (active) setThreshold(value); });
    return () => { active = false; };
  }, []);
  return threshold;
}
