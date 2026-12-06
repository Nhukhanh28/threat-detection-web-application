import { useCallback, useRef, useState } from 'react';
import { ScanContext } from './scanContext.js';

// Shares the scan being submitted ("draft") between the New Scan form and the scanning popup.
// The form also registers a handler here, so the popup can send a rejected input back to it:
// the message then appears under the field that needs fixing (see ScanForm and ScanProcessing).
export function ScanProvider({ children }) {
  const [draft, setDraft] = useState(null);
  const formErrorHandler = useRef(null);

  const registerFormErrors = useCallback((handler) => {
    formErrorHandler.current = handler;
  }, []);

  // tab: 'email' | 'sms' | 'malware'; fields: { fieldName: message }
  const showFormErrors = useCallback((tab, fields) => {
    formErrorHandler.current?.(tab, fields);
  }, []);

  return (
    <ScanContext.Provider value={{ draft, setDraft, registerFormErrors, showFormErrors }}>
      {children}
    </ScanContext.Provider>
  );
}
