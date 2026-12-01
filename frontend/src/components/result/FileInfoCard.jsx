import { formatBytes } from '../../validation/rules.js';
import { fileDescription } from '../../lib/fileResult.js';

// What was uploaded and how the backend read it. Reopened history scans have no file
// details (uploads are not stored), so those rows say so instead of guessing.
export default function FileInfoCard({ channel, input, result }) {
  const file = input?.file;
  const { type, how } = fileDescription(channel, file?.name);
  const models = Array.isArray(result?.models) ? result.models.map((model) => model.name ?? model.key).join(' + ') : '';

  return (
    <section className="result-panel file-info" aria-labelledby="file-info-title">
      <header className="result-panel__header">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 3h8l4 4v14H6z" />
          <path d="M14 3v5h5M9 13h6M9 17h6" />
        </svg>
        <h2 id="file-info-title">File details</h2>
      </header>
      <dl className="file-info__list">
        <div><dt>Name</dt><dd>{file?.name ?? 'Not stored for reopened scans'}</dd></div>
        <div><dt>Size</dt><dd>{Number.isFinite(file?.size) ? formatBytes(file.size) : 'Not available'}</dd></div>
        <div><dt>Input type</dt><dd>{type}</dd></div>
        <div><dt>How it was read</dt><dd>{how}</dd></div>
        {models && <div><dt>Scored by</dt><dd>{models}</dd></div>}
      </dl>
    </section>
  );
}
