import { ArrowLeft, CircleAlert, Code2, FlaskConical } from 'lucide-react';

export function Issue({ error, retry }) {
  if (!error) return null;
  return <div className="issue" role="alert">
    <CircleAlert size={17} aria-hidden="true" />
    <span>{error.message}</span>
    {retry && <button type="button" className="small secondary" onClick={retry}>Retry</button>}
  </div>;
}

export function Resource({ value, children }) {
  return <>
    {value.loading && <p className="muted" role="status">Loading…</p>}
    <Issue error={value.error} retry={value.refresh} />
    {value.data !== null && children(value.data)}
  </>;
}

export function Back({ onClick, children }) {
  return <button type="button" className="text-button" onClick={onClick}>
    <ArrowLeft size={16} aria-hidden="true" /> {children}
  </button>;
}

export function Brand() {
  return <span className="brand">
    <span className="brand-icon"><Code2 size={21} aria-hidden="true" /></span>
    <span>CodeLab<small>Programming laboratory</small></span>
  </span>;
}

export function ExecutionNotice({ executionAvailable }) {
  if (executionAvailable) return null;
  return <div className="notice"><FlaskConical size={16} aria-hidden="true" />
    Coding and debugging use simulated execution. Prediction grading uses the saved answer key.
  </div>;
}

export function readForm(event) {
  event.preventDefault();
  return new FormData(event.currentTarget);
}
