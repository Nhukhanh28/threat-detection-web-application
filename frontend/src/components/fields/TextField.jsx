import { useId, useRef } from 'react';

// Small outline icons shown inside the input (Figma: person for Sender, calendar for dates)
const ICONS = {
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
};

export default function TextField({
  label,
  name,
  value,
  error,
  onChange,
  onBlur,
  inputRef,
  type = 'text',
  placeholder,
  optional = false,
  max,
  hint,
  icon,
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;
  const localRef = useRef(null);
  const isDate = type === 'date' || type === 'datetime-local';

  // Keep our own reference (for the date picker) and still give the form hook its reference
  const setRefs = (el) => {
    localRef.current = el;
    if (typeof inputRef === 'function') inputRef(el);
  };

  const iconSvg = icon && ICONS[icon] && (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="input-icon__svg">
      {ICONS[icon]}
    </svg>
  );

  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <label htmlFor={id} className="field__label">
        {label}
        {optional && <span className="field__optional"> (optional)</span>}
      </label>
      <div className={`input-wrap${icon ? ' input-wrap--icon' : ''}`}>
        {iconSvg &&
          (isDate ? (
            // The calendar icon opens the browser's date picker (replaces the browser's own icon)
            <button
              type="button"
              className="input-icon input-icon--button"
              tabIndex={-1}
              aria-label="Open date picker"
              onClick={() => localRef.current?.showPicker?.()}
            >
              {iconSvg}
            </button>
          ) : (
            <span className="input-icon">{iconSvg}</span>
          ))}
        <input
          id={id}
          ref={setRefs}
          name={name}
          type={type}
          value={value}
          max={max}
          placeholder={placeholder}
          onChange={onChange}
          onBlur={onBlur}
          autoComplete="off"
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={describedBy}
        />
      </div>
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
