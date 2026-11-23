import { useId, useRef } from 'react';
import { formatBytes } from '../../validation/rules.js';

// The real <input type="file"> is hidden; the visible "Choose file" button opens it
// and is the element that receives focus when validation fails.
export default function FileField({ label, name, value, error, onChange, onBlur, inputRef, accept, hint, children }) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const hiddenInput = useRef(null);
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;

  const handlePick = (e) => {
    const file = e.target.files?.[0] ?? null;
    onChange(file);
    onBlur(); // there is no "blur" for a file dialog, so validate right away
  };

  const handleRemove = () => {
    if (hiddenInput.current) hiddenInput.current.value = ''; // allows re-picking the same file
    onChange(null);
    onBlur();
  };

  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <span className="field__label">{label}</span>
      <div className="file-row">
        <button
          type="button"
          ref={inputRef}
          className="btn btn--secondary"
          onClick={() => hiddenInput.current?.click()}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={describedBy}
        >
          Choose file
        </button>
        <input id={id} ref={hiddenInput} name={name} type="file" accept={accept} onChange={handlePick} hidden tabIndex={-1} />
        {value ? (
          <span className="file-row__name">
            {value.name} <span className="field__hint">({formatBytes(value.size)})</span>
            <button type="button" className="link-btn" onClick={handleRemove} aria-label={`Remove ${value.name}`}>
              Remove
            </button>
          </span>
        ) : (
          <span className="field__hint">No file selected</span>
        )}
      </div>
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={errorId} className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
