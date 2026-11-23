// Info banner + Scan Now button shared by all three forms.
// The button stays enabled so clicking it always explains what is wrong;
// it is only disabled while a request is in flight (prevents double submit).
export default function FormFooter({ info, isSubmitting }) {
  return (
    <>
      <div className="banner banner--info">
        <span className="banner__icon" aria-hidden="true">
          i
        </span>
        <span>{info}</span>
      </div>
      <button type="submit" className="btn btn--primary btn--block" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting && <span className="spinner" aria-hidden="true" />}
        {isSubmitting ? 'Scanning…' : 'Scan Now'}
      </button>
    </>
  );
}
