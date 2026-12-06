import MessageResultView from './MessageResultView.jsx';

export default function EmailResultView({ result, input }) {
  return <MessageResultView channel="email" result={result} input={input} />;
}
