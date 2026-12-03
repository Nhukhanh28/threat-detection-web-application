import { unknownSummary } from '../../lib/fileResult.js';

// Warns when the uploaded CSV/JSON had feature names the model does not know. They were
// dropped, and every model feature that was not supplied counted as 0, which can push the
// verdict either way, so the user should check the column names.
export default function UnknownFeaturesNotice({ names }) {
  const { total, shown, hidden } = unknownSummary(names);
  if (!total) return null;

  return (
    <aside className="unknown-features" role="note" aria-labelledby="unknown-features-title">
      <h2 id="unknown-features-title">
        {total === 1 ? '1 feature name was not recognised' : `${total} feature names were not recognised`}
      </h2>
      <p>
        The model ignored {total === 1 ? 'it' : 'them'}. Model features that were not in your file counted as 0,
        so the result may not reflect the real file. Check that the names match the model&apos;s feature list.
      </p>
      <ul className="unknown-features__list">
        {shown.map((name) => <li key={name}><code>{name}</code></li>)}
        {hidden > 0 && <li>and {hidden} more</li>}
      </ul>
    </aside>
  );
}
