// Pure helpers for the Dashboard and charts. No React here, so they can be unit tested with node --test.

const CHANNEL_LABELS = { email: 'Email', sms: 'SMS', android: 'Android', pe: 'Windows PE' };

const RESULT_BADGES = {
  phishing: { text: 'Phishing detected', tone: 'phishing' },
  spam: { text: 'Spam', tone: 'spam' },
  malware: { text: 'Malware detected', tone: 'malware' },
  legitimate: { text: 'No threat detected', tone: 'safe' },
  ham: { text: 'No threat detected', tone: 'safe' },
  benign: { text: 'No threat detected', tone: 'safe' },
  uncertain: { text: 'Needs review', tone: 'review' },
};

export function channelLabel(channel) {
  return CHANNEL_LABELS[channel] ?? String(channel ?? 'Unknown');
}

export function resultBadge(label) {
  return RESULT_BADGES[label] ?? { text: String(label ?? 'Unknown'), tone: 'review' };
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

// Monotone cubic curve (no overshoot below zero) through points [[x, y], ...] as an SVG path.
export function smoothPath(points) {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M${points[0][0]},${points[0][1]}`;
  const dx = [];
  const slope = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx.push(points[i + 1][0] - points[i][0]);
    slope.push((points[i + 1][1] - points[i][1]) / dx[i]);
  }
  const tangent = [slope[0]];
  for (let i = 1; i < n - 1; i += 1) {
    tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  }
  tangent.push(slope[n - 2]);
  for (let i = 0; i < n - 1; i += 1) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
    } else {
      const a = tangent[i] / slope[i];
      const b = tangent[i + 1] / slope[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        tangent[i] = (3 * a * slope[i]) / h;
        tangent[i + 1] = (3 * b * slope[i]) / h;
      }
    }
  }
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < n - 1; i += 1) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const third = dx[i] / 3;
    d += ` C${x0 + third},${y0 + tangent[i] * third} ${x1 - third},${y1 - tangent[i + 1] * third} ${x1},${y1}`;
  }
  return d;
}

// Chart 3 filter: direction is 'all' | 'threat' | 'safe'; keeps the API's ranking order.
export function filterFeatures(features, direction = 'all', limit = 10) {
  const list = Array.isArray(features) ? features : [];
  const kept = direction === 'all' ? list : list.filter((f) => f.direction === direction);
  return kept.slice(0, limit);
}

export function describeFeatureValue(feature, channel) {
  const value = Number(feature?.value ?? 0);
  if (channel === 'pe') return value > 0 ? 'Imported by the file' : 'Not imported by the file';
  if (channel === 'android') return `Called ${formatCount(value)} time${value === 1 ? '' : 's'}`;
  return `TF-IDF weight ${value.toFixed(3)}`;
}

// IDs in the latest feed that were not shown before, so new rows can be highlighted.
export function newScanIds(previousIds, recent) {
  if (!previousIds) return new Set();
  return new Set((recent ?? []).map((r) => r.id).filter((id) => !previousIds.has(id)));
}
