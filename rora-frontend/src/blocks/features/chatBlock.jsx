import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../index.css";

/**
 * ChatBlock (core)
 * Modes:
 * - "global": one channel
 * - "threads": list threads -> open thread -> messages
 *
 * Props:
 * - verseId (optional)
 * - mode: "global" | "threads"
 * - data: { channelKey?, threads?, messages? }
 * - behavior: { endpointBase?, channelKey?, autoFetch? }
 *
 * Intents:
 * - OPEN_THREAD { threadId }
 * - CREATE_THREAD { title }
 * - SEND_CHAT_MESSAGE { threadId?, channelKey?, content }
 */
export default function ChatBlock({ verseId: verseIdProp, mode = "global", data, ui, behavior }) {
  const { emitIntent, verseId: verseIdCtx } = useVerse();
  const verseId = verseIdProp || verseIdCtx;

  const [threads, setThreads] = useState(Array.isArray(data?.threads) ? data.threads : []);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [messages, setMessages] = useState(Array.isArray(data?.messages) ? data.messages : []);
  const [text, setText] = useState("");

  const cfg = useMemo(() => ({
    endpointBase: "/verses/chat",
    autoFetch: true,
    channelKey: data?.channelKey || behavior?.channelKey || "global",
    ...behavior,
  }), [behavior, data?.channelKey]);

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "ChatBlock", payload, meta });

  // Fetch threads / messages
  useEffect(() => {
    if (!cfg.autoFetch) return;
    if (!verseId) return;

    let cancelled = false;

    const run = async () => {
      try {
        if (mode === "threads") {
          const res = await axios.get(`${cfg.endpointBase}/threads`, { params: { verseId, channelKey: cfg.channelKey } });
          if (!cancelled) setThreads(res.data.threads || []);
        } else {
          const res = await axios.get(`${cfg.endpointBase}/messages`, { params: { verseId, channelKey: cfg.channelKey } });
          if (!cancelled) setMessages(res.data.messages || []);
        }
      } catch (e) {
        if (!cancelled) console.error("ChatBlock fetch failed:", e);
      }
    };

    // Only fetch if not provided
    const hasProvided = (mode === "threads" ? Array.isArray(data?.threads) : Array.isArray(data?.messages));
    if (!hasProvided) run();

    return () => { cancelled = true; };
  }, [verseId, mode, cfg, data?.threads, data?.messages]);

  const openThread = async (threadId) => {
    setActiveThreadId(threadId);
    handleIntent("OPEN_THREAD", { threadId });

    try {
      const res = await axios.get(`${cfg.endpointBase}/thread`, { params: { verseId, threadId } });
      setMessages(res.data.messages || []);
    } catch (e) {
      console.error("Open thread failed:", e);
    }
  };

  const send = async () => {
    const content = text.trim();
    if (!content) return;

    handleIntent("SEND_CHAT_MESSAGE", {
      threadId: mode === "threads" ? activeThreadId : null,
      channelKey: cfg.channelKey,
      content,
    });

    // Keep it working today
    try {
      await axios.post(`${cfg.endpointBase}/send`, {
        verseId,
        channelKey: cfg.channelKey,
        threadId: mode === "threads" ? activeThreadId : null,
        content,
      });
      setText("");
      // lightweight refresh
      if (mode === "global") {
        const res = await axios.get(`${cfg.endpointBase}/messages`, { params: { verseId, channelKey: cfg.channelKey } });
        setMessages(res.data.messages || []);
      } else if (activeThreadId) {
        const res = await axios.get(`${cfg.endpointBase}/thread`, { params: { verseId, threadId: activeThreadId } });
        setMessages(res.data.messages || []);
      }
    } catch (e) {
      console.error("Send failed:", e);
    }
  };

  return (
    <div className={`chat-block mode-${mode}`}>
      <div className="chat-topbar">
        <h3>{ui?.title || (mode === "threads" ? "Discussion" : "Chat")}</h3>
        <span className="chat-sub">{cfg.channelKey}</span>
      </div>

      {mode === "threads" && (
        <div className="chat-threads">
          {threads.map(t => (
            <button key={t.id} type="button" className={`thread-pill ${t.id === activeThreadId ? "active" : ""}`}
              onClick={() => openThread(t.id)}>
              {t.title}
            </button>
          ))}
          {!threads.length && <p className="muted">No threads yet.</p>}
        </div>
      )}

      <div className="chat-messages">
        {messages.map(m => (
          <div key={m.id} className="chat-msg">
            <span className="chat-handle">@{m.userHandle || "anon"}</span>
            <span className="chat-content">{m.content}</span>
          </div>
        ))}
        {!messages.length && <p className="muted">Say something.</p>}
      </div>

      <div className="chat-footer">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type…" />
        <button type="button" onClick={send}>Send</button>
      </div>
    </div>
  );
}
