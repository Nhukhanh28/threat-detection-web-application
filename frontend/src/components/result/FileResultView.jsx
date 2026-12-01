import ScanResult from '../ScanResult.jsx';
import ModelVotesChart from '../charts/ModelVotesChart.jsx';
import FileInfoCard from './FileInfoCard.jsx';
import MalwareCategoryCard from './MalwareCategoryCard.jsx';
import ModelIndicators from './ModelIndicators.jsx';
import UnknownFeaturesNotice from './UnknownFeaturesNotice.jsx';
import { reviewReason } from '../../lib/fileResult.js';
import './resultViews.css';
import './fileResult.css';

// Detection Report body for the File tab (Windows PE and Android feature data).
// Reuses the verdict card (ScanResult + RiskGauge) and the explanation panel
// (ModelIndicators + TopFeaturesChart), and adds the file-only parts around them.
export default function FileResultView({ result, input, channel, onReport }) {
  const review = reviewReason(result);

  return (
    <div className="scan-result-view">
      <ScanResult result={result} input={input} onReport={onReport} />

      {review && (
        <aside className="file-review" role="note">
          <strong>Needs human review.</strong> {review}
        </aside>
      )}
      <UnknownFeaturesNotice names={result.unknown_features} />

      <div className="scan-result-page__columns">
        {/* Left column holds every file-only panel so it balances the tall signals panel */}
        <div className="file-result__side">
          <FileInfoCard channel={channel} input={input} result={result} />
          <MalwareCategoryCard result={result} />
          <section className="result-panel file-votes-panel" aria-labelledby="model-votes-title">
            <header className="result-panel__header">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 20V10M10 20V4M16 20v-7M3 20h18" />
              </svg>
              <h2 id="model-votes-title">How each model voted</h2>
            </header>
            <div className="file-votes">
              <ModelVotesChart result={result} />
            </div>
          </section>
        </div>
        <ModelIndicators result={result} channel={channel} />
      </div>
    </div>
  );
}
