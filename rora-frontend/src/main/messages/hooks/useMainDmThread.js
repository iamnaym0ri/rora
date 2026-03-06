import { useCallback, useRef, useState } from "react";
import axios from "../../../axios.jsx";
import { buildCursor, dedupeById, firstTextId } from "../lib/cursorUtils.js";
import { toMainMessage } from "../lib/messageNormalize.js";

const DEFAULT_LIMIT = 40;

function sanitizeText(value) {
  return String(value || "").trim();
}

export default function useMainDmThread() {
  const [threads, setThreads] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [selectedThreadId, setSelectedThreadId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pagination, setPagination] = useState({ hasMore: false, nextBefore: null, nextSince: null, limit: DEFAULT_LIMIT });

  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [threadError, setThreadError] = useState("");
  const [startingDmId, setStartingDmId] = useState(null);

  const sinceCursorRef = useRef(null);
  const pendingThreadIdRef = useRef(null);

  const loadContacts = useCallback(async (query = "") => {
    try {
      const q = sanitizeText(query);
      const res = await axios.get("/rora/main/messages/contacts", {
        params: q ? { q } : {},
      });
      setContacts(Array.isArray(res.data?.contacts) ? res.data.contacts : []);
    } catch {
      setContacts([]);
    }
  }, []);

  const refreshThreads = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingThreads(true);
    try {
      const res = await axios.get("/rora/main/messages/threads");
      const nextThreads = Array.isArray(res.data?.threads) ? res.data.threads : [];
      setThreads(nextThreads);

      const pendingThreadId = String(pendingThreadIdRef.current || "");
      if (pendingThreadId) {
        const hit = nextThreads.find((row) => String(row?.id) === pendingThreadId);
        if (hit?.id) {
          setSelectedThreadId(hit.id);
          pendingThreadIdRef.current = null;
          return;
        }
      }

      setSelectedThreadId((prev) => {
        if (!prev && nextThreads.length > 0) return nextThreads[0].id;
        if (prev && nextThreads.some((row) => String(row?.id) === String(prev))) return prev;
        return nextThreads[0]?.id || null;
      });
    } finally {
      if (!silent) setLoadingThreads(false);
    }
  }, []);

  const markThreadRead = useCallback(async (threadId, readAt = null) => {
    if (!threadId) return;
    try {
      if (readAt) {
        await axios.post("/rora/main/messages/read", {
          threadId,
          readAt,
        });
      } else {
        await axios.post(`/rora/main/messages/threads/${threadId}/read`);
      }
    } catch {
      // best-effort
    }

    setThreads((prev) => prev.map((row) => (
      String(row?.id) === String(threadId)
        ? { ...row, unreadCount: 0 }
        : row
    )));
  }, []);

  const loadThread = useCallback(async (
    threadId,
    {
      before = null,
      appendOlder = false,
      since = null,
      silent = false,
      markReadOnLoad = true,
    } = {}
  ) => {
    if (!threadId) return [];

    if (!silent) {
      if (appendOlder) setLoadingOlder(true);
      else if (!since) setLoadingThread(true);
      if (!since) setThreadError("");
    }

    try {
      const res = await axios.get(`/rora/main/messages/threads/${threadId}`, {
        params: {
          limit: DEFAULT_LIMIT,
          ...(before ? { before } : {}),
          ...(since ? { since } : {}),
        },
      });

      const nextMessages = (res.data?.messages || []).map(toMainMessage);
      setMessages((prev) => (
        since
          ? dedupeById([...prev, ...nextMessages])
          : appendOlder
            ? dedupeById([...nextMessages, ...prev])
            : nextMessages
      ));

      const nextPagination = res.data?.pagination || { hasMore: false, nextBefore: null, nextSince: null, limit: DEFAULT_LIMIT };
      setPagination((prev) => ({ ...prev, ...nextPagination }));

      const newest = nextMessages[nextMessages.length - 1];
      const nextSince = nextPagination?.nextSince || buildCursor(newest?.createdAt, newest?.id);
      if (nextSince) {
        sinceCursorRef.current = nextSince;
      } else if (!since && nextMessages.length === 0) {
        sinceCursorRef.current = null;
      }

      if (!appendOlder && !since && markReadOnLoad) {
        await markThreadRead(threadId);
      }

      if (newest) {
        setThreads((prev) => prev.map((row) => (
          String(row?.id) === String(threadId)
            ? {
                ...row,
                lastMessage: {
                  id: newest.id,
                  senderId: newest.senderId,
                  body: newest.body,
                  createdAt: newest.createdAt,
                },
                updatedAt: newest.createdAt || row.updatedAt,
              }
            : row
        )));
      }

      return nextMessages;
    } catch (error) {
      if (!since && !silent) {
        setThreadError(error?.response?.data?.message || "Failed to load conversation.");
      }
      return [];
    } finally {
      if (!silent) {
        if (appendOlder) setLoadingOlder(false);
        else if (!since) setLoadingThread(false);
      }
    }
  }, [markThreadRead]);

  const loadOlderMessages = useCallback(async () => {
    if (!selectedThreadId || !pagination?.hasMore || !pagination?.nextBefore) return;
    await loadThread(selectedThreadId, {
      before: pagination.nextBefore,
      appendOlder: true,
    });
  }, [loadThread, pagination, selectedThreadId]);

  const startDm = useCallback(async (contact) => {
    if (!contact?.id) return null;
    try {
      setStartingDmId(contact.id);
      const res = await axios.post("/rora/main/messages/thread", {
        kind: "dm",
        targetUserId: contact.id,
      });

      const threadId = firstTextId(res.data?.thread?.id);
      if (threadId) {
        pendingThreadIdRef.current = threadId;
        setSelectedThreadId(threadId);
        await refreshThreads({ silent: true });
        return threadId;
      }
      return null;
    } finally {
      setStartingDmId(null);
    }
  }, [refreshThreads]);

  const createGroup = useCallback(async ({ title, memberIds = [] }) => {
    const members = Array.from(new Set((memberIds || []).map((id) => Number(id)).filter((id) => Number.isFinite(id))));
    if (members.length < 2) {
      throw new Error("Select at least two members.");
    }

    const res = await axios.post("/rora/main/messages/thread", {
      kind: "group",
      title: sanitizeText(title) || "Main Group",
      participantUserIds: members,
    });

    const threadId = firstTextId(res.data?.thread?.id);
    if (threadId) {
      pendingThreadIdRef.current = threadId;
      setSelectedThreadId(threadId);
      await refreshThreads({ silent: true });
    }
    return threadId;
  }, [refreshThreads]);

  const sendMainMessage = useCallback(async ({
    threadId,
    text,
    files = [],
    onUploadProgress,
  }) => {
    const body = sanitizeText(text);
    if (!threadId) throw new Error("Missing thread ID");
    if (!body && files.length === 0) throw new Error("Message text or attachments are required");

    const hasFiles = Array.isArray(files) && files.length > 0;

    try {
      let res;
      if (hasFiles) {
        const form = new FormData();
        form.append("threadId", String(threadId));
        if (body) form.append("text", body);
        for (const file of files) {
          if (file?.file instanceof File) {
            form.append("attachments", file.file, file.name || file.file.name || "attachment");
          }
        }
        res = await axios.post("/rora/main/messages/send", form, {
          onUploadProgress: (event) => {
            if (!event?.total || typeof onUploadProgress !== "function") return;
            const percent = Math.max(1, Math.min(100, Math.round((event.loaded / event.total) * 100)));
            onUploadProgress(percent);
          },
        });
      } else {
        res = await axios.post("/rora/main/messages/send", {
          threadId,
          text: body,
        });
      }

      const payload = toMainMessage(res.data?.payload || {});
      if (payload?.id) {
        const nextCursor = buildCursor(payload.createdAt, payload.id);
        if (nextCursor) sinceCursorRef.current = nextCursor;
        await markThreadRead(threadId, payload.createdAt || null);
        await refreshThreads({ silent: true });
      }

      return { payload, attachmentsDeferred: false };
    } catch (error) {
      // Graceful fallback for attachment parity uncertainty: if text exists, try text-only.
      if (hasFiles && body) {
        try {
          const fallback = await axios.post("/rora/main/messages/send", {
            threadId,
            text: body,
          });
          const payload = toMainMessage(fallback.data?.payload || {});
          if (payload?.id) {
            const nextCursor = buildCursor(payload.createdAt, payload.id);
            if (nextCursor) sinceCursorRef.current = nextCursor;
            await markThreadRead(threadId, payload.createdAt || null);
            await refreshThreads({ silent: true });
          }
          return { payload, attachmentsDeferred: true };
        } catch {
          throw error;
        }
      }
      throw error;
    }
  }, [markThreadRead, refreshThreads]);

  const openMainThread = useCallback((threadId) => {
    if (!threadId) return;
    setSelectedThreadId(threadId);
  }, []);

  const primePendingThreadFromStorage = useCallback(() => {
    try {
      const pending = sessionStorage.getItem("main.messages.openThreadId");
      if (!pending) return null;
      pendingThreadIdRef.current = pending;
      sessionStorage.removeItem("main.messages.openThreadId");
      return pending;
    } catch {
      return null;
    }
  }, []);

  return {
    threads,
    contacts,
    selectedThreadId,
    messages,
    pagination,
    loadingThreads,
    loadingThread,
    loadingOlder,
    threadError,
    startingDmId,
    sinceCursorRef,
    pendingThreadIdRef,
    setSelectedThreadId,
    setMessages,
    setThreads,
    loadContacts,
    refreshThreads,
    loadThread,
    loadOlderMessages,
    markThreadRead,
    startDm,
    createGroup,
    sendMainMessage,
    openMainThread,
    primePendingThreadFromStorage,
  };
}
