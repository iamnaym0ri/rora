import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import CardContain from "../../MainComponents/CardContain.jsx";
import { FileI } from "../../assets/svg.jsx";
import "../../verse.css";

function attachmentNameFromUrl(url, fallback = "attachment") {
  const raw = String(url || "").trim();
  if (!raw) return fallback;
  const tail = raw.split("/").pop() || "";
  const clean = tail.split("?")[0] || "";
  if (!clean) return fallback;
  try {
    return decodeURIComponent(clean);
  } catch {
    return clean;
  }
}

function extensionFromMime(type) {
  const t = String(type || "").toLowerCase();
  if (!t || !t.includes("/")) return "";
  const map = {
    "application/pdf": "pdf",
    "application/json": "json",
    "application/zip": "zip",
    "application/x-zip-compressed": "zip",
    "application/x-rar-compressed": "rar",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/vnd.ms-excel": "xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "application/vnd.ms-powerpoint": "ppt",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
    "text/plain": "txt",
  };
  if (map[t]) return map[t];
  const generic = t.split("/")[1] || "";
  return generic.replace(/^x-/, "").replace(/\+.+$/, "");
}

function isImageMime(type) {
  return typeof type === "string" && type.toLowerCase().startsWith("image/");
}

function isImageUrl(url) {
  const u = String(url || "").toLowerCase();
  return /\.(png|jpe?g|webp|gif|bmp|svg)(\?|$)/.test(u);
}

function makeFileDraft(file) {
  const safeFile = file instanceof File ? file : null;
  if (!safeFile) return null;
  const previewUrl = isImageMime(safeFile.type) ? URL.createObjectURL(safeFile) : null;
  return {
    id: `draft-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    file: safeFile,
    name: safeFile.name || "attachment",
    type: safeFile.type || "",
    previewUrl,
  };
}

function revokeDraftPreview(draft) {
  if (draft?.previewUrl) {
    try {
      URL.revokeObjectURL(draft.previewUrl);
    } catch {
      // Ignore preview URL revoke errors for stale browser object URLs.
    }
  }
}

export default function ChatBlock({ verseId: verseIdProp, data, ui, behavior }) {
  const { emitIntent, verseId: verseIdCtx, userSubAccount, verseName } = useVerse();
  const [messages, setMessages] = useState(Array.isArray(data?.messages) ? data.messages : []);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [files, setFiles] = useState([]);
  const [justSentId, setJustSentId] = useState(null);

  const listRef = useRef(null);
  const fileInputRef = useRef(null);
  const fileDraftsRef = useRef([]);

  const verseId = verseIdProp || verseIdCtx;

  useEffect(() => {
    fileDraftsRef.current = files;
  }, [files]);

  useEffect(() => {
    return () => {
      fileDraftsRef.current.forEach(revokeDraftPreview);
    };
  }, []);

  // kind: "room" (default) or "dm"
  const kind = behavior?.kind || data?.kind || "room";
  const channelKey = data?.channelKey || behavior?.channelKey || "global";
  const verseType = behavior?.verseType || data?.verseType || userSubAccount?.versetype || verseName;
  const threadId = behavior?.threadId || data?.threadId || null;

  const normalizeMessage = useCallback((m) => {
    const row = m && typeof m === "object" ? m : {};
    const pd = row.sender?.profiledata || row.profiledata || {};
    const mediaUrl =
      row.mediaUrl ||
      row.media_url ||
      row.fileUrl ||
      row.file_url ||
      row.attachmentUrl ||
      row.attachment_url ||
      null;
    const mediaType =
      row.mediaType ||
      row.media_type ||
      row.fileType ||
      row.file_type ||
      row.attachmentType ||
      row.attachment_type ||
      null;
    const mediaName =
      row.mediaName ||
      row.media_name ||
      row.fileName ||
      row.file_name ||
      row.attachmentName ||
      row.attachment_name ||
      null;

    const explicitAttachments = Array.isArray(row.attachments)
      ? row.attachments
      : Array.isArray(row.files)
        ? row.files
        : [];

    const normalizedAttachments = explicitAttachments
      .map((a, index) => {
        const url =
          a?.url ||
          a?.href ||
          a?.mediaUrl ||
          a?.media_url ||
          a?.fileUrl ||
          a?.file_url ||
          a?.attachmentUrl ||
          a?.attachment_url ||
          null;
        const type =
          a?.type ||
          a?.mime ||
          a?.mimetype ||
          a?.mediaType ||
          a?.media_type ||
          a?.fileType ||
          a?.file_type ||
          mediaType ||
          "";
        const name =
          a?.name ||
          a?.fileName ||
          a?.file_name ||
          a?.originalName ||
          a?.original_name ||
          (url ? attachmentNameFromUrl(url) : "") ||
          (type ? `attachment-${index + 1}` : "");
        if (!name && !url) return null;
        return { name: name || "attachment", type, url };
      })
      .filter(Boolean);

    if (normalizedAttachments.length === 0 && mediaUrl) {
      normalizedAttachments.push({
        name: mediaName || attachmentNameFromUrl(mediaUrl),
        type: mediaType || "",
        url: mediaUrl,
      });
    } else if (normalizedAttachments.length === 0 && mediaType) {
      const ext = extensionFromMime(mediaType);
      normalizedAttachments.push({
        name: mediaName || (ext ? `attachment.${ext}` : "attachment"),
        type: mediaType || "",
        url: null,
      });
    }

    const username =
      row.userHandle ||
      row.user_handle ||
      row.senderHandle ||
      row.sender_handle ||
      pd.username ||
      (row.sender_subaccount_id != null ? `sub-${row.sender_subaccount_id}` : "anon");

    return {
      id: row.id,
      senderSubAccId:
        row.senderSubAccId ||
        row.sender_subaccount_id ||
        row.sender?.id ||
        row.subAccId ||
        row.subaccount_id ||
        null,
      userHandle: username,
      displayName: pd.name || username,
      pfp: pd.pfp || null,
      content: row.content || "",
      createdAt: row.createdAt || row.created_at || null,
      replyToId: row.replyToId || row.reply_to_message_id || null,
      replyToSnippet: row.replyToSnippet || null,
      replyToName: row.replyToName || null,
      replyToHandle: row.replyToHandle || null,
      attachments: normalizedAttachments,
    };
  }, []);

  const enrichReplies = useCallback((normalized) => {
    const byId = new Map(normalized.map((x) => [String(x.id), x]));

    return normalized.map((m) => {
      if (!m.replyToId) return m;

      const parent = byId.get(String(m.replyToId));
      if (!parent) {
        return {
          ...m,
          replyToName: m.replyToName || "Message",
          replyToHandle: m.replyToHandle || "",
          replyToSnippet: m.replyToSnippet || "Reply",
        };
      }

      return {
        ...m,
        replyToName: parent.displayName || parent.userHandle || "User",
        replyToHandle: parent.userHandle || "",
        replyToSnippet:
          parent.content?.trim()?.slice(0, 120) ||
          (parent.attachments?.length ? "[attachment]" : "[message]"),
      };
    });
  }, []);

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "ChatBlock", payload, meta });

  const openProfileFromMessage = useCallback((message) => {
    const subAccId = message?.senderSubAccId;
    if (!subAccId) return;
    emitIntent({
      type: "OPEN_USER_OVERLAY",
      from: "ChatBlock",
      payload: { subAccId, verseType },
    });
  }, [emitIntent, verseType]);

  const startReply = useCallback((message) => {
    if (!message?.id) return;
    setReplyTo(message);
  }, []);

  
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
    setFiles((prev) => {
      prev.forEach(revokeDraftPreview);
      return [];
    });
    setMessages([]);
    setReplyTo(null);
    setJustSentId(null);
    setText("");
  }, [kind, threadId, channelKey, verseType]);

  // Fetch messages (DM or room)
  useEffect(() => {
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
          const normalized = rows.map(normalizeMessage);
          const withReplies = enrichReplies(normalized);
          if (!cancelled) setMessages(withReplies);
        } else {
          const res = await axios.get("/verses/chat/messages", {
            params: { verseType, channelKey, limit: 50 },
          });

          const rows = Array.isArray(res.data?.messages) ? res.data.messages : [];
          const normalized = rows.map(normalizeMessage);
          const withReplies = enrichReplies(normalized);
          if (!cancelled) setMessages(withReplies);
        }
      } catch (e) {
        if (!cancelled) console.error("ChatBlock fetch failed:", e);
      }
    })();

    return () => { cancelled = true; };
  }, [kind, autoFetch, threadId, verseType, channelKey, verseId, normalizeMessage, enrichReplies]);

  const isNearBottom = (el, px = 80) =>
    el.scrollHeight - el.scrollTop - el.clientHeight < px;

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (isNearBottom(el)) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const pollMs = behavior?.pollMs ?? 2500;

  const onPickFiles = (e) => {
    const picked = Array.from(e.target.files || []);
    if (!picked.length) return;
    const maxFiles = Math.max(1, Number(behavior?.maxAttachments) || 1);
    const drafts = picked.map(makeFileDraft).filter(Boolean);
    setFiles((prev) => {
      const next = [...prev, ...drafts];
      const clipped = next.slice(0, maxFiles);
      const dropped = next.slice(maxFiles);
      dropped.forEach(revokeDraftPreview);
      return clipped;
    });
    e.target.value = "";
  };

  const removeFile = (idx) => {
    setFiles((prev) => {
      const removed = prev[idx];
      revokeDraftPreview(removed);
      return prev.filter((_, i) => i !== idx);
    });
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
      createdAt: new Date().toISOString(),
      attachments: files.map((f) => ({ name: f.name, type: f.type })),
      _optimistic: true,
      replyToId: replyTo?.id || null,
      replyToSnippet: replyTo?.content?.trim()?.slice(0, 120) || (replyTo?.attachments?.length ? "[attachment]" : "[message]"),
      replyToName: replyTo?.displayName || replyTo?.userHandle || null,
      replyToHandle: replyTo?.userHandle || null,
    });

    setMessages((m) => [...m, optimistic]);
    setText("");
    setFiles((prev) => {
      prev.forEach(revokeDraftPreview);
      return [];
    });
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

        if (files.length > 0) {
          const form = new FormData();
          form.append("verseType", String(cfg.verseType));
          form.append("threadId", String(cfg.threadId));
          if (content) form.append("content", content);
          if (optimistic.replyToId) form.append("replyToMessageId", String(optimistic.replyToId));
          files.forEach((f) => form.append("attachments", f.file, f.name));

          await axios.post(`${cfg.endpointBase}/message`, form);
        } else {
          await axios.post(`${cfg.endpointBase}/message`, {
            verseType: cfg.verseType,
            threadId: cfg.threadId,
            content,
            replyToMessageId: optimistic.replyToId,
          });
        }

        const res = await axios.get(`${cfg.endpointBase}/messages`, {
          params: { verseType: cfg.verseType, threadId: cfg.threadId, limit: 50 },
        });

        const rows = Array.isArray(res.data?.messages) ? res.data.messages : [];
        const normalized = rows.map(normalizeMessage);
        const withReplies = enrichReplies(normalized);
        setMessages(withReplies);
      } else {
        if (files.length > 0) {
          const form = new FormData();
          form.append("verseType", String(verseType || ""));
          form.append("channelKey", String(channelKey || cfg.channelKey || ""));
          if (content) form.append("content", content);
          if (optimistic.replyToId) form.append("replyToId", String(optimistic.replyToId));
          files.forEach((f) => form.append("attachments", f.file, f.name));

          await axios.post(`${cfg.endpointBase}/send`, form);
        } else {
          await axios.post(`${cfg.endpointBase}/send`, {
            verseType, channelKey, content, replyToId: optimistic.replyToId 
          });
        }

        const res = await axios.get(`${cfg.endpointBase}/messages`, {
          params: { verseType, channelKey: cfg.channelKey, limit: 50 },
        });

        const rows = Array.isArray(res.data?.messages) ? res.data.messages : [];
        const normalized = rows.map(normalizeMessage);
        const withReplies = enrichReplies(normalized);
        setMessages(withReplies);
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
          const normalized = rows.map(normalizeMessage);
          const withReplies = enrichReplies(normalized);
          setMessages(withReplies);
        } else {
          const res = await axios.get("/verses/chat/messages", { params: { verseType, channelKey, limit: 50 }});
          const rows = Array.isArray(res.data?.messages) ? res.data.messages : [];
          const normalized = rows.map(normalizeMessage);
          const withReplies = enrichReplies(normalized);
          setMessages(withReplies);
        }
      } catch {
        // Polling is best-effort; next tick will retry.
      }
    }, pollMs);

    return () => clearInterval(t);
  }, [kind, threadId, channelKey, verseType, autoFetch, pollMs, normalizeMessage, enrichReplies]);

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
          <div
            key={m.id}
            className={`v-chat-msg ${m.id === justSentId ? "is-justsent" : ""}`}
            onClick={() => openProfileFromMessage(m)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openProfileFromMessage(m);
              }
            }}
            title="Open profile"
          >
            <div >
              {m.pfp ? <CardContain dataType="image" dimensions="3rem" border="1px solid rgba(255,255,255,0.10)" shape="circle" upData={true} content={m.pfp} /> : <div className="v-chat-avatarFallback">{(m.displayName||"?")[0]}</div>}
            </div>

            <div className="v-chat-body">
              <div className="v-chat-meta">
                <span className="v-chat-displayName">{m.displayName}</span>
                <span className="v-chat-handle">@{m.userHandle}</span>
                <span className="v-chat-time">{m.createdAt ? new Date(m.createdAt).toLocaleTimeString() : ""}</span>
                <button
                  type="button"
                  className="v-chat-replyAction"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    startReply(m);
                  }}
                >
                  Reply
                </button>
              </div>

              {m.replyToId && (
                <div className="v-chat-replyPreview">
                  <div className="v-chat-replyPreviewLine" />
                  <div className="v-chat-replyPreviewBody">
                    <div className="v-chat-replyPreviewAuthor">
                      {m.replyToName ? m.replyToName : (m.replyToHandle ? `@${m.replyToHandle}` : "Message")}
                    </div>
                    <div className="v-chat-replyPreviewText">
                      {m.replyToSnippet || "Reply"}
                    </div>
                  </div>
                </div>
              )}

              {Array.isArray(m.attachments) && m.attachments.length > 0 && (
                <div className="v-chat-attachments">
                  {m.attachments.map((a, i) => (
                    (a?.url && (isImageMime(a?.type) || isImageUrl(a?.url))) ? (
                      <a
                        key={i}
                        className="v-chat-attachment is-image"
                        href={a.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <img
                          className="v-chat-attachmentImage"
                          src={a.url}
                          alt={a.name || "image"}
                          loading="lazy"
                        />
                      </a>
                    ) : a?.url ? (
                      <a
                        key={i}
                        className="v-chat-attachment is-file"
                        href={a.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="v-chat-attachmentFile">
                          <FileI size={14} />
                        </span>
                        <span className="v-chat-attachmentName">{a.name || "attachment"}</span>
                      </a>
                    ) : (
                      <span key={i} className="v-chat-attachment is-file">
                        <span className="v-chat-attachmentFile">
                          <FileI size={14} />
                        </span>
                        <span className="v-chat-attachmentName">{a.name || "attachment"}</span>
                      </span>
                    )
                  ))}
                </div>
              )}

              {m.content && !(m.content === "[attachment]" && Array.isArray(m.attachments) && m.attachments.length > 0) ? (
                <div className="v-chat-text">{m.content}</div>
              ) : null}
            </div>
          </div>
        ))}

        {!messages.length && <div className="v-chat-empty ">Be the first to chat!</div>}
      </div>

      {replyTo && (
        <div className="v-chat-replybar">
          <div className="v-chat-replybarMeta">
            <div className="v-chat-replybarTop">
              Replying to <span className="v-chat-replybarName">@{replyTo.userHandle || "anon"}</span>
            </div>
            <div className="v-chat-replybarSnippet">
              {(replyTo.content || "").slice(0, 140) || "[message]"}
            </div>
          </div>

          <button type="button" className="v-chat-replybarClose" onClick={() => setReplyTo(null)}>
            ×
          </button>
        </div>
      )}

      {files.length > 0 && (
        <div className="v-chat-files">
          {files.map((f, idx) => (
            <div key={idx} className="v-chat-file">
              <div className="v-chat-fileMain">
                {f.previewUrl ? (
                  <img className="v-chat-filePreview" src={f.previewUrl} alt={f.name} />
                ) : (
                  <span className="v-chat-fileIcon">
                    <FileI size={15} />
                  </span>
                )}
                <span>{f.name}</span>
              </div>
              <button type="button" onClick={() => removeFile(idx)}>Remove</button>
            </div>
          ))}
        </div>
      )}

      <div className="v-chat-compose">
        <button
          type="button"
          className="v-chat-attach"
          aria-label="add file"
          title="Attach images or files"
          onClick={() => fileInputRef.current?.click()}
        >
          +
        </button>

        <input
          ref={fileInputRef}
          className="v-chat-attachInput"
          type="file"
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar,application/*,text/*"
          onChange={onPickFiles}
        />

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
