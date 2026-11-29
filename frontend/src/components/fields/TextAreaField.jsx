import { useId } from 'react';

// Textarea with a live character counter.
//  - counter turns amber at `warnAt` (or at 90% of `max`) and red above `max`
//  - `warnMessage` is a soft hint shown from `warnAt` on; it never blocks submit
//  - `hint` is optional help text shown under the box
// There is deliberately no maxLength attribute: pasted text must not be cut silently,
// the validation rule reports the problem instead.
export default function TextAreaField({
  label,
  name,
  value,
  error,
  onChange,
  onBlur,
  inputRef,
  placeholder,
  rows = 10,
  max,
  warnAt,
  warnMessage,
  hint,
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const warnId = `${id}-warn`;
  const hintId = `${id}-hint`;

  const count = value.length;
  let level = 'ok';
  if (max != null && count > max) level = 'over';
  else if ((warnAt != null && count >= warnAt) || (max != null && count >= max * 0.9)) level = 'warn';
  const showWarn = warnMessage && warnAt != null && count >= warnAt && level !== 'over';

  const describedBy = [error && errorId, showWarn && warnId, hint && hintId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <label htmlFor={id} className="field__label">
        {label}
      </label>
      <div className="textarea-wrap">
        <textarea
          id={id}
          ref={inputRef}
          name={name}
          value={value}
          rows={rows}
          placeholder={placeholder}
          onChange={onChange}
          onBlur={onBlur}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={describedBy}
        />
        {max != null && (
          <span className={`counter counter--${level}`}>
            {count}/{max}
          </span>
        )}
      </div>
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {showWarn && (
        <p id={warnId} className="field__warn">
          {warnMessage}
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
