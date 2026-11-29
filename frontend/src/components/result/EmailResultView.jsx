import MessageResultView from './MessageResultView.jsx';

export default function EmailResultView({ result, input, onReport }) {
  return <MessageResultView channel="email" result={result} input={input} onReport={onReport} />;
}
