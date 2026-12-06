import { useEffect, useState } from 'react';
import './ScanProgress.css';

const STEPS = [
  { label: 'Validating Input' },
  { label: 'AI Analysis' },
  { label: 'Detecting Threats' },
  { label: 'Preparing Report' },
];

const SLOW_AFTER_MS = 10000;

// Animated scanning steps, shown inside the ScanProcessing popup. titleId names the dialog.
export default function ScanProgress({ titleId }) {
  const [activeStep, setActiveStep] = useState(1);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    // Timers advance the visual stages independently of the actual scan request.
    const detectionTimer = setTimeout(() => setActiveStep(2), 1500);
    const reportTimer = setTimeout(() => setActiveStep(3), 3500);
    // The first scan after the backend starts loads the models, which can take a while
    const slowTimer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);

    return () => {
      clearTimeout(detectionTimer);
      clearTimeout(reportTimer);
      clearTimeout(slowTimer);
    };
  }, []);

  return (
    <section className="scan-progress" aria-busy="true">
      <section className="scan-progress__card" aria-live="polite">
        <div className="scan-progress__spinner" aria-hidden="true">
          <svg viewBox="0 0 64 48">
            <rect x="11" y="7" width="42" height="34" rx="5" />
            <path d="m15 12 17 13 17-13M5 13h4M3 22h6M5 31h4" />
          </svg>
        </div>
        <h2 id={titleId}>Scanning Your Submission...</h2>
        <p className="scan-progress__description">
          Our AI system is analyzing your email, SMS or file for
          <br className="scan-progress__desktop-break" /> phishing, spam and malware indicators.
        </p>

        <ol className="scan-progress__steps">
          {STEPS.map((step, index) => {
            const isComplete = index < activeStep;
            const isActive = index === activeStep;

            return (
              <li
                key={step.label}
                className={`scan-progress__step${isComplete ? ' scan-progress__step--complete' : ''}${isActive ? ' scan-progress__step--active' : ''}`}
              >
                <span className="scan-progress__step-icon" aria-hidden="true">
                  {index === 0 ? '✓' : index === 1 ? '⌘' : index === 2 ? '◇' : '▤'}
                </span>
                <span className="scan-progress__step-label">{step.label}</span>
                <span className="scan-progress__step-status">
                  {isComplete ? 'Completed' : isActive ? 'In Progress' : 'Waiting...'}
                </span>
              </li>
            );
          })}
        </ol>

        <p className="scan-progress__notice" role="status">
          <span aria-hidden="true">i</span>
          {slow
            ? 'Still working. The first scan after the server starts can take up to a minute while the models load.'
            : 'This usually takes a few seconds. Please do not close this page.'}
        </p>
      </section>
    </section>
  );
}
