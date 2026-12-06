// One place for the Email / SMS / File icons, so the scan tabs and the
// example card always show the same picture (DRY, Week 11 best practices).
// The icon is decorative: the button or tab next to it carries the text label.
const PATHS = {
  email: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  sms: <path d="M20 15a3 3 0 0 1-3 3H8l-5 3V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3z" />,
  malware: (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /> 
      <polyline points="14 2 14 8 20 8" />
    </>
  ),
};

export default function ChannelIcon({ channel, className }) {
  const shape = PATHS[channel];
  if (!shape) return null;

  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {shape}
    </svg>
  );
}
