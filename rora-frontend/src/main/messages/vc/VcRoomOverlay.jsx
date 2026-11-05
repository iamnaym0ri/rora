import { useCallback, useEffect, useState } from "react";
import { Volume2 } from "lucide-react";
import CallScene from "./components/CallScene.jsx";
import useCallAudioLevels from "./hooks/useCallAudioLevels.js";
import useCallDeafen from "./hooks/useCallDeafen.js";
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
  const deafen = useCallDeafen(room);
  const levels = useCallAudioLevels(room);
  const [audioError, setAudioError] = useState('');
  const onAudioError = useCallback(() => setAudioError('Could not update call audio. Rejoin to try again.'), []);
  useEffect(() => setAudioError(''), [room]);
  const [audioGate, setAudioGate] = useState("ok"); // "ok" | "blocked"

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

  // Minimize hides the scene, not remote audio or the local deafen state.
  if (!open) return <RemoteAudioRenderer room={room} deafened={deafen.deafened}
    outputVolume={levels.output} participantVolumes={levels.people} mutedParticipants={levels.muted} onError={onAudioError}
    onAutoplayBlocked={onAutoplayBlocked} onAutoplayOk={onAutoplayOk} />;

  return (
    <div className="main-vc-room-overlay" role="dialog" aria-modal="true" aria-label={callTitle}
      onMouseDown={event => {
        if (event.target !== event.currentTarget || busy) return;
        if ([...event.currentTarget.querySelectorAll('input,textarea')].some(field => field.value.trim())) return;
        onClose?.();
      }}>
      <CallScene participants={participants.map(p => ({ ...p, deafened: p.isLocal ? deafen.deafened : deafen.peers.get(p.sid)?.deafened ?? null }))}
        profilesByIdentity={profilesByIdentity} mediaState={{ ...mediaState, deafened: deafen.deafened }}
        busy={busy || deafen.busy} title={callTitle} status={roomStatus}
        volume={levels.output} onVolume={levels.setOutput} participantVolumes={levels.people}
        mutedParticipants={levels.muted} onParticipantVolume={levels.setPerson} onParticipantMute={levels.togglePerson}
        error={errorMessage || deafen.error || audioError} onRetry={showRetry ? onRetry : undefined}
        onMic={onToggleMic} onCamera={onToggleCam} onDeafen={deafen.toggle}
        onEnd={onLeave} onMinimize={onClose} onReport={onReport} reportContext={reportContext}>
        {canEnd ? <button disabled={busy} onClick={onEnd}>End for everyone</button> : null}
        <button onClick={() => setChatOpen(value => !value)}>Chat</button>
        <VcChatPanel open={chatOpen} messages={chatMessages} canChat={canChat} busy={busy} onSend={onSendChat} />
      </CallScene>
      {audioGate === "blocked" && !deafen.deafened ? <div className="call-error"><Volume2 size={14} /><span>Audio is blocked by your browser.</span><button onClick={handleEnableAudio}>Enable audio</button></div> : null}

      <RemoteAudioRenderer
        room={room}
        deafened={deafen.deafened}
        outputVolume={levels.output} participantVolumes={levels.people} mutedParticipants={levels.muted} onError={onAudioError}
        onAutoplayBlocked={onAutoplayBlocked}
        onAutoplayOk={onAutoplayOk}
      />
    </div>
  );
}
