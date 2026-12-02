import MessageResultView from './MessageResultView.jsx';

export default function SmsResultView({ result, input }) {
  return <MessageResultView channel="sms" result={result} input={input} />;
}
