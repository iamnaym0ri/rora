import { useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import CardContain from "../../MainComponents/CardContain.jsx";
import "../../verse.css";

export default function ChatBlock({ verseId: verseIdProp, data, ui, behavior }) {
  const { emitIntent, verseId: verseIdCtx, userSubAccount, verseName } = useVerse();
  const [messages, setMessages] = useState(Array.isArray(data?.messages) ? data.messages : []);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [files, setFiles] = useState([]);
  const [justSentId, setJustSentId] = useState(null);

  const listRef = useRef(null);

  const verseId = verseIdProp || verseIdCtx;

  // kind: "room" (default) or "dm"
  const kind = behavior?.kind || data?.kind || "room";
  const channelKey = data?.channelKey || behavior?.channelKey || "global";
  const verseType = behavior?.verseType || data?.verseType || userSubAccount?.versetype || verseName;
  const threadId = behavior?.threadId || data?.threadId || null;

  //base url for images
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

  const normalizeMessage = (m) => {
    const pd =
      m.sender?.profiledata ||
      m.profiledata ||
      {};

    const username =
      m.userHandle ||
      m.user_handle ||
      m.senderHandle ||
      m.sender_handle ||
      pd.username ||
      (m.sender_subaccount_id != null ? `sub-${m.sender_subaccount_id}` : "anon");

    return {
      id: m.id,
      userHandle: username,
      displayName: pd.name || username,
      pfp: pd.pfp || null,
      content: m.content || "",
      createdAt: m.createdAt || m.created_at || null,
      replyToId: m.replyToId || m.reply_to_message_id || null,
      replyToSnippet: m.replyToSnippet || null,
      attachments: m.attachments || [],
    };
  };

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "ChatBlock", payload, meta });

  
  const autoFetch =
    behavior?.autoFetch ??
    (kind === "dm" ? true : true); // set room true once endpoint exists
  
  const cfg = useMemo(() => {
    if (kind === "dm") {
      return { kind: "dm", endpointBase: "/verses/dm", autoFetch, verseType, threadId };
    }
    return { kind: "room", endpointBase: "/verses/chat", autoFetch, channelKey };
  }, [kind, autoFetch, verseType, threadId, channelKey]);

  useEffect(() => {
    setMessages([]);
    setReplyTo(null);
    setJustSentId(null);
    setText("");
    setFiles([]);
  }, [kind, threadId, channelKey, verseType]);

  // Fetch messages (DM or room)
  useEffect(() => {
    console.log("[ChatBlock] fetch", { kind, autoFetch, threadId, verseType, channelKey, verseId });

    if (!autoFetch) return;

    let cancelled = false;

    (async () => {
      try {
        if (kind === "dm") {
          if (!threadId || !verseType) return;

          const res = await axios.get(`/verses/dm/messages`, {
            params: { verseType, threadId, limit: 50 },
          });

          const rows = Array.isArray(res.data?.messages) ? res.data.messages : [];
          if (!cancelled) setMessages(rows.map(normalizeMessage));
        } else {
          const res = await axios.get("/verses/chat/messages", {
            params: { verseType, channelKey, limit: 50 },
          });

          const rows = Array.isArray(res.data?.messages) ? res.data.messages : [];
          if (!cancelled) setMessages(rows.map(normalizeMessage));
        }
      } catch (e) {
        if (!cancelled) console.error("ChatBlock fetch failed:", e);
      }
    })();

    return () => { cancelled = true; };
  }, [kind, autoFetch, threadId, verseType, channelKey, verseId]);

  useEffect(() => {
    console.log("Behavior is: ",behavior);
    console.log("data is: ", data);
    console.log("UI is: ", ui);
    console.log(cfg);
  }, []);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const pollMs = behavior?.pollMs ?? 2500;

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

    const optimistic = normalizeMessage({
      id: tempId,
      userHandle: selfHandle,
      content,
      replyToId: replyTo?.id || null,
      replyToSnippet: replyTo?.content ? String(replyTo.content).slice(0, 80) : null,
      createdAt: new Date().toISOString(),
      attachments: files.map((f) => ({ name: f.name, type: f.type })),
      _optimistic: true,
    });

    setMessages((m) => [...m, optimistic]);
    setText("");
    setFiles([]);
    setReplyTo(null);
    setJustSentId(tempId);

    handleIntent("SEND_CHAT_MESSAGE", {
      kind: cfg.kind,
      channelKey: cfg.kind === "room" ? cfg.channelKey : undefined,
      threadId: cfg.kind === "dm" ? cfg.threadId : undefined,
      content,
      replyToId: optimistic.replyToId,
      attachments: optimistic.attachments,
    });

    if (!cfg.autoFetch) return;

    try {
      if (cfg.kind === "dm") {
        if (!cfg.threadId || !cfg.verseType) return;

        await axios.post(`${cfg.endpointBase}/message`, {
          verseType: cfg.verseType,
          threadId: cfg.threadId,
          content,
          replyToMessageId: optimistic.replyToId,
          // media later
        });

        const res = await axios.get(`${cfg.endpointBase}/messages`, {
          params: { verseType: cfg.verseType, threadId: cfg.threadId, limit: 50 },
        });

        const rows = Array.isArray(res.data?.messages) ? res.data.messages : [];
        setMessages(rows.map(normalizeMessage));
      } else {
        await axios.post(`${cfg.endpointBase}/send`, {
          verseType, channelKey, content, replyToId: optimistic.replyToId 
        })

        const res = await axios.get(`${cfg.endpointBase}/messages`, {
          params: { verseType, channelKey: cfg.channelKey, limit: 50 },
        });

        const rows = Array.isArray(res.data?.messages) ? res.data.messages : [];
        setMessages(rows.map(normalizeMessage));
      }
    } catch (e) {
      console.error("Send failed:", e);
    }
  };

  useEffect(() => {
    if (!autoFetch) return;

    const canPoll =
      (kind === "dm" && threadId && verseType) ||
      (kind === "room" && channelKey && verseType);

    if (!canPoll) return;

    const t = setInterval(async () => {
      try {
        if (document.visibilityState !== "visible") return;

        if (kind === "dm") {
          const res = await axios.get("/verses/dm/messages", { params: { verseType, threadId, limit: 50 }});
          const rows = Array.isArray(res.data?.messages) ? res.data.messages : [];
          setMessages(rows.map(normalizeMessage));
        } else {
          const res = await axios.get("/verses/chat/messages", { params: { verseType, channelKey, limit: 50 }});
          const rows = Array.isArray(res.data?.messages) ? res.data.messages : [];
          setMessages(rows.map(normalizeMessage));
        }
      } catch (e) {}
    }, pollMs);

    return () => clearInterval(t);
  }, [kind, threadId, channelKey, verseType, autoFetch, pollMs]);

  return (
    <div className="v-chat">
      <div className="v-chat-head">
        <div className="v-chat-title">
          <div className="v-chat-name">{ui?.title || "Chat"}</div>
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

      <div className={`v-chat-list ${!messages.length ? "v-chat-center" : "v-chat-start"}`} ref={listRef}>
        {messages.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`v-chat-msg ${m.id === justSentId ? "is-justsent" : ""}`}
            onClick={() => setReplyTo(m)}
            title="Click to reply"
          >
            <div >
              {m.pfp ? <CardContain dataType="image" dimensions="3rem" border="1px solid rgba(255,255,255,0.10)" shape="circle" upData={true} content={m.pfp} /> : <div className="v-chat-avatarFallback">{(m.displayName||"?")[0]}</div>}
            </div>

            <div className="v-chat-body">
              <div className="v-chat-meta">
                <span className="v-chat-displayName">{m.displayName}</span>
                <span className="v-chat-handle">@{m.userHandle}</span>
                <span className="v-chat-time">{m.createdAt ? new Date(m.createdAt).toLocaleTimeString() : ""}</span>
              </div>

              {m.content && <div className="v-chat-text">{m.content}</div>}
            </div>

            {Array.isArray(m.attachments) && m.attachments.length > 0 && (
              <div className="v-chat-attachments">
                {m.attachments.map((a, i) => (
                  <span key={i} className="v-chat-attachment">{a.name}</span>
                ))}
              </div>
            )}
          </button>
        ))}

        {!messages.length && <div className="v-chat-empty ">Be the first to chat!</div>}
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
        <div className="v-chat-attach" aria-label="add file" title="attach files">
          +
          <input type="file" multiple accept="image/*,video/*" onChange={onPickFiles} />
        </div>

        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={ui?.placeholder || "Start Yapping"}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />

        <button className="v-chat-sendBtn" type="button" onClick={send}>Send</button>
      </div>
    </div>
  );
}
