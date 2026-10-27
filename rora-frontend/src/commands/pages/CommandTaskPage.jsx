import { useEffect, useId, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './commandTaskPage.css';

// Page primitives inherit the active Verse's tokens. They own no authority,
// network, route or mutation; callers supply only values they may disclose.
export function CommandTaskPage({ title, description, onBack, children, actions, ...props }) {
  const heading = useRef(null);
  const id = useId();
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [title]);
  return <section className="cp-task-page" aria-labelledby={id} {...props}>
    <header className="cp-task-heading">
      {onBack && <button type="button" className="cp-task-icon" aria-label="Back" onClick={onBack}><ChevronLeft size={22} aria-hidden="true" /></button>}
      <h2 id={id} ref={heading} tabIndex={-1}>{title}</h2>
      {actions}
    </header>
    {description && <p className="cp-task-description">{description}</p>}
    {children}
  </section>;
}

export function CommandTaskGroup({ title, children }) {
  const id = useId();
  return <section className="cp-task-group" aria-labelledby={title ? id : undefined}>
    {title && <h3 id={id}>{title}</h3>}
    <div className="cp-task-rows">{children}</div>
  </section>;
}

export function CommandTaskRow({ label, value, description, onOpen, disabled = false, ...props }) {
  const Content = <><span className="cp-task-row-content"><span className="cp-task-row-label">{label}</span>
    {value != null && <span className="cp-task-value">{value}</span>}
    {description && <span className="cp-task-row-description">{description}</span>}</span>
    {onOpen && <ChevronRight size={20} aria-hidden="true" />}</>;
  return onOpen
    ? <button type="button" className="cp-task-row" onClick={onOpen} disabled={disabled} {...props}>{Content}</button>
    : <div className="cp-task-row" {...props}>{Content}</div>;
}

export function CommandTaskState({ state, title, children, onRetry }) {
  return <div className="cp-task-state" data-state={state} role={state === 'denied' || state === 'error' ? 'alert' : 'status'}>
    <strong>{title}</strong>{children && <p>{children}</p>}
    {onRetry && state !== 'denied' && <button type="button" onClick={onRetry}>Try again</button>}
  </div>;
}
