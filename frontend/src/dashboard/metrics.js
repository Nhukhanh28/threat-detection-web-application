// Pure helpers for the Dashboard and charts. No React here, so they can be unit tested with node --test.

const CHANNEL_LABELS = { email: 'Email', sms: 'SMS', android: 'Android', pe: 'Windows PE' };

// Result = what the AI found. What the system then recommends (Block recommended / Allow
// recommended / Human review needed)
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
// What the system recommends. It is decision support: nothing is actually blocked, so the
// words say "recommended" (backend action_status values stay the same).
const DECISION_BADGES = {
  AUTOMATED_BLOCK: { text: 'Block recommended', tone: 'malware' },
  AUTOMATED_PASS: { text: 'Allow recommended', tone: 'safe' },
  FLAGGED_FOR_HUMAN_REVIEW: { text: 'Human review needed', tone: 'review' },
};

export function decisionBadge(scan) {
  if (scan?.label === 'uncertain') return DECISION_BADGES.FLAGGED_FOR_HUMAN_REVIEW;
  return DECISION_BADGES[scan?.action_status] ?? { text: 'Unknown', tone: 'review' };
}

const THREAT_NAMES = { phishing: 'Phishing', spam: 'Spam', malware: 'Malware' };

// The three outcomes along a 0-100% threat score, for the "How each model voted" chart.
// The system acts on its own only when trust reaches the review threshold T. When every model
// votes the same way, trust equals the confidence in the verdict, so the score must reach T
// (blocked) or fall to 1 - T (allowed); anything between is held. Returns null without T.
// True when a split vote can never reach the threshold: trust = confidence x (0.5 + 0.5 x agreement)
// (backend/app/services/scoring.py), and with a split vote agreement is at most 1 - the smallest weight.
export function splitVoteAlwaysHeld(weights, reviewThreshold) {
  const list = (weights ?? []).filter((w) => Number.isFinite(w) && w > 0);
  if (list.length < 2 || !Number.isFinite(reviewThreshold)) return false;
  const total = list.reduce((sum, w) => sum + w, 0);
  const bestSplitAgreement = 1 - Math.min(...list) / total;
  return 0.5 + 0.5 * bestSplitAgreement < reviewThreshold;
}

export function decisionZones(reviewThreshold) {
  if (!Number.isFinite(reviewThreshold) || reviewThreshold <= 0.5 || reviewThreshold >= 1) return null;
  const low = 1 - reviewThreshold;
  return [
    { key: 'allowed', from: 0, to: low, label: 'Allow recommended', short: 'Allow' },
    { key: 'review', from: low, to: reviewThreshold, label: 'Human review', short: 'Review' },
    { key: 'blocked', from: reviewThreshold, to: 1, label: 'Block recommended', short: 'Block' },
  ];
}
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

  // 1) What was found, 2) what we recommend, 3) why (only when the threshold is known)
  let found;
  let advice;
  if (held) {
    found = threat ? `Probably ${threat.toLowerCase()}, but the system is not sure enough.`
      : SAFE_LABELS.has(result?.label) ? 'Probably safe, but the system is not sure enough.'
        : result?.candidate_label && result.candidate_label !== 'uncertain'
          ? `Unclear result (leaning ${result.candidate_label}).`
          : 'Unclear result.';
    advice = 'A person should review it';
    if (result?.language_supported === false) found = found.replace('the system is not sure enough', 'the result is not reliable');
  } else if (decision === DECISION_BADGES.AUTOMATED_BLOCK) {
    found = `${threat ?? 'Threat'} detected.`;
    advice = 'We recommend blocking it';
  } else if (decision === DECISION_BADGES.AUTOMATED_PASS) {
    found = 'No threat detected.';
    advice = 'We recommend allowing it';
  } else {
    found = `${resultBadge(result?.label).text}.`;
    advice = 'A person should review it';
  }

  let why = '';
  if (result?.language_supported === false) {
    // Held because the text is not English (the email/SMS models are English-only), not because
    // of trust; this one sentence is the whole explanation on the report
    why = ': the text does not look like English, and the models were trained on English messages only';
  } else if (trust != null && needed != null) {
    // The backend compares the unrounded trust, so a rounded 85 can still be just below 85
    why = !held ? `: trust ${trust}% met the ${needed}% needed for an automatic recommendation`
      : trust < needed ? `: trust ${trust}% is below the ${needed}% needed for an automatic recommendation`
        : `: trust is just below the ${needed}% needed for an automatic recommendation`;
  }
  return { title: decision.text, text: `${found} ${advice}${why}.`, tone: decision.tone };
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
// Start of the Model Info score axis: the lowest score rounded down to 5 points, so close
// scores can be told apart (the chart uses dots, which need no zero baseline, and says so)
export function metricsScaleStart(values) {
  const list = (values ?? []).filter(Number.isFinite);
  if (!list.length) return 0;
  return Math.max(0, Math.floor((Math.min(...list) - 0.02) * 20) / 20);
}

// Order for the top features chart: strongest effect first (the default), or by name
export function sortFeatures(features, by = 'strength') {
  const list = [...(features ?? [])];
  if (by === 'name') {
    return list.sort((a, b) => String(a.display_name ?? a.feature).localeCompare(String(b.display_name ?? b.feature)));
  }
  return list.sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
}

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

// Short note under a signal's name on the signal cards. Words always come from the message,
// so text signals need none. For files it says whether the feature is there, and flags when
// it is the feature being missing that counts (XGBoost scores absences too).
export function featureNote(feature, channel) {
  if (channel !== 'pe' && channel !== 'android') return null;
  const present = Number(feature?.value ?? 0) > 0;
  const value = describeFeatureValue(feature, channel);
  return present ? value : `${value} · its absence counts`;
}

// IDs in the latest feed that were not shown before, so new rows can be highlighted.
export function newScanIds(previousIds, recent) {
  if (!previousIds) return new Set();
  return new Set((recent ?? []).map((r) => r.id).filter((id) => !previousIds.has(id)));
}
