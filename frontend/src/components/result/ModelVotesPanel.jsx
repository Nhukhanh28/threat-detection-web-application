import { useId } from 'react';
import ModelVotesChart from '../charts/ModelVotesChart.jsx';
import './ModelVotesPanel.css';

// "How each model voted" panel, shared by the email, SMS and file Detection Reports
export default function ModelVotesPanel({ result }) {
  const titleId = useId();
  return (
    <section className="result-panel votes-panel" aria-labelledby={titleId}>
      <header className="result-panel__header">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 20V10M10 20V4M16 20v-7M3 20h18" />
        </svg>
        <h2 id={titleId}>How each model voted</h2>
      </header>
      <div className="votes-panel__body">
        <ModelVotesChart result={result} />
      </div>
    </section>
  );
}
