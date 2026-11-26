import { useState } from 'react';
import ScanForm from './components/ScanForm/ScanForm.jsx';
import ScanResult from './components/ScanResult.jsx';

export default function App() {
  const [result, setResult] = useState(null);

  return (
    <main style={{ maxWidth: 760, margin: '32px auto', padding: '0 16px' }}>
      <ScanForm onResult={setResult} />
      <ScanResult result={result} />
    </main>
  );
}