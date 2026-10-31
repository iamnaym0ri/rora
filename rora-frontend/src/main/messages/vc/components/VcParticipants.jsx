import { useEffect, useRef } from "react";
import { Mic, MicOff, Video, VideoOff } from "lucide-react";
import { formatParticipantIdentity } from "../lib/vcFormat.js";
import { resolveCallProfile } from "../lib/vcProfile.js";
import { callReportSubject } from "../lib/callReportSubject.js";
import "./callReport.css";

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

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted={muted}
      className={`main-vc-participant-video${muted ? " is-local" : ""}`}
    />
  );
}

export default function VcParticipants({
  participants = [],
  profilesByIdentity = null,
  fallbackBackdrop = "",
  reportContext = null,
  onReport,
}) {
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
        const profile = resolveCallProfile(profilesByIdentity, participant);
        const label = profile.displayName
          || participant.name
          || formatParticipantIdentity(participant.identity, participant.isLocal);
        const backdrop = profile.banner || fallbackBackdrop || profile.avatar;
        const reportSubject = onReport ? callReportSubject(participant, reportContext, profilesByIdentity) : null;
        const mediaStyle = backdrop
          ? { backgroundImage: `linear-gradient(180deg, rgba(2, 3, 6, .28), rgba(2, 3, 6, .82)), url(${JSON.stringify(backdrop)})` }
          : undefined;
        return (
          <article
            key={participant.sid}
            className={`main-vc-participant-tile${participant.isSpeaking ? " is-speaking" : ""}`}
            aria-label={`${label}${participant.isSpeaking ? " is speaking" : ""}`}
            style={{ "--vc-audio-level": participant.audioLevel || 0 }}
          >
            <div
              className={`main-vc-participant-media${participant.videoTrack ? " has-video" : ""}`}
              style={mediaStyle}
            >
              {participant.videoTrack ? (
                <VideoTile track={participant.videoTrack} muted={participant.isLocal} />
              ) : (
                <div className="main-vc-participant-identity">
                  <div className={`main-vc-speaking-wave${participant.isSpeaking ? " is-active" : ""}`} aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                  {profile.avatar ? (
                    <img
                      src={profile.avatar}
                      alt={`${label} profile`}
                      className="main-vc-participant-avatar"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="main-vc-participant-fallback">
                      {String(label || "U").charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
              )}
            </div>
            <footer className="main-vc-participant-meta">
              <span className="main-vc-participant-name">
                <strong>{label}</strong>
                {participant.isLocal ? <small>You</small> : null}
              </span>
              <div className="main-vc-participant-flags">
                <span className={participant.isMuted ? "is-off" : "is-on"}>
                  {participant.isMuted ? <MicOff size={12} /> : <Mic size={12} />}
                </span>
                <span className={participant.camOn ? "is-on" : "is-off"}>
                  {participant.camOn ? <Video size={12} /> : <VideoOff size={12} />}
                </span>
              </div>
            </footer>
            {reportSubject ? (
              <button type="button" className="main-vc-inline-btn main-vc-participant-report"
                aria-label={`Report ${label}`} onClick={() => onReport(reportSubject)}>Report</button>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
