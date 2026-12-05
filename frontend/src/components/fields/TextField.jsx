import { useId } from 'react';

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
  maxLength,
  hint,
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  // Connect validation and hint text to the input for assistive technologies.
  const describedBy = [error && errorId, hint && hintId].filter(Boolean).join(' ') || undefined;
  const count = typeof value === 'string' ? value.length : 0;
  // Surface a warning near the limit before the browser or validation rejects an over-limit value.
  let countLevel = 'ok';
  if (maxLength != null && count > maxLength) countLevel = 'over';
  else if (maxLength != null && count >= maxLength * 0.9) countLevel = 'warn';

  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <label htmlFor={id} className="field__label">
        {label}
        {optional && <span className="field__optional"> (optional)</span>}
      </label>
      <input
        id={id}
        ref={inputRef}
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
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {maxLength != null && (
        <span className={`field-counter field-counter--${countLevel}`}>
          {count}/{maxLength}
        </span>
      )}
      {error && (
        <p id={errorId} className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
