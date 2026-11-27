function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export default function HighlightedText({ text, terms = [] }) {
  if (typeof text !== 'string' || !text) return null;

  const uniqueTerms = [...new Set(
    (Array.isArray(terms) ? terms : [])
      .filter((term) => typeof term === 'string' && term.trim())
      .map((term) => term.trim()),
  )].sort((a, b) => b.length - a.length);

  if (uniqueTerms.length === 0) return text;

  const pattern = new RegExp(`(${uniqueTerms.map(escapeRegExp).join('|')})`, 'gi');
  const matches = new Set(uniqueTerms.map((term) => term.toLocaleLowerCase()));

  return text.split(pattern).map((part, index) => (
    matches.has(part.toLocaleLowerCase())
      ? <mark key={`${part}-${index}`}>{part}</mark>
      : part
  ));
}
