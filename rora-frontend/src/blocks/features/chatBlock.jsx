import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function ChatBlock({ verseId: verseIdProp, mode = "global", data, ui, behavior }) {
  const { emitIntent, verseId: verseIdCtx, routeState } = useVerse();
  const verseId = verseIdProp || verseIdCtx;

  const [threads, setThreads] = useState(Array.isArray(data?.threads) ? data.threads : []);
  const [activeThreadId, setActiveThreadId] = useState(null);
  const [messages, setMessages] = useState(Array.isArray(data?.messages) ? data.messages : []);
  const [text, setText] = useState("");

  const rooms = Array.isArray(data?.rooms) ? data.rooms : [];

  const roomFromRoute = routeState?.chatRoom?.channelKey || null;
  const roomLabelFromRoute = routeState?.chatRoom?.label || null;

  const cfg = useMemo(() => ({
    endpointBase: "/verses/chat",
    autoFetch: true,
    channelKey: roomFromRoute || data?.channelKey || behavior?.channelKey || "global",
    ...behavior,
  }), [behavior, data?.channelKey, roomFromRoute]);

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "ChatBlock", payload, meta });

  useEffect(() => {
    if (mode === "lobby") return;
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

    try {
      await axios.post(`${cfg.endpointBase}/send`, {
        verseId,
        channelKey: cfg.channelKey,
        threadId: mode === "threads" ? activeThreadId : null,
        content,
      });
      setText("");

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

  //LOBBY MODE
  if (mode === "lobby") {
    const preview = Array.isArray(data?.messages)
      ? data.messages
      : [
          { id: "p1", userHandle: "void", content: "Drop your top 3 pins today." },
          { id: "p2", userHandle: "dust", content: "Soft grunge fits > everything." },
          { id: "p3", userHandle: "grain", content: "Industrial palette: black/steel/ash." },
        ];

    const openRoom = (room) => {
      handleIntent("OPEN_CHAT_ROOM", { channelKey: room.key, label: room.label });
    };

    return (
      <div className="chat-block mode-lobby">
        <div className="chat-topbar">
          <div className="chat-titlewrap">
            <h3>{ui?.title || "Vibe Chat"}</h3>
            <p className="chat-subline">{ui?.subtitle || "Rooms"}</p>
          </div>
        </div>

        <div className="chat-lobby">
          <div className="chat-rooms">
            {rooms.map((r) => (
              <button key={r.key} type="button" className="room-tile" onClick={() => openRoom(r)}>
                <div className="room-top">
                  <span className="room-name">{r.label}</span>
                  <span className="room-count">{r.active ?? ""}</span>
                </div>
                <div className="room-desc">{r.desc}</div>
                <div className="room-key">{r.key}</div>
              </button>
            ))}
            {rooms.length === 0 && <p className="muted">No rooms configured.</p>}
          </div>

          <div className="chat-preview">
            <div className="preview-head">
              <span className="preview-title">Preview</span>
              <span className="preview-room">{roomLabelFromRoute || cfg.channelKey}</span>
            </div>

            <div className="chat-messages preview-list">
              {preview.slice(0, 6).map((m) => (
                <div key={m.id} className="chat-msg">
                  <span className="chat-handle">@{m.userHandle || "anon"}</span>
                  <span className="chat-content">{m.content}</span>
                </div>
              ))}
            </div>

            <button type="button" className="enter-room" onClick={() => handleIntent("OPEN_CHAT_ROOM", { channelKey: cfg.channelKey, label: roomLabelFromRoute })}>
              Enter Room
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`chat-block mode-${mode}`}>
      <div className="chat-topbar">
        <h3>{ui?.title || (mode === "threads" ? "Discussion" : "Chat")}</h3>
        <span className="chat-sub">{cfg.channelKey}</span>
      </div>

      {mode === "threads" && (
        <div className="chat-threads">
          {threads.map(t => (
            <button
              key={t.id}
              type="button"
              className={`thread-pill ${t.id === activeThreadId ? "active" : ""}`}
              onClick={() => openThread(t.id)}
            >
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
