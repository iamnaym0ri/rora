import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";

export default function MessagingBlock({ verseId, mode = "dm", height = "400px" }) {
  const { emitIntent } = useVerse();
  const [threads, setThreads] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [message, setMessage] = useState("");

  const handleIntent = (type, payload = {}, meta = {}) => {
    emitIntent({ type, from: "MessagingBlock", payload, meta });
  };

  const activeThread = useMemo(
    () => threads.find(t => t.id === activeThreadId) || null,
    [threads, activeThreadId]
  );

  useEffect(() => {
    if (!verseId) return;

    let cancelled = false;

    axios
      .get(`/verses/messages?verseId=${verseId}`)
      .then(res => {
        if (!cancelled) setThreads(res.data.threads || []);
      })
      .catch(err => {
        if (!cancelled) console.error("Failed to load messages:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [verseId]);

  const onSelectThread = (t) => {
    setActiveThreadId(t.id);
    handleIntent("OPEN_THREAD", { threadId: t.id });
  };

  const onSend = async () => {
    if (!activeThreadId) return;
    const content = message.trim();
    if (!content) return;

    // Emit intent (VerseNav can later centralize sending)
    handleIntent("SEND_MESSAGE", { threadId: activeThreadId, content });

    // Keep local send for now so it actually works today
    try {
      await axios.post(`/verses/messages/send`, {
        verseId,
        threadId: activeThreadId,
        content,
      });
      setMessage("");
      // Optional: refetch or optimistic append later
    } catch (e) {
      console.error("Send failed", e);
    }
  };

  return (
    <div className={`v-messaging mode-${mode}`} style={{ display: "flex", height }}>
      <aside style={{ width: "30%", borderRight: "1px solid rgba(255,255,255,.08)" }}>
        {threads.map(t => (
          <button
            key={t.id}
            type="button"
            style={{ display: "block", width: "100%", textAlign: "left" }}
            onClick={() => onSelectThread(t)}
          >
            {t.name}
          </button>
        ))}
      </aside>

      <main style={{ flex: 1, padding: "0.75rem" }}>
        {activeThread ? (
          <>
            <div className="messages" style={{ height: "calc(100% - 44px)", overflow: "auto" }}>
              {activeThread.messages?.map(m => (
                <div key={m.id}>{m.content}</div>
              ))}
            </div>

            <div style={{ display: "flex", gap: "0.5rem" }}>
              <input
                style={{ flex: 1 }}
                value={message}
                onChange={e => setMessage(e.target.value)}
                placeholder="Type…"
              />
              <button type="button" onClick={onSend}>Send</button>
            </div>
          </>
        ) : (
          <p>Select a conversation</p>
        )}
      </main>
    </div>
  );
}
