export default function CallBanner({
  callNotice,
  realtimeState,
  realtimeEnabled,
  realtimeFallback,
  realtimeDetail,
  showDevRealtimeLabel,
}) {
  const normalizedState = (() => {
    const raw = String(realtimeState || "").trim().toLowerCase();
    if (raw === "on" || raw === "connecting" || raw === "off") return raw;
    if (!realtimeEnabled) return "off";
    if (realtimeFallback) return "off";
    return "connecting";
  })();

  const realtimeLabel = normalizedState === "on"
    ? "Realtime: ON (ws connected + subscribed)"
    : normalizedState === "connecting"
      ? "Realtime: CONNECTING..."
      : "Realtime: OFF (Polling)";

  const realtimeClass = normalizedState === "on"
    ? "main-chat-banner is-ok"
    : normalizedState === "connecting"
      ? "main-chat-banner is-subtle"
      : "main-chat-banner is-warn";

  return (
    <>
      {callNotice ? <div className="main-chat-banner">{callNotice}</div> : null}
      {showDevRealtimeLabel ? (
        <div className={realtimeClass}>
          <span>{realtimeLabel}</span>
          {realtimeDetail ? <small className="main-chat-banner-detail">{realtimeDetail}</small> : null}
        </div>
      ) : null}
    </>
  );
}
