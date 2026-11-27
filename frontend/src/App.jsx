import ScanForm from './components/ScanForm/ScanForm.jsx';

// Minimal host for trying the form. Replace console.log with navigation to your results page.
export default function App() {
    return (
        <main style={{ maxWidth: 760, margin: '32px auto', padding: '0 16px' }}>
            <ScanForm onResult={(result, kind) => console.log('scan result', kind, result)} />
        </main>
    );
}