import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Volume2 } from "lucide-react";
import VcTopBar from "./components/VcTopBar.jsx";
import VcParticipants from "./components/VcParticipants.jsx";
import VcControls from "./components/VcControls.jsx";
import VcChatPanel from "./components/VcChatPanel.jsx";
import RemoteAudioRenderer from "./components/RemoteAudioRenderer.jsx";

export default function VcRoomOverlay({
  open = false,
  busy = false,
  canEnd = false,
  room = null,
  roomStatus = "idle",
  participants = [],
  mediaState = { micEnabled: true, camEnabled: false },
  chatMessages = [],
  canChat = false,
  callTitle = "Voice Call",
  profilesByIdentity = null,
  reportContext = null,
  onReport,
  backdropUrl = "",
  errorMessage = "",
  showRetry = false,
  onRetry,
  onClose,
  onEscRequestClose,
  onLeave,
  onEnd,
  onToggleMic,
  onToggleCam,
  onSendChat,
}) {
  const [chatOpen, setChatOpen] = useState(false);
  const [audioGate, setAudioGate] = useState("ok"); // "ok" | "blocked"
  const participantCount = useMemo(() => participants.length, [participants]);

  // Reset audio gate when room changes or overlay closes
  useEffect(() => {
    if (!open || !room) setAudioGate("ok");
  }, [open, room]);

  useEffect(() => {
    if (open) setChatOpen(false);
  }, [open]);

  const onAutoplayBlocked = useCallback(() => setAudioGate("blocked"), []);
  const onAutoplayOk = useCallback(() => setAudioGate("ok"), []);

  const handleEnableAudio = useCallback(async () => {
    if (!room) return;
    try {
      // LiveKit's built-in startAudio resumes the AudioContext and retries playback
      if (typeof room.startAudio === "function") {
        await room.startAudio();
      }
      setAudioGate("ok");
    } catch {
      // Fallback: not much else we can do
    }
  }, [room]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onEscRequestClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEscRequestClose, open]);

  if (!open) return null;

  return (
    <div className="main-vc-room-overlay" role="dialog" aria-modal="true" aria-label={callTitle}
      onMouseDown={event => {
        if (event.target !== event.currentTarget || busy) return;
        if ([...event.currentTarget.querySelectorAll('input,textarea')].some(field => field.value.trim())) return;
        onClose?.();
      }}>
      <div
        className="main-vc-room-shell"
        style={backdropUrl ? { "--vc-room-backdrop": `url(${JSON.stringify(backdropUrl)})` } : undefined}
      >
        <VcTopBar
          title={callTitle}
          participantCount={participantCount}
          roomStatus={roomStatus}
          busy={busy}
          canEnd={canEnd}
          showRetry={showRetry}
          onRetry={onRetry}
          onClose={onClose}
          onEnd={onEnd}
        />

        {audioGate === "blocked" && (
          <div className="main-vc-audio-banner">
            <Volume2 size={14} />
            <span>Audio is blocked by your browser.</span>
            <button type="button" className="main-vc-inline-btn" onClick={handleEnableAudio}>
              Enable audio
            </button>
          </div>
        )}

        {errorMessage ? (
          <div className="main-vc-error-banner" role="status">
            <AlertCircle size={14} />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className={`main-vc-room-body${chatOpen ? " is-chat-open" : ""}`}>
          <section className="main-vc-room-stage">
            <VcParticipants
              participants={participants}
              profilesByIdentity={profilesByIdentity}
              fallbackBackdrop={backdropUrl}
              reportContext={reportContext}
              onReport={onReport}
            />
          </section>
          <VcChatPanel
            open={chatOpen}
            messages={chatMessages}
            canChat={canChat}
            busy={busy}
            onSend={onSendChat}
          />
        </div>

        <VcControls
          mediaState={mediaState}
          busy={busy}
          chatOpen={chatOpen}
          onToggleMic={onToggleMic}
          onToggleCam={onToggleCam}
          onToggleChat={() => setChatOpen((prev) => !prev)}
          onLeave={onLeave}
        />
      </div>

      <RemoteAudioRenderer
        room={room}
        onAutoplayBlocked={onAutoplayBlocked}
        onAutoplayOk={onAutoplayOk}
      />
    </div>
  );
}
