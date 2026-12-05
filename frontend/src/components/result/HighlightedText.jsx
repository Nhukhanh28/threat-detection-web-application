import { LINK_PATTERN } from '../../lib/scanContext.js';

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default function HighlightedText({ text, terms = [] }) {
  if (typeof text !== 'string' || !text) return null;

  // Normalise API feature objects because explanations may contain names, URLs, or numeric token features.
  const featureTerms = (Array.isArray(terms) ? terms : [])
    .map((term) => {
      if (typeof term === 'string') {
        const value = term.trim();
        return { term: value, pattern: escapeRegExp(value), direction: null, contribution: 0 };
      }
      if (!term || typeof term !== 'object') return null;
      const feature = typeof term.feature === 'string' ? term.feature.trim().toLowerCase() : '';
      const value = typeof term.display_name === 'string' && term.display_name.trim()
        ? term.display_name.trim()
        : feature;
      const pattern = ['numtoken', 'num_token'].includes(feature)
        ? '\\b\\d+(?:[.,]\\d+)*\\b'
        : ['urltoken', 'url_token'].includes(feature)
          ? LINK_PATTERN.source
          : escapeRegExp(value);
      return {
        term: value,
        pattern,
        direction: term.direction === 'threat' ? 'threat' : 'safe',
        contribution: Number.isFinite(term.contribution) ? Math.abs(term.contribution) : 0,
      };
    })
    .filter((item) => item?.term || item?.pattern);

  const maxContribution = Math.max(1e-9, ...featureTerms.map((item) => item.contribution ?? 0));
  // Match longer terms first to avoid splitting compound or overlapping model features incorrectly.
  const patterns = [...new Set(featureTerms.map((item) => item.pattern))]
    .sort((a, b) => b.length - a.length);
  if (patterns.length === 0) return text;

  const pattern = new RegExp(`(${patterns.map((item) => `(?:${item})`).join('|')})`, 'gi');
  return text.split(pattern).map((part, index) => {
    const feature = featureTerms.find((item) => new RegExp(`^(?:${item.pattern})$`, 'i').test(part));
    if (!feature) return part;
    const intensity = feature.direction
      ? Math.max(0.25, (feature.contribution ?? 0) / maxContribution)
      : 0;
    return (
      <mark
        key={`${part}-${index}`}
        className={feature.direction ? `message-highlight message-highlight--${feature.direction}` : undefined}
        style={feature.direction ? { fontSize: `${13 + 3 * intensity}px` } : undefined}
      >
        {part}
      </mark>
    );
  });
}
