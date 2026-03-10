import { MessageSquareText, Mic, MicOff, Video, VideoOff } from "lucide-react";

export default function VcControls({
  mediaState,
  busy = false,
  chatOpen = true,
  onToggleMic,
  onToggleCam,
  onToggleChat,
}) {
  return (
    <div className="main-vc-controls">
      <button
        type="button"
        className={`main-vc-control-btn${mediaState?.micEnabled ? " is-active" : " is-danger"}`}
        onClick={onToggleMic}
        disabled={busy}
      >
        {mediaState?.micEnabled ? <Mic size={14} /> : <MicOff size={14} />}
        {mediaState?.micEnabled ? "Mic on" : "Mic off"}
      </button>

      <button
        type="button"
        className={`main-vc-control-btn${mediaState?.camEnabled ? " is-active" : ""}`}
        onClick={onToggleCam}
        disabled={busy}
      >
        {mediaState?.camEnabled ? <Video size={14} /> : <VideoOff size={14} />}
        {mediaState?.camEnabled ? "Cam on" : "Cam off"}
      </button>

      <button
        type="button"
        className={`main-vc-control-btn${chatOpen ? " is-active" : ""}`}
        onClick={onToggleChat}
      >
        <MessageSquareText size={14} />
        Chat
      </button>
    </div>
  );
}

