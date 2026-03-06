export default function CallBanner({
  callNotice,
  realtimeEnabled,
  realtimeFallback,
  showDevRealtimeLabel,
}) {
  return (
    <>
      {callNotice ? <div className="main-chat-banner">{callNotice}</div> : null}
      {realtimeEnabled && realtimeFallback ? (
        <div className="main-chat-banner is-warn">Realtime unstable. Polling fallback active.</div>
      ) : null}
      {!realtimeEnabled && showDevRealtimeLabel ? (
        <div className="main-chat-banner is-subtle">Realtime: OFF (Polling)</div>
      ) : null}
    </>
  );
}
