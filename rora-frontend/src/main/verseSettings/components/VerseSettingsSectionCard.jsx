import LoadingState from "../../../components/LoadingState.jsx";

// Release 2.2.19 (owner item 19): each section shows its own reads' state (lib/sectionLoads.js) in place of its body:
// a spinner while they load, or the error with a Retry for exactly what failed. One section failing never blanks
// another. `variant="panel"` is for a section whose body is a form rather than a list of switch rows: it gets inner
// padding and spacing instead of the grouped list's edge-to-edge rows.
export default function VerseSettingsSectionCard({
  id,
  sectionKey,
  title,
  description,
  innerRef,
  variant = "rows",
  loadState = null,
  onRetry,
  children,
}) {
  const status = loadState?.status || "ready";
  return (
    <section
      id={id}
      ref={innerRef}
      data-verse-settings-section={sectionKey}
      className={`main-verse-root-card is-${variant}`}
      aria-labelledby={`${id}-title`}
      aria-busy={status === "loading" ? "true" : undefined}
    >
      <div className="main-verse-root-card-head">
        <h2 id={`${id}-title`} className="main-verse-root-card-title">
          {title}
        </h2>
        {description ? <p className="main-verse-root-card-description">{description}</p> : null}
      </div>
      <div className="main-verse-root-card-body">
        {status === "loading" ? (
          <div className="main-verse-settings-state is-loading">
            <LoadingState />
          </div>
        ) : status === "error" ? (
          <div className="main-verse-settings-state is-error" role="alert">
            <p>{loadState.error || "This section could not be loaded."}</p>
            <button type="button" className="main-verse-settings-inline-btn" onClick={() => onRetry?.(loadState.retry)}>
              Retry
            </button>
          </div>
        ) : children}
      </div>
    </section>
  );
}
