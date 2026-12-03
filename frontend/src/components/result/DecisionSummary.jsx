import { decisionSummary } from '../../dashboard/metrics.js';
import { useReviewThreshold } from '../../lib/useReviewThreshold.js';
import './DecisionSummary.css';

const ICONS = {
  // shield with a cross (block), shield with a tick (allow), eye (a person should look)
  malware: <path d="M12 3 4.5 6v6c0 4.5 3.2 7.7 7.5 9 4.3-1.3 7.5-4.5 7.5-9V6zM9.5 9.5l5 5m0-5-5 5" />,
  safe: <path d="M12 3 4.5 6v6c0 4.5 3.2 7.7 7.5 9 4.3-1.3 7.5-4.5 7.5-9V6zM8.8 12.2l2.2 2.2 4.4-4.6" />,
  review: <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z" />,
};

// The recommendation, shown first on the Detection Report: a clear title (Block recommended /
// Allow recommended / Human review needed) and one plain-English sentence saying why.
// The review threshold comes from the backend (GET /api/health), never a copy in the frontend.
export default function DecisionSummary({ result }) {
  const reviewThreshold = useReviewThreshold();

  if (!result) return null;
  const summary = decisionSummary(result, reviewThreshold);
  return (
    <section className={`decision-summary decision-summary--${summary.tone}`} aria-label="Recommendation">
      <svg className="decision-summary__icon" viewBox="0 0 24 24" aria-hidden="true">{ICONS[summary.tone] ?? ICONS.review}</svg>
      <div>
        <p className="decision-summary__label">Recommendation</p>
        <p className="decision-summary__title">{summary.title}</p>
        <p className="decision-summary__text">{summary.text}</p>
      </div>
    </section>
  );
}
