// Figma "How it works" panel. Step 2 deliberately says "AI models" and not
// "threat intelligence / suspicious links": the backend only runs our trained
// models, so the text must not promise checks the app does not do.
const STEPS = [
  { title: 'Submit', description: 'Paste a message, enter the sender or upload a file.' },
  { title: 'Analyze', description: 'Our AI models check the content for phishing and malware indicators.' },
  { title: 'Get results', description: 'See a detailed report with risk level and recommended actions.' },
];

export default function HowItWorks() {
  return (
    <section className="guide-card" aria-labelledby="how-it-works-title">
      <h2 id="how-it-works-title">How it works</h2>
      <ol className="guide-steps">
        {STEPS.map(({ title, description }, index) => (
          <li key={title}>
            <span className="guide-steps__number" aria-hidden="true">{index + 1}</span>
            <div>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
