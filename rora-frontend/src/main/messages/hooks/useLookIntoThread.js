import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../axios.jsx";
import { buildCursor, dedupeById } from "../lib/cursorUtils.js";
import { buildLookIntoRows, groupLookIntoByVerse, toLookIntoMessage } from "../lib/messageNormalize.js";

export default function useLookIntoThread({ metaMap = {} } = {}) {
  const [lookInto, setLookInto] = useState([]);
  const [lookIntoThread, setLookIntoThread] = useState(null);
  const [lookIntoMessages, setLookIntoMessages] = useState([]);
  const [lookIntoPagination, setLookIntoPagination] = useState({ hasMore: false, nextCursor: null });

  const [loadingLookInto, setLoadingLookInto] = useState(true);
  const [loadingLookIntoThread, setLoadingLookIntoThread] = useState(false);
  const [lookIntoThreadError, setLookIntoThreadError] = useState("");
  const [lookIntoSelfSubaccountId, setLookIntoSelfSubaccountId] = useState(null);

  const sinceCursorRef = useRef(null);
  const threadRef = useRef(null);

  const lookIntoRows = useMemo(() => buildLookIntoRows(lookInto, metaMap), [lookInto, metaMap]);
  const groupedLookInto = useMemo(() => groupLookIntoByVerse(lookIntoRows), [lookIntoRows]);

  const loadLookInto = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoadingLookInto(true);
    try {
      const res = await axios.get("/rora/main/messages/look-into");
      setLookInto(Array.isArray(res.data?.summaries) ? res.data.summaries : []);
    } catch {
      if (!silent) setLookInto([]);
    } finally {
      if (!silent) setLoadingLookInto(false);
    }
  }, []);

  const markLookIntoRead = useCallback(async (target) => {
    if (!target?.verseKey || !target?.threadId) return;
    try {
      await axios.post("/rora/main/messages/look-into/read", {
        verseKey: target.verseKey,
        threadId: target.threadId,
      });

      setLookInto((prev) => prev.map((summary) => {
        if (String(summary?.verseKey) !== String(target?.verseKey)) return summary;

        const currentThreads = Array.isArray(summary?.threads) ? summary.threads : [];
        const nextThreads = currentThreads.map((thread) => (
          String(thread?.threadId) === String(target?.threadId)
            ? { ...thread, unreadCount: 0 }
            : thread
        ));

        const oldThreadUnread = currentThreads.find((thread) => String(thread?.threadId) === String(target?.threadId))?.unreadCount || 0;
        const nextUnread = Math.max(0, Number(summary?.unreadCount || 0) - Number(oldThreadUnread || 0));

        return {
          ...summary,
          threads: nextThreads,
          unreadCount: nextUnread,
          hasUnread: nextUnread > 0,
        };
      }));
    } catch {
      // best effort
    }
  }, []);

  const loadLookIntoThread = useCallback(async (
    target,
    {
      since = null,
      silent = false,
      markReadOnLoad = false,
    } = {}
  ) => {
    if (!target?.verseKey || !target?.threadId) return [];

    if (!silent && !since) {
      setLoadingLookIntoThread(true);
      setLookIntoThreadError("");
    }

    try {
      const res = await axios.get("/rora/main/messages/look-into/thread", {
        params: {
          verseKey: target.verseKey,
          threadId: target.threadId,
          limit: 50,
          ...(since ? { since } : {}),
        },
      });

      const rows = (res.data?.messages || []).map(toLookIntoMessage);
      setLookIntoMessages((prev) => (
        since ? dedupeById([...prev, ...rows]) : rows
      ));

      setLookIntoPagination(res.data?.pagination || { hasMore: false, nextCursor: null });
      setLookIntoSelfSubaccountId(res.data?.selfSubaccountId || null);

      const nextCursor = res.data?.pagination?.nextCursor || buildCursor(rows[rows.length - 1]?.createdAt, rows[rows.length - 1]?.messageId);
      if (nextCursor) {
        sinceCursorRef.current = nextCursor;
      } else if (!since) {
        sinceCursorRef.current = null;
      }

      setLookIntoThread((prev) => ({
        ...(prev || {}),
        ...target,
        thread: res.data?.thread || prev?.thread || null,
        enterVerseUrl: res.data?.enterVerseUrl || target.enterVerseUrl || prev?.enterVerseUrl || null,
      }));

      if (markReadOnLoad) {
        await markLookIntoRead(target);
      }

      return rows;
    } catch (error) {
      if (!since && !silent) {
        setLookIntoThreadError(error?.response?.data?.error || "Failed to load Look Into thread.");
      }
      return [];
    } finally {
      if (!silent && !since) setLoadingLookIntoThread(false);
    }
  }, [markLookIntoRead]);

  const openLookIntoThread = useCallback(async (row) => {
    if (!row?.verseKey || !row?.threadId) return;
    if (row?.capabilities?.canPreview === false) {
      throw new Error("This verse does not allow thread previews.");
    }

    setLookIntoThread(row);
    sinceCursorRef.current = null;
    await loadLookIntoThread(row, { since: null, markReadOnLoad: true });
  }, [loadLookIntoThread]);

  const sendLookIntoMessage = useCallback(async ({
    target,
    text,
    files = [],
    gif = null,
    onUploadProgress,
  }) => {
    const threadTarget = target || threadRef.current;
    if (!threadTarget?.verseKey || !threadTarget?.threadId) throw new Error("Missing Look Into target thread");

    const body = String(text || "").trim();
    const hasFiles = Array.isArray(files) && files.length > 0;
    const safeGif = gif && typeof gif === "object" ? gif : null;

    if (!body && !hasFiles && !safeGif) {
      throw new Error("text or attachments required");
    }

    const form = new FormData();
    form.append("verseKey", String(threadTarget.verseKey));
    form.append("threadId", String(threadTarget.threadId));
    if (body) form.append("text", body);
    if (safeGif?.url) {
      form.append("gif", JSON.stringify({
        type: "gif",
        provider: safeGif.provider || "giphy",
        providerId: safeGif.providerId || safeGif.id || null,
        url: safeGif.url,
        previewUrl: safeGif.previewUrl || null,
        width: Number(safeGif.width) || null,
        height: Number(safeGif.height) || null,
      }));
    }

    for (const item of files || []) {
      if (item?.file instanceof File) {
        form.append("attachments", item.file, item.name || item.file.name || "attachment");
      }
    }

    const res = await axios.post("/rora/main/messages/look-into/send", form, {
      onUploadProgress: (event) => {
        if (!event?.total || typeof onUploadProgress !== "function") return;
        const percent = Math.max(1, Math.min(100, Math.round((event.loaded / event.total) * 100)));
        onUploadProgress(percent);
      },
    });

    const payload = toLookIntoMessage(res.data?.message || {});
    if (payload?.id) {
      const nextCursor = buildCursor(payload.createdAt, payload.messageId || payload.id);
      if (nextCursor) sinceCursorRef.current = nextCursor;
      await markLookIntoRead(threadTarget);
      await loadLookInto({ silent: true });
    }

    return { payload };
  }, [loadLookInto, markLookIntoRead]);

  const clearLookIntoThread = useCallback(() => {
    setLookIntoThread(null);
    setLookIntoMessages([]);
    sinceCursorRef.current = null;
  }, []);

  useEffect(() => {
    threadRef.current = lookIntoThread;
  }, [lookIntoThread]);

  return {
    lookInto,
    lookIntoRows,
    groupedLookInto,
    lookIntoThread,
    lookIntoMessages,
    lookIntoPagination,
    loadingLookInto,
    loadingLookIntoThread,
    lookIntoThreadError,
    lookIntoSelfSubaccountId,
    sinceCursorRef,
    threadRef,
    setLookIntoMessages,
    loadLookInto,
    loadLookIntoThread,
    openLookIntoThread,
    markLookIntoRead,
    sendLookIntoMessage,
    clearLookIntoThread,
  };
}
