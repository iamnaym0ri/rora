import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import "../main/main.css";

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function userLabel(entity) {
  if (!entity) return "Unknown";
  return entity.name || entity.username || "Unknown";
}

function mergeById(rows = []) {
  const map = new Map();
  for (const row of rows) {
    map.set(String(row.id), row);
  }
  return [...map.values()];
}

export default function Messages() {
  const { user } = useAuth();
  const bottomRef = useRef(null);

  const [threads, setThreads] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [selectedThreadId, setSelectedThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pagination, setPagination] = useState({
    hasMore: false,
    nextBefore: null,
    limit: 60,
  });
  const [threadError, setThreadError] = useState("");
  const [text, setText] = useState("");
  const [contactQuery, setContactQuery] = useState("");
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [startingDmId, setStartingDmId] = useState(null);

  const loadContacts = useCallback(async (query = "") => {
    try {
      const res = await axios.get("/rora/main/messages/contacts", {
        params: query.trim() ? { q: query.trim() } : {},
      });
      setContacts(res.data.contacts || []);
    } catch (error) {
      console.error("Failed to load contacts:", error);
      setContacts([]);
    }
  }, []);

  const refreshThreads = useCallback(async () => {
    setLoadingThreads(true);
    try {
      const threadRes = await axios.get("/rora/main/messages/threads");
      const nextThreads = threadRes.data.threads || [];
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
      console.error("Failed to load messaging threads:", error);
      toast.error("Failed to load message threads");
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
        params: {
          limit: 40,
          ...(before ? { before } : {}),
        },
      });

      const nextMessages = res.data.messages || [];
      const nextPagination = res.data.pagination || {
        hasMore: false,
        nextBefore: null,
        limit: 40,
      };

      setMessages((prev) => {
        if (appendOlder) return mergeById([...nextMessages, ...prev]);
        return nextMessages;
      });
      setPagination(nextPagination);

      if (!appendOlder) {
        await axios.post(`/rora/main/messages/threads/${threadId}/read`);
        setThreads((prev) =>
          prev.map((row) => (
            String(row.id) === String(threadId)
              ? { ...row, unreadCount: 0 }
              : row
          ))
        );
      }
    } catch (error) {
      console.error("Failed to load thread:", error);
      setThreadError(error?.response?.data?.message || "Failed to load conversation");
    } finally {
      if (appendOlder) setLoadingOlder(false);
      else setLoadingThread(false);
    }
  }, []);

  useEffect(() => {
    refreshThreads();
    loadContacts("");
  }, [refreshThreads, loadContacts]);

  useEffect(() => {
    if (!selectedThreadId) return;
    loadThread(selectedThreadId, { before: null, appendOlder: false });
  }, [selectedThreadId, loadThread]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadContacts(contactQuery);
    }, 220);
    return () => clearTimeout(timer);
  }, [contactQuery, loadContacts]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, selectedThreadId]);

  const selectedThreadSummary = useMemo(
    () => threads.find((row) => String(row.id) === String(selectedThreadId)) || null,
    [threads, selectedThreadId]
  );

  const startDm = async (contact) => {
    try {
      setStartingDmId(contact.id);
      const res = await axios.post("/rora/main/messages/thread", {
        kind: "dm",
        targetUserId: contact.id,
      });
      const id = res.data?.thread?.id;
      if (!id) return;
      setSelectedThreadId(id);
      await refreshThreads();
    } catch (error) {
      console.error("Failed to start DM:", error);
      toast.error("Could not start DM");
    } finally {
      setStartingDmId(null);
    }
  };

  const loadOlderMessages = async () => {
    if (!selectedThreadId || !pagination?.hasMore || !pagination?.nextBefore) return;
    await loadThread(selectedThreadId, {
      before: pagination.nextBefore,
      appendOlder: true,
    });
  };

  const sendMessage = async () => {
    const body = text.trim();
    if (!selectedThreadId || !body || !user?.id) return;
    setSending(true);

    const optimisticId = `tmp_${Date.now()}`;
    const optimisticMessage = {
      id: optimisticId,
      threadId: selectedThreadId,
      senderId: user.id,
      body,
      createdAt: new Date().toISOString(),
      pending: true,
    };

    setMessages((prev) => [...prev, optimisticMessage]);
    setText("");

    try {
      const res = await axios.post("/rora/main/messages/send", {
        threadId: selectedThreadId,
        text: body,
      });
      const saved = res.data?.payload;
      if (saved) {
        setMessages((prev) =>
          prev.map((msg) => (
            String(msg.id) === optimisticId
              ? { ...msg, ...saved, pending: false }
              : msg
          ))
        );
      }
      await refreshThreads();
    } catch (error) {
      console.error("Send message failed:", error);
      const message = error?.response?.data?.message || "Failed to send message";
      toast.error(message);
      setMessages((prev) => prev.filter((msg) => String(msg.id) !== optimisticId));
      setText(body);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="main-messages">
      <div className="main-messages-sidebar">
        <div className="main-messages-sidebar-header">
          <h2 className="main-messages-sidebar-title">Messages</h2>
          <button className="main-thread-refresh" onClick={refreshThreads}>
            Refresh
          </button>
        </div>

        <div className="main-messages-thread-list">
          {loadingThreads ? (
            <div className="main-messages-empty">
              <p className="main-messages-empty-title">Loading threads...</p>
            </div>
          ) : threads.length === 0 ? (
            <div className="main-messages-empty">
              <p className="main-messages-empty-title">No conversations yet</p>
              <p className="main-messages-empty-hint">Start a conversation below</p>
            </div>
          ) : (
            threads.map((row) => (
              <button
                key={row.id}
                className={`main-messages-thread-item ${String(selectedThreadId) === String(row.id) ? "is-selected" : ""}`}
                onClick={() => setSelectedThreadId(row.id)}
              >
                <div className="main-thread-line">
                  <span>{row.title || userLabel(row.counterpart)}</span>
                  {row.unreadCount > 0 && <span className="main-thread-unread">{row.unreadCount}</span>}
                </div>
                <p className="main-thread-preview">{row.lastMessage?.body || "No messages yet"}</p>
                <span className="main-thread-time">
                  {formatTime(row.lastMessage?.createdAt || row.updatedAt)}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="main-messages-contacts">
          <p className="main-messages-contact-title">Start DM</p>
          <input
            className="main-contact-search"
            value={contactQuery}
            onChange={(e) => setContactQuery(e.target.value)}
            placeholder="Search contacts"
          />
          {(contacts || []).slice(0, 12).map((contact) => (
            <button
              key={contact.id}
              className="main-contact-item"
              onClick={() => startDm(contact)}
              disabled={startingDmId === contact.id}
            >
              {startingDmId === contact.id ? "Starting..." : `@${contact.username || contact.name}`}
            </button>
          ))}
          {(contacts || []).length === 0 && (
            <p className="main-messages-empty-hint">No matching contacts.</p>
          )}

          <div className="main-vc-placeholder">
            <p style={{ fontWeight: 500, fontSize: "0.88rem" }}>Voice Channels</p>
            <p style={{ fontSize: "0.78rem" }}>
              VC foundation is active here and ready for later expansion.
            </p>
          </div>
        </div>
      </div>

      <div className="main-messages-conversation">
        {!selectedThreadId ? (
          <div className="main-messages-empty">
            <p className="main-messages-empty-title">Select a conversation</p>
            <p className="main-messages-empty-hint">Choose a thread or start a DM</p>
          </div>
        ) : (
          <>
            <div className="main-messages-conv-header">
              <h3 style={{ margin: 0 }}>
                {selectedThreadSummary?.title || userLabel(selectedThreadSummary?.counterpart)}
              </h3>
              <p className="main-thread-time">
                {selectedThreadSummary?.kind === "group" ? "Group Thread" : "Direct Message"}
              </p>
            </div>

            <div className="main-messages-conv-body">
              {pagination?.hasMore && (
                <div className="main-message-loader-wrap">
                  <button
                    className="main-message-loader-btn"
                    onClick={loadOlderMessages}
                    disabled={loadingOlder}
                  >
                    {loadingOlder ? "Loading older..." : "Load older messages"}
                  </button>
                </div>
              )}

              {loadingThread ? (
                <p className="main-messages-empty-hint">Loading conversation...</p>
              ) : threadError ? (
                <p className="main-messages-empty-hint">{threadError}</p>
              ) : messages.length === 0 ? (
                <p className="main-messages-empty-hint">No messages yet. Send the first one.</p>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`main-message-bubble ${
                      String(message.senderId) === String(user?.id) ? "from-self" : "from-other"
                    }`}
                  >
                    <p>{message.body}</p>
                    <span>
                      {message.pending ? "Sending..." : formatTime(message.createdAt)}
                    </span>
                  </div>
                ))
              )}
              <div ref={bottomRef} />
            </div>

            <div className="main-messages-conv-footer">
              <textarea
                className="main-message-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Write a message..."
                rows={2}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
              />
              <button
                className="main-message-send"
                onClick={sendMessage}
                disabled={sending || !text.trim()}
              >
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
