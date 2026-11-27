// Tells open Dashboards that a scan finished, so they refresh straight away.
// - Same tab: a window event.
// - Other tabs/windows of the app: a BroadcastChannel message (e.g. the Dashboard
//   kept open on a second screen while scans run in another tab).
const EVENT_NAME = 'scan:completed';
const CHANNEL_NAME = 'banking-threat-scans';

function openChannel() {
  return typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL_NAME) : null;
}

export function announceScanCompleted(result) {
  const detail = { id: result?.id ?? null, channel: result?.channel ?? null, label: result?.label ?? null };
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail }));
  const channel = openChannel();
  if (channel) {
    channel.postMessage(detail);
    channel.close();
  }
}

export function subscribeToScans(handler) {
  const onEvent = (event) => handler(event.detail);
  window.addEventListener(EVENT_NAME, onEvent);
  const channel = openChannel();
  if (channel) channel.onmessage = (message) => handler(message.data);
  return () => {
    window.removeEventListener(EVENT_NAME, onEvent);
    channel?.close();
  };
}
