import ScanResult from '../ScanResult.jsx';
import MessagePreview from './MessagePreview.jsx';
import ModelIndicators from './ModelIndicators.jsx';
import './resultViews.css';

export default function MessageResultView({ channel, result, input, onReport }) {
  return (
    <div className="scan-result-view">
      <ScanResult result={result} input={input} onReport={onReport} />
      <div className="scan-result-page__columns">
        <MessagePreview channel={channel} input={input} result={result} />
        <ModelIndicators result={result} channel={channel} />
      </div>
    </div>
  );
}
