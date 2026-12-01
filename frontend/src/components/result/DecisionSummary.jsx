import { useEffect, useState } from 'react';
import { fetchHealth } from '../../api/dashboardApi.js';
import { decisionSummary } from '../../dashboard/metrics.js';
import './DecisionSummary.css';

// One plain-English line above the recommended action: what was found, what the system did, and why.
// The review threshold comes from the backend (GET /api/health), never a copy in the frontend.
export default function DecisionSummary({ result }) {
  const [reviewThreshold, setReviewThreshold] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth({ signal: controller.signal })
      .then((health) => setReviewThreshold(health?.review_threshold ?? null))
      .catch(() => {}); // the line simply leaves out the threshold part
    return () => controller.abort();
  }, []);

  if (!result) return null;
  const summary = decisionSummary(result, reviewThreshold);
  return (
    <div className={`decision-summary decision-summary--${summary.tone}`}>
      <strong>Decision</strong>
      <p>{summary.text}</p>
    </div>
  );
}
