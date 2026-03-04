import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileText, Loader2, Paperclip, Phone, PhoneIncoming, Plus, RefreshCcw, SendHorizontal, X } from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import axios from "../../axios.jsx";
import { resolveLookIntoRenderer } from "../contracts/rendererRegistry.js";
import { formatShortDate, getVerseMeta, mergeVerseMetadata } from "../utils/verseVisuals.js";
import { useAuth } from "../../useAuth.js";
import { useMain } from "../useMain.js";

const COMPOSER_MIN_HEIGHT = 40;
const COMPOSER_MAX_HEIGHT = 176;

function isImageUrl(url) {
  const value = String(url || "").toLowerCase();
  return /\.(png|jpe?g|webp|gif|bmp|svg)(\?|$)/.test(value);
}

function isImageMime(type) {
  return String(type || "").toLowerCase().startsWith("image/");
}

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

function normalizeMessageMeta(meta) {
  if (!meta) return {};
  if (typeof meta === "object" && !Array.isArray(meta)) return meta;
  if (typeof meta === "string") {
    try {
      const parsed = JSON.parse(meta);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function normalizeMedia(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return [{ url: value, type: isImageUrl(value) ? "image" : "file" }];
    }
  }
  if (typeof value === "object") return [value];
  return [];
}

function messageMedia(message) {
  const meta = normalizeMessageMeta(message?.meta);
  const rawMedia = normalizeMedia(meta.media || meta.attachments || []);
  return rawMedia
    .map((item, idx) => {
      if (!item) return null;
      if (typeof item === "string") {
        return {
          url: item,
          type: isImageUrl(item) ? "image/*" : "",
          name: attachmentNameFromUrl(item),
        };
      }

      const url = item.url || item.href || item.mediaUrl || item.media_url || item.fileUrl || item.file_url || null;
      const type = item.type || item.mime || item.mimetype || item.mediaType || item.media_type || item.fileType || item.file_type || "";
      const name = item.name || item.fileName || item.file_name || item.originalName || item.original_name || (url ? attachmentNameFromUrl(url) : `attachment-${idx + 1}`);

      return { url, type, name, size: item.size || null };
    })
    .filter(Boolean);
}

function makeComposerDraft(file) {
  const safeFile = file instanceof File ? file : null;
  if (!safeFile) return null;
  const previewUrl = isImageMime(safeFile.type) ? URL.createObjectURL(safeFile) : null;
  return {
    id: `draft_${Date.now()}_${Math.random().toString(16).slice(2)}`,
    file: safeFile,
    previewUrl,
    name: safeFile.name || "attachment",
    type: safeFile.type || "",
    size: Number(safeFile.size) || null,
  };
}

function revokeComposerDraft(draft) {
  if (draft?.previewUrl) {
    try {
      URL.revokeObjectURL(draft.previewUrl);
    } catch {
      // Ignore stale object URL cleanup failures.
    }
  }
}

function linkifyMessage(text) {
  const source = String(text || "");
  if (!source) return null;
  const regex = /(https?:\/\/[^\s]+)/g;
  const nodes = [];
  let lastIndex = 0;
  let idx = 0;
  let match = regex.exec(source);
  while (match) {
    const url = match[0];
    const start = match.index;
    if (start > lastIndex) nodes.push(source.slice(lastIndex, start));
    nodes.push(
      <a
        key={`msg-link-${idx++}`}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => event.stopPropagation()}
      >
        {url}
      </a>
    );
    lastIndex = start + url.length;
    match = regex.exec(source);
  }
  if (lastIndex < source.length) nodes.push(source.slice(lastIndex));
  return nodes;
}

function userLabel(entity) {
  if (!entity) return "Unknown";
  return entity.name || entity.username || "Unknown";
}

function threadAvatar(thread) {
  return (
    thread?.counterpart?.profilePicture ||
    thread?.counterpart?.pfp ||
    thread?.counterpart?.avatar ||
    thread?.avatar ||
    ""
  );
}

function mergeById(rows = []) {
  const map = new Map();
  for (const row of rows) map.set(String(row.id), row);
  return [...map.values()];
}

function firstTextId(...values) {
  for (const value of values) {
    if (value == null) continue;
    const next = String(value).trim();
    if (next) return next;
  }
  return "";
}

export default function MessagesSection() {
  const { user } = useAuth();
  const { inboxFocusIntent, clearInboxFocusIntent } = useMain();
  const navigate = useNavigate();
  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const composerInputRef = useRef(null);
  const composerDraftsRef = useRef([]);
  const pendingThreadIdRef = useRef(null);

  const [metaMap, setMetaMap] = useState(mergeVerseMetadata());
  const [threads, setThreads] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [selectedThreadId, setSelectedThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pagination, setPagination] = useState({ hasMore: false, nextBefore: null, limit: 40 });
  const [threadError, setThreadError] = useState("");
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);

  const [contactQuery, setContactQuery] = useState("");
  const [startingDmId, setStartingDmId] = useState(null);
  const [composerText, setComposerText] = useState("");
  const [composerFiles, setComposerFiles] = useState([]);

  const [lookInto, setLookInto] = useState([]);
  const [loadingLookInto, setLoadingLookInto] = useState(true);

  const [groupDraftOpen, setGroupDraftOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupMembers, setGroupMembers] = useState([]);
  const [creatingGroup, setCreatingGroup] = useState(false);

  const loadMetadata = useCallback(async () => {
    try {
      const res = await axios.get("/rora/main/verses/metadata");
      setMetaMap(mergeVerseMetadata(res.data?.metadata || {}));
    } catch {
      setMetaMap(mergeVerseMetadata());
    }
  }, []);

  const loadContacts = useCallback(async (query = "") => {
    try {
      const res = await axios.get("/rora/main/messages/contacts", {
        params: query.trim() ? { q: query.trim() } : {},
      });
      setContacts(res.data?.contacts || []);
    } catch {
      setContacts([]);
    }
  }, []);

  const refreshThreads = useCallback(async () => {
    setLoadingThreads(true);
    try {
      const res = await axios.get("/rora/main/messages/threads");
      const nextThreads = res.data?.threads || [];
      setThreads(nextThreads);
      const pendingThreadId = String(pendingThreadIdRef.current || "");
      if (pendingThreadId) {
        const matched = nextThreads.find((row) => String(row.id) === pendingThreadId);
        if (matched) {
          setSelectedThreadId(matched.id);
          pendingThreadIdRef.current = null;
          return;
        }
      }

      if (!selectedThreadId && nextThreads.length > 0) {
        setSelectedThreadId(nextThreads[0].id);
      } else if (
        selectedThreadId &&
        !nextThreads.some((row) => String(row.id) === String(selectedThreadId)) &&
        nextThreads.length > 0
      ) {
        setSelectedThreadId(nextThreads[0].id);
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to load threads.");
    } finally {
      setLoadingThreads(false);
    }
  }, [selectedThreadId]);

  const loadThread = useCallback(async (threadId, { before = null, appendOlder = false } = {}) => {
    if (!threadId) return;
    if (appendOlder) setLoadingOlder(true);
    else setLoadingThread(true);
    setThreadError("");

    try {
      const res = await axios.get(`/rora/main/messages/threads/${threadId}`, {
        params: { limit: 40, ...(before ? { before } : {}) },
      });
      const nextMessages = res.data?.messages || [];
      setMessages((prev) => (
        appendOlder ? mergeById([...nextMessages, ...prev]) : nextMessages
      ));
      setPagination(res.data?.pagination || { hasMore: false, nextBefore: null, limit: 40 });
      if (!appendOlder) {
        await axios.post(`/rora/main/messages/threads/${threadId}/read`);
        setThreads((prev) => prev.map((row) => (
          String(row.id) === String(threadId) ? { ...row, unreadCount: 0 } : row
        )));
      }
    } catch (error) {
      setThreadError(error?.response?.data?.message || "Failed to load conversation.");
    } finally {
      if (appendOlder) setLoadingOlder(false);
      else setLoadingThread(false);
    }
  }, []);

  const loadLookInto = useCallback(async () => {
    setLoadingLookInto(true);
    try {
      const res = await axios.get("/rora/main/messages/look-into");
      setLookInto(res.data?.summaries || []);
    } catch {
      setLookInto([]);
    } finally {
      setLoadingLookInto(false);
    }
  }, []);

  useEffect(() => {
    try {
      const pending = sessionStorage.getItem("main.messages.openThreadId");
      if (pending) {
        pendingThreadIdRef.current = pending;
        sessionStorage.removeItem("main.messages.openThreadId");
      }
    } catch {
      // ignore storage failures
    }
  }, []);

  useEffect(() => {
    if (!inboxFocusIntent) return;
    if (String(inboxFocusIntent?.surface || "").toLowerCase() !== "messages") return;

    const focusTarget = inboxFocusIntent?.focusTarget || {};
    const navTarget = inboxFocusIntent?.navTarget || {};
    const threadId = firstTextId(
      String(focusTarget?.entityType || "").toLowerCase() === "thread" ? focusTarget?.entityId : null,
      navTarget?.threadId,
      navTarget?.thread_id
    );
    if (threadId) {
      pendingThreadIdRef.current = threadId;
      setSelectedThreadId(threadId);
      try {
        sessionStorage.setItem("main.messages.openThreadId", threadId);
      } catch {
        // ignore storage failures
      }
    }
    clearInboxFocusIntent();
  }, [clearInboxFocusIntent, inboxFocusIntent]);

  useEffect(() => {
    loadMetadata();
    refreshThreads();
    loadContacts("");
    loadLookInto();
  }, [loadContacts, loadLookInto, loadMetadata, refreshThreads]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadContacts(contactQuery);
    }, 240);
    return () => clearTimeout(timer);
  }, [contactQuery, loadContacts]);

  useEffect(() => {
    if (!selectedThreadId) return;
    loadThread(selectedThreadId, { before: null, appendOlder: false });
  }, [selectedThreadId, loadThread]);

  useEffect(() => {
    composerDraftsRef.current = composerFiles;
  }, [composerFiles]);

  useEffect(() => (
    () => {
      composerDraftsRef.current.forEach(revokeComposerDraft);
    }
  ), []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, selectedThreadId]);

  const syncComposerHeight = useCallback(() => {
    const field = composerInputRef.current;
    if (!field) return;
    field.style.height = `${COMPOSER_MIN_HEIGHT}px`;
    const next = Math.min(field.scrollHeight, COMPOSER_MAX_HEIGHT);
    field.style.height = `${Math.max(COMPOSER_MIN_HEIGHT, next)}px`;
    field.style.overflowY = field.scrollHeight > COMPOSER_MAX_HEIGHT ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    syncComposerHeight();
  }, [composerText, selectedThreadId, syncComposerHeight]);

  useEffect(() => {
    setComposerText("");
    setComposerFiles((prev) => {
      prev.forEach(revokeComposerDraft);
      return [];
    });
  }, [selectedThreadId]);

  const selectedThread = useMemo(
    () => threads.find((row) => String(row.id) === String(selectedThreadId)) || null,
    [threads, selectedThreadId]
  );

  const startDm = useCallback(async (contact) => {
    try {
      setStartingDmId(contact.id);
      const res = await axios.post("/rora/main/messages/thread", {
        kind: "dm",
        targetUserId: contact.id,
      });
      const threadId = res.data?.thread?.id;
      if (threadId) {
        setSelectedThreadId(threadId);
        await refreshThreads();
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not start DM.");
    } finally {
      setStartingDmId(null);
    }
  }, [refreshThreads]);

  const loadOlderMessages = useCallback(async () => {
    if (!selectedThreadId || !pagination?.hasMore || !pagination?.nextBefore) return;
    await loadThread(selectedThreadId, {
      before: pagination.nextBefore,
      appendOlder: true,
    });
  }, [selectedThreadId, pagination, loadThread]);

  const onPickComposerFiles = useCallback((event) => {
    const picked = Array.from(event.target.files || []);
    if (!picked.length) return;

    const drafts = picked.map(makeComposerDraft).filter(Boolean);
    setComposerFiles((prev) => {
      const next = [...prev, ...drafts];
      const clipped = next.slice(0, 4);
      next.slice(4).forEach(revokeComposerDraft);
      return clipped;
    });
    event.target.value = "";
  }, []);

  const removeComposerFile = useCallback((draftId) => {
    setComposerFiles((prev) => {
      const target = prev.find((row) => row.id === draftId);
      if (target) revokeComposerDraft(target);
      return prev.filter((row) => row.id !== draftId);
    });
  }, []);

  const sendMessage = useCallback(async () => {
    const body = composerText.trim();
    if (!selectedThreadId || (!body && composerFiles.length === 0) || !user?.id) return;
    setSending(true);

    const pendingFiles = composerFiles;
    const optimisticId = `tmp_${Date.now()}`;
    const optimisticAttachments = pendingFiles.map((row) => ({
      name: row.name,
      type: row.type,
      url: row.previewUrl,
      size: row.size,
    }));
    const optimistic = {
      id: optimisticId,
      threadId: selectedThreadId,
      senderId: user.id,
      body: body || "[attachment]",
      createdAt: new Date().toISOString(),
      pending: true,
      meta: optimisticAttachments.length > 0 ? { attachments: optimisticAttachments } : {},
    };
    setMessages((prev) => [...prev, optimistic]);
    setComposerText("");
    setComposerFiles([]);

    try {
      let res;
      if (pendingFiles.length > 0) {
        const form = new FormData();
        form.append("threadId", String(selectedThreadId));
        if (body) form.append("text", body);
        pendingFiles.forEach((draft) => form.append("attachments", draft.file, draft.name));
        res = await axios.post("/rora/main/messages/send", form);
      } else {
        res = await axios.post("/rora/main/messages/send", {
          threadId: selectedThreadId,
          text: body,
        });
      }

      const payload = res.data?.payload;
      if (payload) {
        setMessages((prev) => prev.map((row) => (
          String(row.id) === optimisticId
            ? { ...row, ...payload, meta: payload?.meta || row.meta || {}, pending: false }
            : row
        )));
      }
      pendingFiles.forEach(revokeComposerDraft);
      await refreshThreads();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to send message.");
      setMessages((prev) => prev.filter((row) => String(row.id) !== optimisticId));
      setComposerText(body);
      setComposerFiles(pendingFiles);
    } finally {
      setSending(false);
    }
  }, [composerText, composerFiles, selectedThreadId, user?.id, refreshThreads]);

  const toggleGroupMember = useCallback((contactId) => {
    setGroupMembers((prev) => (
      prev.includes(contactId)
        ? prev.filter((id) => id !== contactId)
        : [...prev, contactId]
    ));
  }, []);

  const createGroup = useCallback(async () => {
    if (groupMembers.length < 2) {
      toast.error("Select at least two members.");
      return;
    }
    setCreatingGroup(true);
    try {
      const res = await axios.post("/rora/main/messages/thread", {
        kind: "group",
        title: groupTitle.trim() || "Main Group",
        participantUserIds: groupMembers,
      });
      const id = res.data?.thread?.id;
      setGroupDraftOpen(false);
      setGroupMembers([]);
      setGroupTitle("");
      if (id) setSelectedThreadId(id);
      await refreshThreads();
      toast.success("Group thread created.");
    } catch (error) {
      toast.error(error?.response?.data?.message || "Could not create group.");
    } finally {
      setCreatingGroup(false);
    }
  }, [groupMembers, groupTitle, refreshThreads]);

  const openLookInto = useCallback((summary) => {
    const confirmEntry = window.confirm(
      `Enter ${summary?.verseName || summary?.verseKey} messaging now?`
    );
    if (!confirmEntry) return;
    const verseKey = summary?.navTarget?.verseKey || summary?.verseKey;
    if (!verseKey) return;
    const threadId = summary?.navTarget?.params?.threadId;
    const params = new URLSearchParams();
    params.set("surface", "messaging");
    if (threadId) params.set("threadId", String(threadId));
    navigate(`/verse/${verseKey}?${params.toString()}`);
  }, [navigate]);

  return (
    <section className="main-section main-messages-section">
      <div className="main-messages-layout">
        <div className="main-messaging-core">
          <aside className="main-messages-left">
            <div className="main-messages-header-stack">
              <h2>DM Chat</h2>
              <div className="main-messages-toolbar">
                <input
                  value={contactQuery}
                  onChange={(e) => setContactQuery(e.target.value)}
                  placeholder="Search contacts"
                />
                <button type="button" className="main-icon-btn" onClick={refreshThreads} aria-label="Refresh threads">
                  <RefreshCcw size={14} />
                </button>
                <button
                  type="button"
                  className="main-icon-btn"
                  onClick={() => setGroupDraftOpen((v) => !v)}
                  aria-label="Create group"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            {contactQuery.trim().length > 0 ? (
              <div className="main-contact-grid main-contact-grid-inline">
                {(contacts || []).slice(0, 8).map((contact) => (
                  <button
                    key={contact.id}
                    type="button"
                    className="main-contact-chip"
                    onClick={() => startDm(contact)}
                    disabled={startingDmId === contact.id}
                  >
                    {startingDmId === contact.id ? "Starting..." : `@${contact.username || contact.name}`}
                  </button>
                ))}
              </div>
            ) : null}

            {groupDraftOpen ? (
              <div className="main-group-draft">
                <input
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  placeholder="Group title"
                />
                <p>Select at least 2 members:</p>
                <div className="main-group-grid">
                  {(contacts || []).slice(0, 18).map((contact) => (
                    <button
                      key={`grp-${contact.id}`}
                      type="button"
                      className={`main-contact-chip${groupMembers.includes(contact.id) ? " is-on" : ""}`}
                      onClick={() => toggleGroupMember(contact.id)}
                    >
                      @{contact.username || contact.name}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={createGroup} disabled={creatingGroup}>
                  {creatingGroup ? "Creating..." : "Create Group"}
                </button>
              </div>
            ) : null}

            <div className="main-thread-list">
              {loadingThreads ? (
                <div className="main-empty-state">
                  <Loader2 size={14} className="spin" />
                  <p>Loading threads...</p>
                </div>
              ) : threads.length === 0 ? (
                <div className="main-empty-state">
                  <p>No conversations yet.</p>
                </div>
              ) : (
                threads.map((thread) => {
                  const avatar = threadAvatar(thread);
                  const name = thread.title || userLabel(thread.counterpart);
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      className={`main-thread-row${String(selectedThreadId) === String(thread.id) ? " is-selected" : ""}`}
                      onClick={() => setSelectedThreadId(thread.id)}
                    >
                      <div className="main-thread-row-body">
                        {avatar ? (
                          <img src={avatar} alt={name} className="main-thread-avatar" />
                        ) : (
                          <span className="main-thread-avatar is-fallback">{String(name || "U").charAt(0).toUpperCase()}</span>
                        )}
                        <div className="main-thread-row-copy">
                          <div className="main-thread-row-top">
                            <span>{name}</span>
                            {thread.unreadCount > 0 ? <small>{thread.unreadCount}</small> : null}
                          </div>
                          <p>{thread.lastMessage?.body === "[attachment]" ? "Attachment sent" : (thread.lastMessage?.body || "No messages yet")}</p>
                          <time>{formatShortDate(thread.lastMessage?.createdAt || thread.updatedAt)}</time>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <div className="main-messages-center">
            {!selectedThreadId ? (
              <div className="main-empty-state">
                <p>Select a conversation to start chatting.</p>
              </div>
            ) : (
              <>
                <header className="main-chat-head">
                  <div className="main-chat-head-main">
                    <h3>{selectedThread?.title || userLabel(selectedThread?.counterpart)}</h3>
                  </div>
                  <div className="main-vc-ready main-vc-ready-inline">
                    <p>Voice Control</p>
                    <div className="main-vc-actions">
                      <button type="button"><Phone size={12} /> Start</button>
                      <button type="button"><PhoneIncoming size={12} /> Join</button>
                    </div>
                  </div>
                </header>

                <div className="main-chat-body">
                  {pagination?.hasMore ? (
                    <button type="button" className="main-inline-btn" onClick={loadOlderMessages} disabled={loadingOlder}>
                      {loadingOlder ? "Loading..." : "Load older messages"}
                    </button>
                  ) : null}
                  {loadingThread ? (
                    <div className="main-empty-state">
                      <Loader2 size={14} className="spin" />
                      <p>Loading conversation...</p>
                    </div>
                  ) : threadError ? (
                    <div className="main-empty-state is-error">
                      <p>{threadError}</p>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="main-chat-empty-center">
                      <p>No messages yet.</p>
                    </div>
                  ) : (
                    messages.map((message) => {
                      const mine = String(message.senderId) === String(user?.id);
                      const media = messageMedia(message);
                      const messageMeta = normalizeMessageMeta(message?.meta);
                      const replyId = messageMeta.replyToMessageId || messageMeta.replyToId || null;
                      const replyTarget = replyId
                        ? messages.find((row) => String(row.id) === String(replyId))
                        : null;
                      const replyName = messageMeta.replyToName
                        || (replyTarget
                          ? (String(replyTarget.senderId) === String(user?.id) ? "You" : (selectedThread?.title || userLabel(selectedThread?.counterpart)))
                          : "Message");
                      const replySnippetRaw = messageMeta.replyToSnippet || replyTarget?.body || "";
                      const replySnippet = String(replySnippetRaw || "").trim() || "Reply";
                      const hideBody = String(message.body || "").trim() === "[attachment]" && media.length > 0;
                      return (
                        <article key={message.id} className={`main-chat-bubble${mine ? " from-self" : ""}`}>
                          {replyId ? (
                            <div className="main-chat-reply-preview">
                              <div className="main-chat-reply-preview-line" />
                              <div className="main-chat-reply-preview-copy">
                                <strong>{replyName}</strong>
                                <span>{replySnippet.slice(0, 120)}</span>
                              </div>
                            </div>
                          ) : null}
                          {media.length > 0 ? (
                            <div className="main-chat-media">
                              {media.map((item, idx) => {
                                const imageLike = isImageMime(item?.type) || isImageUrl(item?.url);
                                const key = `${message.id}-m-${idx}`;

                                if (imageLike && item?.url) {
                                  return (
                                    <a
                                      key={key}
                                      href={item.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="main-chat-attachment-link is-image"
                                    >
                                      <img
                                        src={item.url}
                                        alt={item?.name || "attachment"}
                                      />
                                    </a>
                                  );
                                }

                                if (item?.url) {
                                  return (
                                    <a
                                      key={key}
                                      href={item.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="main-chat-attachment-link is-file"
                                    >
                                      <FileText size={14} />
                                      <span>{item?.name || "attachment"}</span>
                                    </a>
                                  );
                                }

                                return (
                                  <span key={key} className="main-chat-attachment-link is-file">
                                    <FileText size={14} />
                                    <span>{item?.name || "attachment"}</span>
                                  </span>
                                );
                              })}
                            </div>
                          ) : null}
                          {message.body && !hideBody ? <p className="main-chat-text">{linkifyMessage(message.body)}</p> : null}
                          <time>{message.pending ? "Sending..." : formatShortDate(message.createdAt)}</time>
                        </article>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                <footer className="main-chat-compose">
                  {composerFiles.length > 0 ? (
                    <div className="main-chat-compose-files">
                      {composerFiles.map((draft) => (
                        <div key={draft.id} className="main-chat-compose-file">
                          <span>{draft.previewUrl ? "Image" : "File"}: {draft.name}</span>
                          <button
                            type="button"
                            aria-label={`Remove ${draft.name}`}
                            onClick={() => removeComposerFile(draft.id)}
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="main-chat-compose-row">
                    <button
                      type="button"
                      className="main-chat-attach-btn"
                      aria-label="Attach image or file"
                      title="Attach image or file"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Paperclip size={15} />
                    </button>
                    <input
                      ref={fileInputRef}
                      className="main-chat-attach-input"
                      type="file"
                      multiple
                      accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar,application/*,text/*"
                      onChange={onPickComposerFiles}
                    />
                    <textarea
                      ref={composerInputRef}
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      rows={1}
                      className="main-chat-compose-textarea"
                      placeholder="Message..."
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          sendMessage();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="main-chat-send-btn"
                      onClick={sendMessage}
                      disabled={sending || (!composerText.trim() && composerFiles.length === 0)}
                      aria-label="Send message"
                    >
                      {sending ? <Loader2 size={15} className="spin" /> : <SendHorizontal size={15} />}
                    </button>
                  </div>
                </footer>
              </>
            )}
          </div>
        </div>

        <aside className="main-look-into">
          <div className="main-section-head">
            <h3>Look Into</h3>
            <p>Unread verse bridge to direct verse messaging.</p>
          </div>
          {loadingLookInto ? (
            <div className="main-empty-state">
              <Loader2 size={14} className="spin" />
              <p>Loading summaries...</p>
            </div>
          ) : lookInto.length === 0 ? (
            <div className="main-empty-state">
              <p>No joined verse summaries.</p>
            </div>
          ) : (
            <div className="main-look-into-list">
              {lookInto.map((summary) => {
                const meta = getVerseMeta(summary.verseKey, metaMap);
                const Renderer = resolveLookIntoRenderer(summary.verseKey);
                return (
                  <Renderer
                    key={`${summary.verseKey}-${summary.subaccountId}`}
                    summary={summary}
                    meta={meta}
                    onClick={openLookInto}
                  />
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
