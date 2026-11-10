import useSharedCallTitle from './hooks/useSharedCallTitle.js';
import useCallInputGain from './hooks/useCallInputGain.js';
import CallBubble from './components/CallBubble.jsx';
import { useCallback, useEffect, useMemo, useState } from "react";
import { Capacitor } from '@capacitor/core';
import CallScene from "./components/CallScene.jsx";
import CallNoticeIsland from './components/CallNoticeIsland.jsx';
import { isCaptureAccessOff } from './lib/callDevice.js';
import { RoraDevice } from '../../../platform/roraDevice.js';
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
  onDismissError,
  onClose,
  onEscRequestClose,
  onLeave,
  onEnd,
  onToggleMic,
  onToggleCam,
  onFlipCamera,
  cameraFacing,
  onSendChat, startedAt, lifecycle, onGoToProfile, onMessage, messageNotice, onRestore,
}) {
  const [chatOpen, setChatOpen] = useState(false);
  const deafen = useCallDeafen(room);
  const levels = useCallAudioLevels(room);
  const input = useCallInputGain(room);
  const sharedTitle = useSharedCallTitle(room, callTitle);
  const people = participants.map(p => ({ ...p, deafened: p.isLocal ? deafen.deafened : deafen.peers.get(p.sid)?.deafened ?? null }));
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

  // One island for the call's errors (owner, 9 Nov 2026), like the message
  // island: swiped up to go away. Turned-off camera or microphone access
  // offers Rora's page in the phone's Settings, the only place to turn it on.
  const errorText = errorMessage || deafen.error || audioError || input.error;
  const notice = useMemo(() => {
    if (audioGate === "blocked" && !deafen.deafened) {
      return { key: 'autoplay', text: 'Audio is blocked by your browser.', action: { label: 'Enable audio', run: handleEnableAudio } };
    }
    if (!errorText) return null;
    const retry = errorText === errorMessage && showRetry && onRetry;
    const settings = !retry && Capacitor.isNativePlatform() && isCaptureAccessOff(errorText);
    return { key: 'error', text: errorText,
      action: retry ? { label: 'Try again', run: onRetry, disabled: busy }
        : settings ? { label: 'Settings', closes: true, run: () => { void Promise.resolve().then(() => RoraDevice.openSettings()).catch(() => {}); } } : null,
      onDismiss: errorText === errorMessage ? onDismissError : errorText === audioError ? () => setAudioError('') : undefined };
  }, [audioGate, audioError, busy, deafen.deafened, errorMessage, errorText, handleEnableAudio, onDismissError, onRetry, showRetry]);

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

  return (
    <>
    <div hidden={!open} style={!open ? { display: 'none' } : undefined} className="main-vc-room-overlay" role="dialog" aria-modal="true" aria-label={callTitle}
      onMouseDown={event => {
        if (event.target !== event.currentTarget || busy) return;
        if ([...event.currentTarget.querySelectorAll('input,textarea')].some(field => field.value.trim())) return;
        onClose?.();
      }}>
      <CallScene participants={people} active={open}
        profilesByIdentity={profilesByIdentity} mediaState={{ ...mediaState, deafened: deafen.deafened }}
        busy={busy || deafen.busy} title={sharedTitle.title} onRename={sharedTitle.rename} startedAt={startedAt} status={roomStatus}
        calling={lifecycle?.state === 'ringing'} waiting={lifecycle?.state === 'waiting'}
        inputVolume={input.level} onInputVolume={input.set} onGoToProfile={onGoToProfile} onMessage={onMessage} messageNotice={messageNotice}
        volume={levels.output} onVolume={levels.setOutput} participantVolumes={levels.people}
        mutedParticipants={levels.muted} onParticipantVolume={levels.setPerson} onParticipantMute={levels.togglePerson}
        onMic={onToggleMic} onCamera={onToggleCam} onDeafen={deafen.toggle} onFlipCamera={onFlipCamera} cameraFacing={cameraFacing}
        onEnd={onLeave} onMinimize={onClose} onReport={onReport} reportContext={reportContext}>
        {canEnd ? <button disabled={busy} onClick={onEnd}>End for everyone</button> : null}
        <button onClick={() => setChatOpen(value => !value)}>Chat</button>
        <VcChatPanel open={chatOpen} messages={chatMessages} canChat={canChat} busy={busy} onSend={onSendChat} />
      </CallScene>
    </div>
      {open ? <CallNoticeIsland notice={notice} /> : null}
      {!open && room ? <CallBubble participants={people} profilesByIdentity={profilesByIdentity} onRestore={onRestore} /> : null}
      <RemoteAudioRenderer
        room={room}
        deafened={deafen.deafened}
        outputVolume={levels.output} participantVolumes={levels.people} mutedParticipants={levels.muted} onError={onAudioError}
        onAutoplayBlocked={onAutoplayBlocked}
        onAutoplayOk={onAutoplayOk}
      />
    </>
  );
}
