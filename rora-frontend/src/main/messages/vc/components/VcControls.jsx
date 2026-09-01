import { MessageSquareText, Mic, MicOff, PhoneOff, Video, VideoOff } from "lucide-react";

export default function VcControls({
  mediaState,
  busy = false,
  chatOpen = true,
  onToggleMic,
  onToggleCam,
  onToggleChat,
  onLeave,
}) {
  return (
    <div className="main-vc-controls">
      <button
        type="button"
        className={`main-vc-control-btn${mediaState?.micEnabled ? " is-active" : " is-danger"}`}
        onClick={onToggleMic}
        disabled={busy}
        aria-pressed={mediaState?.micEnabled}
        aria-label={mediaState?.micEnabled ? "Mute microphone" : "Turn on microphone"}
      >
        {mediaState?.micEnabled ? <Mic size={14} /> : <MicOff size={14} />}
        <span>{mediaState?.micEnabled ? "Mic on" : "Mic off"}</span>
      </button>

      <button
        type="button"
        className={`main-vc-control-btn${mediaState?.camEnabled ? " is-active" : ""}`}
        onClick={onToggleCam}
        disabled={busy}
        aria-pressed={mediaState?.camEnabled}
        aria-label={mediaState?.camEnabled ? "Turn off camera" : "Turn on camera"}
      >
        {mediaState?.camEnabled ? <Video size={14} /> : <VideoOff size={14} />}
        <span>{mediaState?.camEnabled ? "Cam on" : "Cam off"}</span>
      </button>

      <button
        type="button"
        className={`main-vc-control-btn${chatOpen ? " is-active" : ""}`}
        onClick={onToggleChat}
        aria-pressed={chatOpen}
      >
        <MessageSquareText size={14} />
        <span>Chat</span>
      </button>

      <button
        type="button"
        className="main-vc-control-btn is-hangup"
        onClick={onLeave}
        disabled={busy}
        aria-label="Leave call"
      >
        <PhoneOff size={16} />
        <span>Leave</span>
      </button>
    </div>
  );
}
