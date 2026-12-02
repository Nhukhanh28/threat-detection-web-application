import ScanResult from '../ScanResult.jsx';
import FileInfoCard from './FileInfoCard.jsx';
import MalwareCategoryCard from './MalwareCategoryCard.jsx';
import ModelIndicators from './ModelIndicators.jsx';
import ModelVotesPanel from './ModelVotesPanel.jsx';
import UnknownFeaturesNotice from './UnknownFeaturesNotice.jsx';
import './resultViews.css';
import './fileResult.css';

// Detection Report body for the File tab (Windows PE and Android feature data).
// Reuses the verdict card (ScanResult + RiskGauge) and the explanation panel
// (ModelIndicators + TopFeaturesChart), and adds the file-only parts around them.
export default function FileResultView({ result, input, channel, onReport }) {
  return (
    <div className="scan-result-view">
      <ScanResult result={result} input={input} onReport={onReport} />

      <UnknownFeaturesNotice names={result.unknown_features} />

      <div className="scan-result-page__columns">
        {/* Left column holds every file-only panel so it balances the tall signals panel */}
        <div className="result-side-column">
          <FileInfoCard channel={channel} input={input} result={result} />
          <MalwareCategoryCard result={result} />
          <ModelVotesPanel result={result} />
        </div>
        <ModelIndicators result={result} channel={channel} />
      </div>
    </div>
  );
}
