import { useState } from 'react';
import { ScanContext } from './scanContext.js';

export function ScanProvider({ children }) {
  const [draft, setDraft] = useState(null);

  return (
    <ScanContext.Provider value={{ draft, setDraft }}>
      {children}
    </ScanContext.Provider>
  );
}
