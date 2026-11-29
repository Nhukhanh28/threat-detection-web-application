import MessageResultView from './MessageResultView.jsx';

export default function SmsResultView({ result, input, onReport }) {
  return <MessageResultView channel="sms" result={result} input={input} onReport={onReport} />;
}
