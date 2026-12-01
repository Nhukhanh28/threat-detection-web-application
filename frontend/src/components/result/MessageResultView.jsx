import ScanResult from '../ScanResult.jsx';
import MessagePreview from './MessagePreview.jsx';
import ModelIndicators from './ModelIndicators.jsx';
import ModelVotesPanel from './ModelVotesPanel.jsx';
import './resultViews.css';

export default function MessageResultView({ channel, result, input, onReport }) {
  return (
    <div className="scan-result-view">
      <ScanResult result={result} input={input} onReport={onReport} />
      <div className="scan-result-page__columns">
        <div className="result-side-column">
          <MessagePreview channel={channel} input={input} result={result} />
          <ModelVotesPanel result={result} />
        </div>
        <ModelIndicators result={result} channel={channel} />
      </div>
    </div>
  );
}
