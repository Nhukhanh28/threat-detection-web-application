// Pure helpers for the Dashboard and charts. No React here, so they can be unit tested with node --test.

const CHANNEL_LABELS = { email: 'Email', sms: 'SMS', android: 'Android', pe: 'Windows PE' };

// Result = what the AI found. What the system then did (Blocked / Allowed / Held for review)
// is decisionBadge below, so the word "review" only appears in one place.
const RESULT_BADGES = {
  phishing: { text: 'Phishing detected', tone: 'phishing' },
  spam: { text: 'Spam detected', tone: 'spam' },
  malware: { text: 'Malware detected', tone: 'malware' },
  legitimate: { text: 'No threat detected', tone: 'safe' },
  ham: { text: 'No threat detected', tone: 'safe' },
  benign: { text: 'No threat detected', tone: 'safe' },
  uncertain: { text: 'Unclear result', tone: 'review' },
};

export function channelLabel(channel) {
  return CHANNEL_LABELS[channel] ?? String(channel ?? 'Unknown');
}

export function resultBadge(label) {
  return RESULT_BADGES[label] ?? { text: String(label ?? 'Unknown'), tone: 'review' };
}

// Donut slice -> Historical Reports already filtered to that threat type (source + result label)
const HISTORY_FILTERS = {
  Phishing: { source: 'email', search: 'phishing' },
  Spam: { source: 'sms', search: 'spam' },
  Malware: { source: 'file', search: 'malware' },
};

export function historyLinkFor(category) {
  const filter = HISTORY_FILTERS[category];
  return filter ? `#/history?${new URLSearchParams(filter)}` : '#/history';
}

// Risk band for the feed's risk bar. Same cut-offs as the gauge on the Detection Report
// (70 and above is high, 40 and above is moderate), so both pages always agree.
export function riskBand(score) {
  const value = Number(score);
  if (score == null || !Number.isFinite(value)) return null;
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  if (clamped >= 70) return { score: clamped, level: 'high', text: 'High risk' };
  if (clamped >= 40) return { score: clamped, level: 'moderate', text: 'Moderate risk' };
  return { score: clamped, level: 'low', text: 'Low risk' };
}

// What the system did with the scan (action_status), worded apart from the Result column
const DECISION_BADGES = {
  AUTOMATED_BLOCK: { text: 'Blocked', tone: 'malware' },
  AUTOMATED_PASS: { text: 'Allowed', tone: 'safe' },
  FLAGGED_FOR_HUMAN_REVIEW: { text: 'Held for review', tone: 'review' },
};

export function decisionBadge(scan) {
  if (scan?.label === 'uncertain') return DECISION_BADGES.FLAGGED_FOR_HUMAN_REVIEW;
  return DECISION_BADGES[scan?.action_status] ?? { text: 'Unknown', tone: 'review' };
}

const THREAT_NAMES = { phishing: 'Phishing', spam: 'Spam', malware: 'Malware' };
const SAFE_LABELS = new Set(['legitimate', 'ham', 'benign']);

// One plain-English sentence for the top of the Detection Report: what was found, what the
// system did, and why. reviewThreshold (0-1) comes from GET /api/health (CONFIDENCE_THRESHOLD
// in backend/app/config.py); without it the "why" sentence is left out rather than guessed.
export function decisionSummary(result, reviewThreshold) {
  const decision = decisionBadge(result);
  const threat = THREAT_NAMES[result?.label];
  const trust = Number.isFinite(result?.trust_score) ? Math.round(result.trust_score) : null;
  const needed = Number.isFinite(reviewThreshold) ? Math.round(reviewThreshold * 100) : null;
  const held = decision === DECISION_BADGES.FLAGGED_FOR_HUMAN_REVIEW;

  let found;
  if (held) {
    found = threat ? `Probably ${threat.toLowerCase()}, held for review.`
      : SAFE_LABELS.has(result?.label) ? 'Probably safe, held for review.'
        : 'Unclear result, held for review.';
  } else if (decision === DECISION_BADGES.AUTOMATED_BLOCK) {
    found = `${threat ?? 'Threat'} detected and blocked automatically.`;
  } else if (decision === DECISION_BADGES.AUTOMATED_PASS) {
    found = 'No threat detected, so it was allowed automatically.';
  } else {
    found = resultBadge(result?.label).text + '.';
  }

  let why = '';
  if (trust != null && needed != null) {
    if (!held) {
      why = ` Trust ${trust}% met the ${needed}% needed to act without a person.`;
    } else {
      const goal = threat ? 'block it' : SAFE_LABELS.has(result?.label) ? 'allow it' : 'decide';
      // The backend compares the unrounded trust, so a rounded 85 can still be just below 85
      why = trust < needed
        ? ` Trust ${trust}% is below the ${needed}% needed to ${goal} automatically.`
        : ` Trust is just below the ${needed}% needed to ${goal} automatically.`;
    }
  }
  return { text: found + why, tone: decision.tone };
}

export function formatCount(value) {
  return Number(value ?? 0).toLocaleString('en-US');
}

// Change versus the same time yesterday (the backend counts yesterday only up to the current clock time). "good" decides the colour: more threats is bad, more safe scans is good.
export function compareWithYesterday(today, yesterday, { higherIsGood = true } = {}) {
  const t = Number(today ?? 0);
  const y = Number(yesterday ?? 0);
  if (t === y) return { text: 'Same as this time yesterday', direction: 'flat', tone: 'neutral' };
  const direction = t > y ? 'up' : 'down';
  const tone = (direction === 'up') === higherIsGood ? 'good' : 'bad';
  if (y === 0) return { text: `${formatCount(t)} vs. none by this time yesterday`, direction, tone };
  const percent = Math.round((Math.abs(t - y) / y) * 100);
  return { text: `${percent}% vs. this time yesterday`, direction, tone };
}

// Whole-number shares that always add up to 100 (largest remainder method).
export function withShares(slices) {
  const total = slices.reduce((sum, s) => sum + s.count, 0);
  if (total === 0) return slices.map((s) => ({ ...s, share: 0 }));
  const raw = slices.map((s) => (s.count / total) * 100);
  const shares = raw.map(Math.floor);
  let left = 100 - shares.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    if (left <= 0) break;
    shares[i] += 1;
    left -= 1;
  }
  return slices.map((s, i) => ({ ...s, share: shares[i] }));
}

// Round the y-axis maximum up to 1, 2 or 5 x 10^n so the gridlines land on tidy numbers.
// Counts are whole numbers, so the step is never below 1.
export function niceAxis(maxValue, tickCount = 4) {
  const max = Number(maxValue) || 0;
  if (max <= 0) return { max: tickCount, ticks: Array.from({ length: tickCount + 1 }, (_, i) => i) };
  const roughStep = max / tickCount;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= roughStep));
  const top = step * Math.ceil(max / step);
  const ticks = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  return { max: top, ticks };
}

// Chart 3 filter: direction is 'all' | 'threat' | 'safe'; keeps the API's ranking order.
export function filterFeatures(features, direction = 'all', limit = 10) {
  const list = Array.isArray(features) ? features : [];
  const kept = direction === 'all' ? list : list.filter((f) => f.direction === direction);
  return kept.slice(0, limit);
}

// What a signal's value means for this input, in plain words. File features can be 0
// (not present), and XGBoost still scores that absence, so 0 is described, not shown as 0.000.
export function describeFeatureValue(feature, channel) {
  const value = Number(feature?.value ?? 0);
  if (channel === 'pe') return value > 0 ? 'Imported by the file' : 'Not imported by the file';
  if (channel === 'android') {
    return value > 0 ? `Called ${formatCount(value)} time${value === 1 ? '' : 's'}` : 'Not called by the app';
  }
  return `In the message (TF-IDF weight ${value.toFixed(3)})`;
}

// Which way the signal pushed, and whether it was having the feature or missing it that did so
export function describeFeatureEffect(feature, channel) {
  const towards = Number(feature?.contribution) > 0 ? 'threat' : 'safe';
  if (channel === 'pe' || channel === 'android') {
    return Number(feature?.value ?? 0) > 0
      ? `Having it pushed the result towards ${towards}.`
      : `Not having it pushed the result towards ${towards}.`;
  }
  return `This word pushed the result towards ${towards}.`;
}

// IDs in the latest feed that were not shown before, so new rows can be highlighted.
export function newScanIds(previousIds, recent) {
  if (!previousIds) return new Set();
  return new Set((recent ?? []).map((r) => r.id).filter((id) => !previousIds.has(id)));
}
