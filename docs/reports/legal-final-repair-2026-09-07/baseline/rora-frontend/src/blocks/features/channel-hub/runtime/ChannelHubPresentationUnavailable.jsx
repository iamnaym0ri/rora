import "./channelHubPresentationUnavailable.css";

export default function ChannelHubPresentationUnavailable({
  status = "unavailable",
  diagnostic = "canonical_presentation_unavailable",
  onRetry = null,
}) {
  const loading = ["idle", "loading", "refreshing"].includes(status)
    || diagnostic === "canonical_presentation_loading";

  return (
    <section
      className="channel-hub-presentation-state"
      role={loading ? "status" : "alert"}
      aria-live={loading ? "polite" : "assertive"}
      aria-busy={loading ? "true" : undefined}
      data-channel-hub-presentation-state={loading ? "loading" : "unavailable"}
    >
      <div className="channel-hub-presentation-state__mark" aria-hidden="true">
        {loading ? "…" : "!"}
      </div>
      <p className="channel-hub-presentation-state__eyebrow">Channel Hub</p>
      <h1>{loading ? "Preparing Switchboard" : "Switchboard is temporarily unavailable"}</h1>
      <p className="channel-hub-presentation-state__body">
        {loading
          ? "Confirming this Verse’s canonical recipe presentation."
          : "The canonical Channel Hub presentation could not be confirmed. No historical interface has been loaded."}
      </p>
      {!loading && typeof onRetry === "function" && (
        <button type="button" onClick={() => onRetry()}>
          Try again
        </button>
      )}
    </section>
  );
}
