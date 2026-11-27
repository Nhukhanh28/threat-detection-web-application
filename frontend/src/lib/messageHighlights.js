export function highlightEvidence(text, indicators = [], location) {
  if (!text || !Array.isArray(indicators) || indicators.length === 0) {
    return [{ text: text ?? '', indicator: null }];
  }

  const matches = [];
  for (const indicator of indicators) {
    if (indicator?.location !== location || typeof indicator.evidence !== 'string' || !indicator.evidence) {
      continue;
    }

    let start = 0;
    while ((start = text.indexOf(indicator.evidence, start)) !== -1) {
      matches.push({
        start,
        end: start + indicator.evidence.length,
        indicator,
      });
      start += indicator.evidence.length;
    }
  }

  matches.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
  const selected = [];
  for (const match of matches) {
    if (!selected.some((existing) => match.start < existing.end && match.end > existing.start)) {
      selected.push(match);
    }
  }
  selected.sort((a, b) => a.start - b.start);

  const segments = [];
  let cursor = 0;
  for (const match of selected) {
    if (cursor < match.start) {
      segments.push({ text: text.slice(cursor, match.start), indicator: null });
    }
    segments.push({
      text: text.slice(match.start, match.end),
      indicator: match.indicator,
    });
    cursor = match.end;
  }
  if (cursor < text.length || segments.length === 0) {
    segments.push({ text: text.slice(cursor), indicator: null });
  }
  return segments;
}
