import { decisionSummary } from '../../dashboard/metrics.js';
import { useReviewThreshold } from '../../lib/useReviewThreshold.js';
import './DecisionSummary.css';

// One plain-English line above the recommended action: what was found, what the system did, and why.
// The review threshold comes from the backend (GET /api/health), never a copy in the frontend.
export default function DecisionSummary({ result }) {
  const reviewThreshold = useReviewThreshold();

  if (!result) return null;
  const summary = decisionSummary(result, reviewThreshold);
  return (
    <div className={`decision-summary decision-summary--${summary.tone}`}>
      <strong>Decision</strong>
      <p>{summary.text}</p>
    </div>
  );
}
