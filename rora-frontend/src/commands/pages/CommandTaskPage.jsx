import { useContext, useEffect, useId, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { VerseContext } from '../../verseContext.js';
import { verseSubtitle } from './commandPageTitle.js';
import { CommandPanelPageContext } from './commandPanelPageContext.js';
import './commandTaskPage.css';

// Page primitives inherit the active Verse's tokens. They own no authority,
// network, route or mutation; callers supply only values they may disclose.
// On the phone Command Panel the visible Back is hidden (owner, 27 Oct): the
// page's own Back stays registered with native Back and the edge swipe.
// `leading` sits before the title (a member's picture) and `meta` under it.
// `verseScoped` prefixes a section's first page with this Verse's name.
export function CommandTaskPage({ title, description, onBack, children, actions, leading, meta, verseScoped = false, ...props }) {
  const heading = useRef(null);
  const id = useId();
  const verse = useContext(VerseContext);
  const panelPage = useContext(CommandPanelPageContext);
  const shown = verseScoped ? verseSubtitle(verse || {}, title) : title;
  const TitleIcon = verseScoped ? panelPage?.icon : null;
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [shown]);
  const titleNode = <h2 id={id} ref={heading} tabIndex={-1}>{shown}{TitleIcon && <TitleIcon className="cp-task-title-icon" size={20} aria-hidden="true" />}</h2>;
  return <section className="cp-task-page" aria-labelledby={id} {...props}>
    <header className="cp-task-heading">
      {onBack && <button type="button" className="cp-task-icon cp-task-back" aria-label="Back" onClick={onBack}><ChevronLeft size={22} aria-hidden="true" /></button>}
      {leading}
      {meta ? <div className="cp-task-heading-text">{titleNode}<span className="cp-task-heading-meta">{meta}</span></div> : titleNode}
      {actions}
    </header>
    {description && <p className="cp-task-description">{description}</p>}
    {children}
  </section>;
}

// `icon` leads a group title (Create +, Manage). `quiet` keeps a count line,
// such as "2 members", in the meta colour.
export function CommandTaskGroup({ title, icon: Icon, quiet = false, children }) {
  const id = useId();
  return <section className="cp-task-group" aria-labelledby={title ? id : undefined}>
    {title && <h3 id={id} data-quiet={quiet ? "true" : undefined}>{Icon && <Icon size={18} aria-hidden="true" />}{title}</h3>}
    <div className="cp-task-rows">{children}</div>
  </section>;
}

export function CommandTaskRow({ label, value, description, onOpen, disabled = false, leading, ...props }) {
  const Content = <>{leading}<span className="cp-task-row-content"><span className="cp-task-row-label">{label}</span>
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
