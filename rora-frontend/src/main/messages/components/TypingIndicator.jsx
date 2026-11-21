import { typingLabel } from "../lib/typingSignals.js";

// "{name} is typing" with three dots in a wave, centred just above the
// composer (release 2.2.19q, list 01 item 6). Reduced motion: the dots pulse
// in place instead of moving (main.css).
export default function TypingIndicator({ typers }) {
  const label = typingLabel(typers);
  if (!label) return null;
  return (
    <div className="main-chat-typing" role="status" aria-live="polite">
      <span className="main-chat-typing-pill">
        <span className="main-chat-typing-label">{label}</span>
        <span className="main-chat-typing-dots" aria-hidden="true"><i /><i /><i /></span>
      </span>
    </div>
  );
}
