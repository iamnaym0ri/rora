import { useEffect, useRef } from "react";
import { Mic, MicOff, Video, VideoOff } from "lucide-react";
import { formatParticipantIdentity } from "../lib/vcFormat.js";

function VideoTile({ track, muted = false }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!track || !el) return undefined;
    try {
      track.attach(el);
    } catch {
      return undefined;
    }
    return () => {
      try {
        track.detach(el);
      } catch {
        // no-op
      }
    };
  }, [track]);

  return <video ref={ref} autoPlay playsInline muted={muted} className="main-vc-participant-video" />;
}

export default function VcParticipants({ participants = [] }) {
  if (!participants.length) {
    return (
      <div className="main-vc-participants-empty">
        <p>No one has joined yet.</p>
      </div>
    );
  }

  return (
    <div className="main-vc-participants-grid">
      {participants.map((participant) => {
        const label = formatParticipantIdentity(participant.identity, participant.isLocal);
        return (
          <article
            key={participant.sid}
            className={`main-vc-participant-tile${participant.isSpeaking ? " is-speaking" : ""}`}
          >
            <div className="main-vc-participant-media">
              {participant.videoTrack ? (
                <VideoTile track={participant.videoTrack} muted={participant.isLocal} />
              ) : (
                <div className="main-vc-participant-fallback">
                  {String(label || "U").charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <footer className="main-vc-participant-meta">
              <strong>{label}</strong>
              <div className="main-vc-participant-flags">
                <span className={participant.isMuted ? "is-off" : "is-on"}>
                  {participant.isMuted ? <MicOff size={12} /> : <Mic size={12} />}
                </span>
                <span className={participant.camOn ? "is-on" : "is-off"}>
                  {participant.camOn ? <Video size={12} /> : <VideoOff size={12} />}
                </span>
              </div>
            </footer>
          </article>
        );
      })}
    </div>
  );
}

