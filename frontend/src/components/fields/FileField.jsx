import { useId, useRef, useState } from 'react';
import { formatBytes } from '../../validation/rules.js';

// File picker styled as the Figma drop zone.
// The whole zone is one button: click it, press Enter/Space, or drop a file onto it.
// The chosen file is shown as a card with its size and a remove (x) button.
export default function FileField({
  label, name, value, error, onChange, onBlur, inputRef, accept, supportText, hint,
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const supportId = `${id}-support`;
  const hiddenInput = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const describedBy = [supportText && supportId, error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;

  const openPicker = () => hiddenInput.current?.click();

  const setFile = (file) => {
    if (!file) return;
    onChange(file);
    onBlur();
  };

  const handlePick = (e) => {
    setFile(e.target.files?.[0] ?? null);
    e.target.value = ''; // lets the same file be picked again after removing it
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    setFile(e.dataTransfer.files?.[0] ?? null);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openPicker();
    }
  };

  const handleRemove = () => {
    onChange(null);
    onBlur();
  };

  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <span className="field__label" id={`${id}-label`}>{label}</span>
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
        ref={inputRef}
        role="button"
        tabIndex={0}
        className={`file-dropzone${isDragging ? ' file-dropzone--active' : ''}`}
        aria-labelledby={`${id}-label ${id}-drop`}
        aria-describedby={describedBy}
        aria-invalid={error ? 'true' : 'false'}
        onClick={openPicker}
        onKeyDown={handleKeyDown}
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
          <path d="M15 33a9 9 0 0 1-1-18 12 12 0 0 1 23 3 8 8 0 0 1-1 15" />
          <path d="M24 40V24m-7 7 7-7 7 7" />
        </svg>
        <span className="file-dropzone__title" id={`${id}-drop`}>
          Drag and drop file here
          <br />
          or click to browse
        </span>
        {supportText && (
          <span className="file-dropzone__support" id={supportId}>
            {supportText}
          </span>
        )}
      </div>
      {value && (
        <div className="file-card">
          <span className="file-card__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /> 
              <polyline points="14 2 14 8 20 8" />
            </svg>
          </span>
          <span className="file-card__name">
            <strong>{value.name}</strong>
            <span>{formatBytes(value.size)}</span>
          </span>
          <button type="button" className="file-card__remove" onClick={handleRemove} aria-label={`Remove ${value.name}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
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
