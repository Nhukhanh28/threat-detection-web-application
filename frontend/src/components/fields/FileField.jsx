import { useId, useRef, useState } from 'react';
import { formatBytes } from '../../validation/rules.js';

export default function FileField({
  label, name, value, error, onChange, onBlur, inputRef, accept, hint, dropText, subHint,
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const hiddenInput = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;

  const setFile = (file) => {
    if (!file) return;
    onChange(file);
    onBlur();
  };

  const handlePick = (e) => {
    setFile(e.target.files?.[0] ?? null);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    setFile(e.dataTransfer.files?.[0] ?? null);
  };

  const handleRemove = () => {
    onChange(null);
    onBlur();
  };

  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <span className="field__label">{label}</span>
      <input
        id={id}
        ref={hiddenInput}
        name={name}
        type="file"
        accept={accept}
        onChange={handlePick}
        hidden
        tabIndex={-1}
      />
      <div
        className={`file-dropzone${isDragging ? ' file-dropzone--active' : ''}`}
        onDragEnter={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setIsDragging(false);
        }}
        onDrop={handleDrop}
      >
        <svg className="file-dropzone__icon" viewBox="0 0 48 48" aria-hidden="true">
          <path d="M15 31a9 9 0 0 1-1-18 12 12 0 0 1 23 3 8 8 0 0 1-1 16" />
          <path d="M24 39V23m-7 7 7-7 7 7" />
        </svg>
        <strong>{dropText ?? 'Drag and drop a file here'}</strong>
        <span>or</span>
        <button
          type="button"
          ref={inputRef}
          className="link-btn file-dropzone__browse"
          onClick={() => hiddenInput.current?.click()}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={describedBy}
        >
          click to browse
        </button>
        {subHint && <span className="field__hint">{subHint}</span>}
      </div>
      {value && (
        <div className="file-row file-row__selected">
          <span className="file-row__name">
            <strong>{value.name}</strong>
            <span className="field__hint">{formatBytes(value.size)}</span>
          </span>
          <button type="button" className="link-btn" onClick={handleRemove} aria-label={`Remove ${value.name}`}>
            Remove
          </button>
        </div>
      )}
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
