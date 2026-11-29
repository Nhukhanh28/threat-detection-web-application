export default function HowItWorks() {
  const steps = [
    { title: 'Submit', description: 'Enter an email body or SMS message, add optional sender details, or upload a supported file.' },
    { title: 'Analyze', description: 'Our models check messages and file features for phishing, spam, and malware indicators.' },
    { title: 'Get results', description: 'Review the assessment, class probabilities, model signals, and recommended action.' },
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
