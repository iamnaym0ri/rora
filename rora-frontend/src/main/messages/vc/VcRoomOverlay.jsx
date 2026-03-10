import { useCallback, useEffect, useMemo, useState } from "react";
import { Volume2 } from "lucide-react";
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
  const [chatOpen, setChatOpen] = useState(true);
  const [audioGate, setAudioGate] = useState("ok"); // "ok" | "blocked"
  const participantCount = useMemo(() => participants.length, [participants]);

  // Reset audio gate when room changes or overlay closes
  useEffect(() => {
    if (!open || !room) setAudioGate("ok");
  }, [open, room]);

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
    <div className="main-vc-room-overlay" role="dialog" aria-modal="true" aria-label="Voice call room">
      <div className="main-vc-room-shell">
        <VcTopBar
          title={callTitle}
          participantCount={participantCount}
          roomStatus={roomStatus}
          busy={busy}
          canEnd={canEnd}
          showRetry={showRetry}
          onRetry={onRetry}
          onClose={onClose}
          onLeave={onLeave}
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

        <div className="main-vc-room-body">
          <section className="main-vc-room-stage">
            <VcParticipants participants={participants} />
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
