function messageText(input, channel) {
  if (channel === 'email') return `${input?.subject ?? ''}\n${input?.body ?? ''}`;
  if (channel === 'sms') return input?.message ?? input?.text ?? '';
  return '';
}

export const LINK_PATTERN = /(?:https?:\/\/|www\.)[^\s<>"']+|(?<![@\w.-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s<>"']*)?/i;

export function findLinkHosts(input, channel) {
  const text = messageText(input, channel);
  const pattern = new RegExp(LINK_PATTERN.source, 'gi');
  const hosts = new Set();

  for (const match of text.matchAll(pattern)) {
    // Do not turn the domain part of an email address into an external link host.
    if (match.index > 0 && text[match.index - 1] === '@') continue;
    const candidate = match[0].replace(/[.,;:!?)}\]]+$/, '');
    try {
      const url = new URL(/^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`);
      if (url.hostname) hosts.add(url.hostname.replace(/^www\./i, ''));
    } catch {
      continue;
    }
  }
  return [...hosts].slice(0, 3);
}

export function recommendedAction(result, input, links, riskLevel) {
  if (result.channel === 'pe' || result.channel === 'android') {
    if (result.action_status === 'AUTOMATED_PASS') {
      return 'No malware was detected. This static scan is not a guarantee that the file is safe.';
    }
    return 'Do not open or run this file. Have it reviewed before use.';
  }
  if (riskLevel === 'unavailable') {
    return links.length > 0
      ? 'The risk score is unavailable. Do not open the link; verify the message through an official channel.'
      : 'The risk score is unavailable. Verify the message through an official channel before acting.';
  }
  const content = messageText(input, result.channel);
  // Parcel-scam guidance takes precedence because it combines a fee request with delivery language.
  const deliveryFeeRequest = result.channel === 'sms'
    && /\b(?:delivery|parcel|courier|shipment|redelivery)\b/i.test(content)
    && /\b(?:fee|pay|payment|charge|customs)\b/i.test(content);

  if (deliveryFeeRequest && links.length > 0 && riskLevel === 'high') {
    return 'Do not open the link or pay the fee. Delete the message, then check your parcel in the carrier’s official app.';
  }
  if (deliveryFeeRequest && links.length > 0 && riskLevel === 'moderate') {
    return 'Do not open the link or pay yet. Check the parcel in the carrier’s official app, and delete the message if no fee is listed.';
  }
  if (deliveryFeeRequest && links.length > 0) {
    return 'No threat was detected, but verify the parcel and any fee in the carrier’s official app before using the link.';
  }
  if (deliveryFeeRequest && riskLevel === 'high') {
    return 'Do not pay the fee based on this message. Delete it and check the parcel in the carrier’s official app.';
  }
  if (deliveryFeeRequest && riskLevel === 'moderate') {
    return 'Before paying, check whether a fee is due in the carrier’s official app.';
  }
  if (deliveryFeeRequest) {
    return 'No threat was detected, but confirm any fee in the carrier’s official app before paying.';
  }
  if (riskLevel === 'high' && links.length > 0) {
    return 'Do not open the link or enter information through it. Delete the message and verify any request in the organization’s official app or website.';
  }
  if (riskLevel === 'high') {
    return 'Do not reply or share information. Verify the request through the organization’s official app or known contact details.';
  }
  if (riskLevel === 'moderate' && links.length > 0) {
    return 'Avoid opening the link until you verify the request in the organization’s official app or website.';
  }
  if (riskLevel === 'moderate') {
    return 'Pause before replying or sharing details; verify the request through an official channel.';
  }
  if (links.length > 0) {
    return 'No threat was detected, but unexpected links can still be risky. Verify the sender and destination before opening it.';
  }
  return 'No threat was detected. Verify unexpected requests through an official channel.';
}
