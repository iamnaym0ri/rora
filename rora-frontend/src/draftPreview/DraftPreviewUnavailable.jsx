// The one page for every link that cannot be read — expired, discarded,
// claimed, unknown or malformed look identical, exactly as the server answers
// them. A network failure gets a retry instead, because that one is not final.

export default function DraftPreviewUnavailable({ onRetry = null }) {
  return (
    <main className="dp-state" data-role="draft-preview-unavailable">
      <div className="dp-state-card">
        <span className="dp-wordmark" aria-hidden="true">RORA</span>
        <h1>{onRetry ? "This preview could not be loaded" : "This preview is no longer available"}</h1>
        <p>
          {onRetry
            ? "Check your connection and try again."
            : "The link may have expired or been withdrawn."}
        </p>
        <div className="dp-state-rule" aria-hidden="true" />
        {onRetry
          ? <button type="button" className="dp-state-link" onClick={onRetry}>Try again</button>
          : <a className="dp-state-link" href="/">Visit Rora</a>}
      </div>
    </main>
  );
}
