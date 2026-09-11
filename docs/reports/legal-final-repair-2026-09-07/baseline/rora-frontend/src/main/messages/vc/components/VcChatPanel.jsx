import { useMemo, useState } from "react";
import { formatParticipantIdentity } from "../lib/vcFormat.js";

function shortTime(value) {
  if (!value) return "";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export default function VcChatPanel({
  open = true,
  messages = [],
  canChat = false,
  busy = false,
  onSend,
}) {
  const [draft, setDraft] = useState("");
  const safeMessages = useMemo(() => messages.slice(-80), [messages]);

  const submit = async () => {
    const text = String(draft || "").trim();
    if (!text || busy || !canChat) return;
    const result = await onSend?.(text);
    if (result?.ok) setDraft("");
  };

  if (!open) return null;

  return (
    <aside className="main-vc-chat-panel">
      <h4>Room chat</h4>
      {!canChat ? (
        <p className="main-vc-chat-muted">Chat unavailable for this call.</p>
      ) : (
        <>
          <div className="main-vc-chat-list">
            {safeMessages.length === 0 ? (
              <p className="main-vc-chat-muted">No messages yet.</p>
            ) : safeMessages.map((message) => (
              <article key={message.id} className={`main-vc-chat-row${message.mine ? " is-mine" : ""}`}>
                <header>
                  <strong>{formatParticipantIdentity(message.author, message.mine)}</strong>
                  <time>{shortTime(message.ts)}</time>
                </header>
                <p>{message.text}</p>
              </article>
            ))}
          </div>
          <div className="main-vc-chat-compose">
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void submit();
                }
              }}
              placeholder="Send a message..."
            />
            <button type="button" onClick={() => void submit()} disabled={busy || !draft.trim()}>
              Send
            </button>
          </div>
        </>
      )}
    </aside>
  );
}

