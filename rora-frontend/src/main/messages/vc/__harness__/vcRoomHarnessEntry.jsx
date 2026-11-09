// FIXTURE_ONLY: real VC room components with deterministic participant/media
// state. This entry is not referenced by the production application bundle.
/* eslint-disable react-refresh/only-export-components */
import { useState } from "react";
import { createRoot } from "react-dom/client";
import VcRoomOverlay from "../VcRoomOverlay.jsx";
import "../../../../index.css";
import "../../../main.css";

function visual(label, start, end, wide = false) {
  const width = wide ? 1200 : 240;
  const height = wide ? 520 : 240;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${start}"/><stop offset="1" stop-color="${end}"/></linearGradient></defs>
      <rect width="100%" height="100%" fill="url(#g)"/>
      <circle cx="22%" cy="28%" r="18%" fill="rgba(255,255,255,.12)"/>
      <text x="50%" y="55%" text-anchor="middle" fill="white" font-family="Arial" font-size="${wide ? 72 : 58}">${label}</text>
    </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const PROFILES = {
  "user:1001": {
    displayName: "Mori",
    pfp: visual("M", "#311129", "#d24284"),
    banner: visual("Mori", "#180c2c", "#6f2b62", true),
  },
  "user:2001": {
    displayName: "Leah",
    pfp: visual("L", "#0b2840", "#54a4cf"),
    banner: visual("Leah", "#071522", "#245b75", true),
  },
  "user:2002": {
    displayName: "Rin",
    pfp: visual("R", "#30210d", "#db934b"),
    banner: visual("Rin", "#211309", "#89521e", true),
  },
};

const PARTICIPANTS = [
  { sid: "PA_local", identity: "user:1001", isLocal: true, isSpeaking: false, audioLevel: 0, isMuted: false, camOn: false, videoTrack: null },
  { sid: "PA_leah", identity: "user:2001", isLocal: false, isSpeaking: true, audioLevel: .78, isMuted: false, camOn: false, videoTrack: null },
  { sid: "PA_rin", identity: "user:2002", isLocal: false, isSpeaking: false, audioLevel: 0, isMuted: true, camOn: false, videoTrack: null },
];

function VcRoomHarness() {
  const [mediaState, setMediaState] = useState({ micEnabled: true, camEnabled: false });
  // ?error=<text>&retry=1 shows the call notice island (CallNoticeIsland.jsx).
  const query = new URLSearchParams(window.location.search);
  const [errorMessage, setErrorMessage] = useState(query.get("error") || "");
  return (
    <main data-role="vc-room-harness">
      <VcRoomOverlay
        open
        canEnd
        roomStatus="connected"
        participants={PARTICIPANTS}
        mediaState={mediaState}
        chatMessages={[
          { id: "m1", author: "user:2001", text: "the room looks good", ts: "2026-08-31T18:15:00Z", mine: false },
        ]}
        canChat
        callTitle="Voice Call — Late night boards"
        profilesByIdentity={PROFILES}
        backdropUrl={PROFILES["user:2001"].banner}
        errorMessage={errorMessage}
        showRetry={query.get("retry") === "1"}
        onRetry={() => setErrorMessage("")}
        onDismissError={() => setErrorMessage("")}
        onClose={() => {}}
        onEscRequestClose={() => {}}
        onLeave={() => {}}
        onEnd={() => {}}
        onToggleMic={() => setMediaState((state) => ({ ...state, micEnabled: !state.micEnabled }))}
        onToggleCam={() => setMediaState((state) => ({ ...state, camEnabled: !state.camEnabled }))}
        onSendChat={async () => ({ ok: true })}
      />
    </main>
  );
}

createRoot(document.getElementById("vc-room-harness-root")).render(<VcRoomHarness />);
