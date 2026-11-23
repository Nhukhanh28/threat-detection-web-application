import { useCallback, useRef, useState } from 'react';

// schema: { fieldName: [rule, rule, ...] }  (rules may be async)
// Behaviour:
//  - a field is validated on blur; once touched it re-validates as you type
//  - validateAll() validates everything, marks all fields touched and focuses the first invalid one
//  - stale async results (e.g. a slow file check) are discarded
export default function useFormValidation(schema, initialValues) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const valuesRef = useRef(initialValues); // always the latest values, readable inside async code
  const touchedRef = useRef({});
  const fieldRefs = useRef({});
  const tickets = useRef({});

  const runField = useCallback(
    async (name, snapshot) => {
      const ticket = (tickets.current[name] = (tickets.current[name] ?? 0) + 1);
      let message = null;
      for (const rule of schema[name] ?? []) {
        message = await rule(snapshot[name], snapshot);
        if (message) break;
      }
      if (tickets.current[name] === ticket) {
        setErrors((prev) => ({ ...prev, [name]: message }));
      }
      return message;
    },
    [schema],
  );

  const setValue = useCallback(
    (name, value) => {
      valuesRef.current = { ...valuesRef.current, [name]: value };
      setValues(valuesRef.current);
      if (touchedRef.current[name]) runField(name, valuesRef.current);
    },
    [runField],
  );

  const handleBlur = useCallback(
    (name) => {
      touchedRef.current[name] = true;
      return runField(name, valuesRef.current);
    },
    [runField],
  );

  // Re-run a field's rules only if the user has already touched it
  // (e.g. the file check after the file type changes).
  const revalidate = useCallback(
    (name) => (touchedRef.current[name] ? runField(name, valuesRef.current) : null),
    [runField],
  );

  const validateAll = useCallback(async () => {
    const names = Object.keys(schema);
    names.forEach((n) => {
      touchedRef.current[n] = true;
    });
    const messages = await Promise.all(names.map((n) => runField(n, valuesRef.current)));
    const firstInvalid = names.find((_, i) => messages[i]);
    if (firstInvalid) fieldRefs.current[firstInvalid]?.focus();
    return { valid: !firstInvalid, values: valuesRef.current };
  }, [schema, runField]);

  // Clears errors but keeps the draft values (used when switching tabs).
  const clearErrors = useCallback(() => {
    Object.keys(tickets.current).forEach((n) => {
      tickets.current[n] += 1; // drop in-flight async results
    });
    touchedRef.current = {};
    setErrors({});
  }, []);

  // Show errors returned by the server (HTTP 400/422) on the matching fields.
  const setFieldErrors = useCallback((map) => {
    const names = Object.keys(map).filter((n) => map[n]);
    names.forEach((n) => {
      touchedRef.current[n] = true;
    });
    setErrors((prev) => ({ ...prev, ...map }));
    const first = names.find((n) => fieldRefs.current[n]);
    if (first) fieldRefs.current[first].focus();
  }, []);

  const getFieldProps = (name) => ({
    name,
    value: values[name],
    error: errors[name],
    inputRef: (el) => {
      fieldRefs.current[name] = el;
    },
    // accepts a DOM event or a raw value (e.g. a File)
    onChange: (e) => setValue(name, e && e.target ? e.target.value : e),
    onBlur: () => handleBlur(name),
  });

  return { values, errors, getFieldProps, setValue, revalidate, validateAll, clearErrors, setFieldErrors };
}
