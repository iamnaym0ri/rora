import { useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function ChatBlock({ verseId: verseIdProp, data, ui, behavior }) {
  const { emitIntent, verseId: verseIdCtx, userSubAccount } = useVerse();
  const verseId = verseIdProp || verseIdCtx;

  const channelKey = data?.channelKey || behavior?.channelKey || "global";

  const cfg = useMemo(() => ({
    endpointBase: "/verses/chat",
    autoFetch: behavior?.autoFetch ?? false,
  }), [behavior]);

  const [messages, setMessages] = useState(Array.isArray(data?.messages) ? data.messages : []);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [files, setFiles] = useState([]);
  const [justSentId, setJustSentId] = useState(null);

  const listRef = useRef(null);

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "ChatBlock", payload, meta });

  useEffect(() => {
    if (!cfg.autoFetch) return;
    if (!verseId) return;

    let cancelled = false;

    (async () => {
      try {
        const res = await axios.get(`${cfg.endpointBase}/messages`, {
          params: { verseId, channelKey },
        });
        if (!cancelled) setMessages(res.data.messages || []);
      } catch (e) {
        if (!cancelled) console.error("ChatBlock fetch failed:", e);
      }
    })();

    return () => { cancelled = true; };
  }, [cfg.autoFetch, cfg.endpointBase, verseId, channelKey]);

  useEffect(() => {
    // autoscroll down when messages change
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const onPickFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    if (!picked.length) return;
    setFiles((prev) => [...prev, ...picked]);
    e.target.value = "";
  };

  const removeFile = (idx) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const send = async () => {
    const content = text.trim();
    if (!content && files.length === 0) return;

    const tempId = `tmp-${Date.now()}`;
    const selfHandle = userSubAccount?.profiledata?.username || "me";

    // optimistic append
    const optimistic = {
      id: tempId,
      userHandle: selfHandle,
      content,
      replyToId: replyTo?.id || null,
      replyToSnippet: replyTo?.content ? String(replyTo.content).slice(0, 80) : null,
      createdAt: new Date().toISOString(),
      attachments: files.map((f) => ({ name: f.name, type: f.type })),
      _optimistic: true,
    };

    setMessages((m) => [...m, optimistic]);
    setText("");
    setFiles([]);
    setReplyTo(null);
    setJustSentId(tempId);

    handleIntent("SEND_CHAT_MESSAGE", {
      channelKey,
      content,
      replyToId: optimistic.replyToId,
      attachments: optimistic.attachments,
    });

    // backend later (skip for now if not ready)
    if (!cfg.autoFetch) return;

    try {
      // if you want real uploads later: multipart/form-data
      await axios.post(`${cfg.endpointBase}/send`, {
        verseId,
        channelKey,
        content,
        replyToId: optimistic.replyToId,
      });

      const res = await axios.get(`${cfg.endpointBase}/messages`, {
        params: { verseId, channelKey },
      });
      setMessages(res.data.messages || []);
    } catch (e) {
      console.error("Send failed:", e);
    }
  };

  return (
    <div className="v-chat">
      <div className="v-chat-head">
        <div className="v-chat-title">
          <div className="v-chat-name">{ui?.title || "Chat"}</div>
          <div className="v-chat-sub">{channelKey}</div>
        </div>

        {ui?.showLeave && (
          <button
            type="button"
            className="v-chat-leave"
            onClick={() => handleIntent("LEAVE_CHAT_ROOM")}
          >
            Leave
          </button>
        )}
      </div>

      <div className="v-chat-list" ref={listRef}>
        {messages.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`v-chat-msg ${m.id === justSentId ? "is-justsent" : ""}`}
            onClick={() => setReplyTo(m)}
            title="Click to reply"
          >
            <div className="v-chat-meta">
              <span className="v-chat-handle">@{m.userHandle || "anon"}</span>
              <span className="v-chat-time">
                {m.createdAt ? new Date(m.createdAt).toLocaleTimeString() : ""}
              </span>
            </div>

            {m.replyToSnippet && (
              <div className="v-chat-reply">
                Replying to: <span className="v-chat-reply-snippet">{m.replyToSnippet}</span>
              </div>
            )}

            {m.content && <div className="v-chat-text">{m.content}</div>}

            {Array.isArray(m.attachments) && m.attachments.length > 0 && (
              <div className="v-chat-attachments">
                {m.attachments.map((a, i) => (
                  <span key={i} className="v-chat-attachment">{a.name}</span>
                ))}
              </div>
            )}
          </button>
        ))}

        {!messages.length && <div className="v-chat-empty">Say something.</div>}
      </div>

      {replyTo && (
        <div className="v-chat-replybar">
          <span>Replying to @{replyTo.userHandle || "anon"}</span>
          <button type="button" onClick={() => setReplyTo(null)}>×</button>
        </div>
      )}

      {files.length > 0 && (
        <div className="v-chat-files">
          {files.map((f, idx) => (
            <div key={idx} className="v-chat-file">
              <span>{f.name}</span>
              <button type="button" onClick={() => removeFile(idx)}>Remove</button>
            </div>
          ))}
        </div>
      )}

      <div className="v-chat-compose">
        <label className="v-chat-attach">
          +
          <input type="file" multiple accept="image/*,video/*" onChange={onPickFiles} />
        </label>

        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={ui?.placeholder || "Type…"}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />

        <button type="button" onClick={send}>Send</button>
      </div>
    </div>
  );
}
