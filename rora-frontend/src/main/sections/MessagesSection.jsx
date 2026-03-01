import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Phone, PhoneIncoming, Plus, RefreshCcw } from "lucide-react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import axios from "../../axios.jsx";
import { resolveLookIntoRenderer } from "../contracts/rendererRegistry.js";
import { formatShortDate, getVerseMeta, mergeVerseMetadata } from "../utils/verseVisuals.js";
import { useAuth } from "../../useAuth.js";

function normalizeMedia(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      return [{ url: value, type: "image" }];
    }
  }
  if (typeof value === "object") return [value];
  return [];
}

function messageMedia(message) {
  const meta = message?.meta || {};
  return normalizeMedia(meta.media || meta.attachments || []);
}

function userLabel(entity) {
  if (!entity) return "Unknown";
  return entity.name || entity.username || "Unknown";
}

function mergeById(rows = []) {
  const map = new Map();
  for (const row of rows) map.set(String(row.id), row);
  return [...map.values()];
}

export default function MessagesSection() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const bottomRef = useRef(null);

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
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, selectedThreadId]);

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

  const sendMessage = useCallback(async () => {
    const body = composerText.trim();
    if (!selectedThreadId || !body || !user?.id) return;
    setSending(true);

    const optimisticId = `tmp_${Date.now()}`;
    const optimistic = {
      id: optimisticId,
      threadId: selectedThreadId,
      senderId: user.id,
      body,
      createdAt: new Date().toISOString(),
      pending: true,
      meta: {},
    };
    setMessages((prev) => [...prev, optimistic]);
    setComposerText("");

    try {
      const res = await axios.post("/rora/main/messages/send", {
        threadId: selectedThreadId,
        text: body,
      });
      const payload = res.data?.payload;
      if (payload) {
        setMessages((prev) => prev.map((row) => (
          String(row.id) === optimisticId ? { ...row, ...payload, pending: false } : row
        )));
      }
      await refreshThreads();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to send message.");
      setMessages((prev) => prev.filter((row) => String(row.id) !== optimisticId));
      setComposerText(body);
    } finally {
      setSending(false);
    }
  }, [composerText, selectedThreadId, user?.id, refreshThreads]);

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
        <aside className="main-messages-left">
          <div className="main-messages-header-row">
            <h2>Messages</h2>
            <button type="button" className="main-icon-btn" onClick={refreshThreads}>
              <RefreshCcw size={14} />
            </button>
          </div>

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
              threads.map((thread) => (
                <button
                  key={thread.id}
                  type="button"
                  className={`main-thread-row${String(selectedThreadId) === String(thread.id) ? " is-selected" : ""}`}
                  onClick={() => setSelectedThreadId(thread.id)}
                >
                  <div className="main-thread-row-top">
                    <span>{thread.title || userLabel(thread.counterpart)}</span>
                    {thread.unreadCount > 0 ? <small>{thread.unreadCount}</small> : null}
                  </div>
                  <p>{thread.lastMessage?.body || "No messages yet"}</p>
                  <time>{formatShortDate(thread.lastMessage?.createdAt || thread.updatedAt)}</time>
                </button>
              ))
            )}
          </div>

          <div className="main-start-dm">
            <div className="main-messages-header-row">
              <h3>DM / Group</h3>
              <button type="button" className="main-icon-btn" onClick={() => setGroupDraftOpen((v) => !v)}>
                <Plus size={14} />
              </button>
            </div>
            <input
              value={contactQuery}
              onChange={(e) => setContactQuery(e.target.value)}
              placeholder="Search contacts"
            />
            <div className="main-contact-grid">
              {(contacts || []).slice(0, 12).map((contact) => (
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

            <div className="main-vc-ready">
              <div>
                <p>Voice Control</p>
                <span>Prepared for start/join/pending call states.</span>
              </div>
              <div className="main-vc-actions">
                <button type="button"><Phone size={12} /> Start</button>
                <button type="button"><PhoneIncoming size={12} /> Join</button>
              </div>
            </div>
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
                <div>
                  <h3>{selectedThread?.title || userLabel(selectedThread?.counterpart)}</h3>
                  <p>{selectedThread?.kind === "group" ? "Group thread" : "Direct message"}</p>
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
                  <div className="main-empty-state">
                    <p>No messages yet.</p>
                  </div>
                ) : (
                  messages.map((message) => {
                    const mine = String(message.senderId) === String(user?.id);
                    const media = messageMedia(message);
                    return (
                      <article key={message.id} className={`main-chat-bubble${mine ? " from-self" : ""}`}>
                        {media.length > 0 ? (
                          <div className="main-chat-media">
                            {media.map((item, idx) => (
                              <img
                                key={`${message.id}-m-${idx}`}
                                src={item?.url || item}
                                alt={item?.alt || "attachment"}
                              />
                            ))}
                          </div>
                        ) : null}
                        {message.body ? <p>{message.body}</p> : null}
                        <time>{message.pending ? "Sending..." : formatShortDate(message.createdAt)}</time>
                      </article>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <footer className="main-chat-compose">
                <textarea
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  rows={2}
                  placeholder="Message..."
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                />
                <button type="button" onClick={sendMessage} disabled={sending || !composerText.trim()}>
                  {sending ? "Sending..." : "Send"}
                </button>
              </footer>
            </>
          )}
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
