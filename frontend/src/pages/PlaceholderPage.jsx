import './pages.css';

export default function PlaceholderPage({ title, children }) {
  return (
    <div className="page">
      <header className="page__head">
        <h1>{title}</h1>
      </header>
      <div className="card">
        <p className="page__sub">{children}</p>
      </div>
    </div>
  );
}
