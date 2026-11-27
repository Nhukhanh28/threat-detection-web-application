export default function HowItWorks() {
  const steps = [
    { title: 'Submit', description: 'Paste a message, enter the sender, or upload a file.' },
    { title: 'Analyze', description: 'Our models check for phishing and malware indicators.' },
    { title: 'Get results', description: 'Review the risk level, probabilities, and recommended action.' },
  ];

  return (
    <section className="guide-card" aria-labelledby="how-it-works-title">
      <h2 id="how-it-works-title">How it works</h2>
      <ol className="guide-steps">
        {steps.map(({ title, description }, index) => (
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
