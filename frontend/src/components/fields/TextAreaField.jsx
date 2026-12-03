import { useId } from 'react';

// Textarea with a character counter.
//  - counter turns amber at `warnAt` (or at 90% of `max`) and red above `max`
//  - `warnMessage` is a soft hint shown from `warnAt` on; it never blocks submit
//  - `notice` is another soft hint (e.g. "does not look like English"); it never blocks submit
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
  notice,
  required = false,
}) {
  const id = useId();
  const errorId = `${id}-error`;
  const warnId = `${id}-warn`;
  const noticeId = `${id}-notice`;

  const count = value.length;
  let level = 'ok';
  if (max != null && count > max) level = 'over';
  else if ((warnAt != null && count >= warnAt) || (max != null && count >= max * 0.9)) level = 'warn';
  const showWarn = warnMessage && warnAt != null && count >= warnAt && level !== 'over';

  const describedBy = [error && errorId, showWarn && warnId, notice && noticeId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <label htmlFor={id} className="field__label">
        {label}
        {required && <span className="field__required"> (required)</span>}
      </label>
      <div className="textarea-wrap">
        <textarea
          id={id}
          ref={inputRef}
          name={name}
          value={value}
          rows={rows}
          required={required}
          placeholder={placeholder}
          onChange={onChange}
          onBlur={onBlur}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={describedBy}
        />
      </div>
      {max != null && (
        <span className={`field-counter field-counter--${level}`}>
          {count}/{max}
        </span>
      )}
      {showWarn && (
        <p id={warnId} className="field__warn">
          {warnMessage}
        </p>
      )}
      {notice && !error && (
        <p id={noticeId} className="field__warn field__notice" role="status">
          {notice}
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
