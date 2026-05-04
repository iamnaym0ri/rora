import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, EllipsisVertical, Search, X } from "lucide-react";
import axios from "../../axios.jsx";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import LoadingState from "../../components/LoadingState.jsx";
import { formatShortDate } from "../../main/utils/verseVisuals.js";
import "../../verse.css";

function toTs(value) {
  const ts = value ? new Date(value).getTime() : 0;
  return Number.isFinite(ts) ? ts : 0;
}

function safeLower(value) {
  return String(value || "").trim().toLowerCase();
}

function buildGroupFallbackTitle(thread) {
  const others = Array.isArray(thread?.others) ? thread.others : [];
  const labels = others
    .map((member) => member?.profiledata?.name || member?.profiledata?.username || "")
    .filter(Boolean)
    .slice(0, 3);
  return labels.length ? labels.join(", ") : "Group chat";
}

function formatThreadPreview(text) {
  if (!text) return "No messages yet";
  if (String(text) === "[attachment]" || String(text) === "[media]") return "Attachment sent";
  return String(text);
}

export default function DmThreadsBlock({ data, ui }) {
  const { emitIntent, routeState, userSubAccount, isAestheticTablet, tabletSection, verseRooms } = useVerse();
  const runtime = useVerseRuntime();

  const verseType = data?.verseType || runtime.verseType;
  const verseId = runtime.verseId;
  const isTabletMessages = isAestheticTablet && tabletSection === "messages";
  const defaultPublicRoom = Array.isArray(verseRooms)
    ? verseRooms.find((room) => room?.is_private !== true)
    : null;
  const fallbackRoomKey = runtime.mode === "self-verse" && verseId
    ? `verse-${verseId}-global`
    : "aesthetics-global";
  const requestedGlobalKey = String(
    defaultPublicRoom?.name ||
    (verseType ? `${String(verseType).trim().toLowerCase()}-global` : fallbackRoomKey)
  ).trim();

  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
  const resolveMediaUrl = (url) => {
    if (!url) return "";
    const u = String(url);
    if (/^https?:\/\//i.test(u) || u.startsWith("data:") || u.startsWith("blob:")) return u;
    if (!API_BASE_URL) return u;
    if (u.startsWith("/")) return `${API_BASE_URL}${u}`;
    return `${API_BASE_URL}/${u}`;
  };

  const initialThreads = useMemo(() => {
    const fromAcc = userSubAccount?.acc_settings?.dm_threads;
    if (Array.isArray(fromAcc) && fromAcc.length) return fromAcc;

    return (
      data?.seedChats || [
        { id: "dm-1", title: "Lucia", last: "yo you alive?", handle: "@lucia" },
        { id: "dm-2", title: "Void", last: "send the fits", handle: "@void" },
        { id: "dm-3", title: "Dust", last: "industrial palette is insane", handle: "@dust" },
      ]
    );
  }, [data, userSubAccount]);

  const [threads, setThreads] = useState(initialThreads);
  const [globalSummary, setGlobalSummary] = useState({
    unreadCount: 0,
    latestMessagePreview: "",
    latestMessageAt: null,
  });
  const [loading, setLoading] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectionAction, setSelectionAction] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupTitleOpen, setGroupTitleOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [errorText, setErrorText] = useState("");

  const autoSelectedRef = useRef(false);
  const menuRef = useRef(null);
  const mountedRef = useRef(true);
  const hasCachedDmThreads =
    Array.isArray(userSubAccount?.acc_settings?.dm_threads) &&
    userSubAccount.acc_settings.dm_threads.length > 0;

  const active = routeState?.activeDmThreadId || null;
  const activeRoomKey = routeState?.activeRoomKey || null;
  const chatMode = routeState?.chatMode || null;

  const intent = useCallback(
    (type, payload = {}) => emitIntent({ type, from: "DmThreadsBlock", payload }),
    [emitIntent]
  );

  const normalizeThread = useCallback((row) => {
    const t = row && typeof row === "object" ? row : {};
    const isGroup = !!(t.isGroup ?? t.is_group);
    const other = t.other || null;
    const otherPd = other?.profiledata || {};
    const others = Array.isArray(t.others) ? t.others : [];
    const members = Array.isArray(t.members) ? t.members : [];
    const username = otherPd.username || "";
    const title = isGroup
      ? (t.title || buildGroupFallbackTitle(t))
      : (otherPd.name || username || t.title || "Direct Message");
    const pfp = isGroup ? (others[0]?.profiledata?.pfp || null) : (otherPd.pfp || null);
    const searchBlob = [
      title,
      username,
      ...others.map((member) => member?.profiledata?.username || ""),
      ...others.map((member) => member?.profiledata?.name || ""),
      ...members.map((member) => member?.profiledata?.username || ""),
    ].join(" ");

    return {
      kind: "dm",
      id: String(t.id),
      threadId: t.id,
      title,
      handle: !isGroup && username ? `@${username}` : "",
      username,
      pfp,
      last: t.lastMessageText || t.last_message_text || t.last || "",
      updatedAt: t.updatedAt || t.updated_at || null,
      lastAt: t.lastMessageAt || t.last_message_at || t.lastAt || null,
      isGroup,
      unreadCount: Number(t.unreadCount || 0),
      other,
      others,
      members,
      createdBySubaccountId: t.createdBySubaccountId || t.created_by_subaccount_id || null,
      counterpartSubAccId: !isGroup ? other?.id || null : null,
      searchText: safeLower(searchBlob),
    };
  }, []);

  useEffect(() => () => {
    mountedRef.current = false;
  }, []);

  const refreshThreads = useCallback(async () => {
    if (!verseType) return;

    setLoading(true);
    setLoadedOnce(false);
    setErrorText("");

    try {
      const threadReq = axios.get("/verses/dm/threads", {
        params: { verseType, verseId },
      });
      const globalReq = isTabletMessages
        ? axios.get("/verses/chat/summary", {
            params: { verseType, verseId, channelKey: requestedGlobalKey },
          })
        : Promise.resolve({ data: { summary: null } });

      const [threadRes, globalRes] = await Promise.all([threadReq, globalReq]);
      const rows = Array.isArray(threadRes.data?.threads) ? threadRes.data.threads : [];
      const mapped = rows.map(normalizeThread);

      if (mountedRef.current) {
        setThreads(mapped);
        setGlobalSummary({
          unreadCount: Number(globalRes.data?.summary?.unreadCount || 0),
          latestMessagePreview: globalRes.data?.summary?.latestMessagePreview || "",
          latestMessageAt: globalRes.data?.summary?.latestMessageAt || null,
        });
      }
    } catch {
      if (mountedRef.current) {
        setErrorText("Could not refresh messages.");
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setLoadedOnce(true);
      }
    }
  }, [isTabletMessages, normalizeThread, requestedGlobalKey, verseId, verseType]);

  useEffect(() => {
    void refreshThreads();
  }, [refreshThreads]);

  useEffect(() => {
    if (chatMode !== "dm") {
      autoSelectedRef.current = false;
    }
  }, [chatMode]);

  useEffect(() => {
    if (isAestheticTablet) return;
    if (chatMode !== "dm") return;
    if (!loadedOnce) return;
    if (active) return;
    if (!threads.length) return;
    if (autoSelectedRef.current) return;

    const first = threads[0];
    if (!first?.id) return;
    if (!hasCachedDmThreads && /^dm-\d+$/i.test(String(first.id))) return;

    autoSelectedRef.current = true;
    intent("OPEN_DM_THREAD", { threadId: first.threadId || first.id, label: first.title, verseType, verseId });
  }, [active, chatMode, hasCachedDmThreads, intent, isAestheticTablet, loadedOnce, threads, verseId, verseType]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (event) => {
      if (menuRef.current?.contains(event.target)) return;
      setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [menuOpen]);

  const orderedThreads = useMemo(() => {
    return [...threads].sort((left, right) => {
      const leftUnread = Number(left.unreadCount || 0);
      const rightUnread = Number(right.unreadCount || 0);
      if (leftUnread !== rightUnread) return rightUnread - leftUnread;
      return toTs(right.lastAt || right.updatedAt) - toTs(left.lastAt || left.updatedAt);
    });
  }, [threads]);

  const globalRow = useMemo(() => ({
    kind: "global",
    id: "__global__",
    threadId: null,
    title: "Global chat",
    handle: "",
    username: "",
    pfp: null,
    last: globalSummary.latestMessagePreview || "Join the global chat.",
    updatedAt: globalSummary.latestMessageAt || null,
    lastAt: globalSummary.latestMessageAt || null,
    isGroup: false,
    unreadCount: Number(globalSummary.unreadCount || 0),
    createdBySubaccountId: null,
    searchText: "",
  }), [globalSummary]);

  const visibleRows = useMemo(() => {
    if (!isTabletMessages) return orderedThreads;
    const q = safeLower(searchQuery);
    const filtered = q
      ? orderedThreads.filter((thread) => thread.searchText.includes(q))
      : orderedThreads;
    return q ? filtered : [globalRow, ...filtered];
  }, [globalRow, isTabletMessages, orderedThreads, searchQuery]);

  const selectedSet = useMemo(() => new Set(selectedIds.map(String)), [selectedIds]);

  const clearSelection = useCallback(() => {
    setSelectionAction(null);
    setSelectedIds([]);
    setGroupTitle("");
    setGroupTitleOpen(false);
    setMenuOpen(false);
    setErrorText("");
  }, []);

  const isSelectable = useCallback((thread) => {
    if (!thread || thread.kind === "global") return false;
    if (selectionAction === "create_group") {
      return !thread.isGroup && !!thread.counterpartSubAccId;
    }
    if (selectionAction === "delete") {
      return true;
    }
    return false;
  }, [selectionAction]);

  const toggleSelection = useCallback((thread) => {
    if (!selectionAction || !isSelectable(thread)) return;
    setSelectedIds((prev) => {
      const key = String(thread.id);
      if (prev.some((id) => String(id) === key)) {
        return prev.filter((id) => String(id) !== key);
      }
      return [...prev, key];
    });
  }, [isSelectable, selectionAction]);

  const handleRowClick = useCallback((thread) => {
    if (selectionAction) {
      toggleSelection(thread);
      return;
    }

    if (thread.kind === "global") {
      intent("OPEN_CHAT_ROOM", {
        channelKey: requestedGlobalKey,
        label: "Global chat",
        verseType,
        verseId,
      });
      return;
    }

    intent("OPEN_DM_THREAD", {
      threadId: thread.threadId || thread.id,
      label: thread.title,
      verseType,
      verseId,
    });
  }, [intent, requestedGlobalKey, selectionAction, toggleSelection, verseId, verseType]);

  const confirmDelete = useCallback(async () => {
    if (!selectedIds.length) return;
    setBusyAction(true);
    setErrorText("");
    try {
      const selectedThreads = orderedThreads.filter((thread) =>
        selectedSet.has(String(thread.id))
      );
      await Promise.all(
        selectedThreads.map((thread) =>
          axios.post("/verses/dm/thread/delete", {
            verseType,
            verseId,
            threadId: thread.threadId || thread.id,
          })
        )
      );
      clearSelection();
      await refreshThreads();
    } catch (error) {
      setErrorText(error?.response?.data?.error || "Could not delete the selected threads.");
    } finally {
      setBusyAction(false);
    }
  }, [clearSelection, orderedThreads, refreshThreads, selectedIds.length, selectedSet, verseId, verseType]);

  const openGroupTitlePrompt = useCallback(() => {
    if (!selectedIds.length) return;
    setMenuOpen(false);
    setGroupTitleOpen(true);
    setErrorText("");
  }, [selectedIds.length]);

  const confirmCreateGroup = useCallback(async () => {
    const selectedThreads = orderedThreads.filter((thread) =>
      selectedSet.has(String(thread.id))
    );
    const participantSubAccIds = Array.from(
      new Set(selectedThreads.map((thread) => Number(thread.counterpartSubAccId)).filter((id) => Number.isFinite(id)))
    );

    if (!participantSubAccIds.length) {
      setErrorText("Select at least one direct message thread.");
      return;
    }

    setBusyAction(true);
    setErrorText("");
    try {
      await axios.post("/verses/dm/thread", {
        verseType,
        verseId,
        participantSubAccIds,
        title: String(groupTitle || "").trim(),
        isGroup: true,
      });
      clearSelection();
      await refreshThreads();
    } catch (error) {
      setErrorText(error?.response?.data?.error || "Could not create the group.");
    } finally {
      setBusyAction(false);
    }
  }, [clearSelection, groupTitle, orderedThreads, refreshThreads, selectedSet, verseId, verseType]);

  const selectionLabel = selectionAction === "create_group" ? "Create group" : "Delete";

  if (!isTabletMessages) {
    return (
      <div className="v-dmThreads">
        <div className="v-dmThreads-head">
          <div>
            <div className="v-dmThreads-title">{ui?.title || "Messages"}</div>
            <div className="v-dmThreads-sub">{ui?.subtitle || "Select a chat"}</div>
            {loading ? <LoadingState compact className="v-dmThreads-sub" /> : null}
          </div>

          {!ui?.hideCloseButton ? (
            <button
              type="button"
              className="v-dmThreads-close"
              onClick={() => intent("CLOSE_PRIVATE_MESSAGES")}
            >
              Close
            </button>
          ) : null}
        </div>

        <div className={`v-dmThreads-list ${!orderedThreads.length ? "v-dmThreads-center" : ""}`}>
          {!orderedThreads.length && (
            <div className="v-dmThreads-empty">You don’t have any chats yet.</div>
          )}

          {orderedThreads.map((thread) => (
            <button
              key={thread.id}
              type="button"
              className={`v-dmThread ${String(active || "") === String(thread.id) ? "is-active" : ""}`}
              onClick={() => intent("OPEN_DM_THREAD", { threadId: thread.threadId || thread.id, label: thread.title, verseType, verseId })}
            >
              <div className="v-dmThread-row">
                <div className="v-dmThread-avatar">
                  {thread.pfp ? (
                    <img src={resolveMediaUrl(thread.pfp)} alt="avatar" />
                  ) : (
                    <div className="v-dmThread-avatarFallback">{(thread.title || "?")[0]}</div>
                  )}
                </div>

                <div className="v-dmThread-main">
                  <div className="v-dmThread-top">
                    <span className="v-dmThread-title">{thread.title}</span>
                    <span className="v-dmThread-time">{thread.lastAt ? formatShortDate(thread.lastAt) : ""}</span>
                  </div>
                  <div className="v-dmThread-last">{formatThreadPreview(thread.last || "…")}</div>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="v-dmThreads v-dmThreads--tablet">
      <div className="v-dmThreads-tabletHead">
        <div className="v-dmThreads-tabletTop">
          <div className="v-dmThreads-title">Messages</div>
          <div className="v-dmThreads-tabletActions" ref={menuRef}>
            <button
              type="button"
              className="v-dmThreads-menuBtn"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label="Open message actions"
              aria-expanded={menuOpen}
            >
              <span className="v-dmThreads-menuBtnIcon" aria-hidden="true">
                <EllipsisVertical size={18} />
              </span>
            </button>

            {menuOpen ? (
              <div className="v-dmThreads-menu">
                {!selectionAction ? (
                  <>
                    <button type="button" onClick={() => setSelectionAction("create_group")}>
                      Create group
                    </button>
                    <button type="button" onClick={() => setSelectionAction("delete")}>
                      Delete
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={selectedIds.length === 0 || busyAction}
                      onClick={() => {
                        if (selectionAction === "create_group") openGroupTitlePrompt();
                        else void confirmDelete();
                      }}
                    >
                      {selectionLabel}
                    </button>
                    <button type="button" onClick={clearSelection}>
                      Cancel selection
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </div>

        <label className="v-dmThreads-search">
          <Search size={15} />
          <input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search username"
            aria-label="Search message threads"
          />
        </label>

        {selectionAction ? (
          <div className="v-dmThreads-selectionBar">
            <span>
              {selectionAction === "create_group" ? "Select direct messages for the group." : "Select threads to delete."}
            </span>
            <button type="button" onClick={clearSelection} aria-label="Cancel selection">
              <X size={15} />
            </button>
          </div>
        ) : null}

        {loading ? <LoadingState compact className="v-dmThreads-sub" /> : null}
        {errorText ? <div className="v-dmThreads-error">{errorText}</div> : null}
      </div>

      <div className={`v-dmThreads-list v-dmThreads-list--tablet ${!visibleRows.length ? "v-dmThreads-center" : ""}`}>
        {!visibleRows.length && (
          <div className="v-dmThreads-empty">{searchQuery ? "No results" : "You don’t have any chats yet."}</div>
        )}

        {visibleRows.map((thread) => {
          const isGlobal = thread.kind === "global";
          const isActive =
            isGlobal
              ? activeRoomKey === requestedGlobalKey && !active
              : String(active || "") === String(thread.id);
          const selectable = isSelectable(thread);
          const selected = selectedSet.has(String(thread.id));
          const disabledBySelection = !!selectionAction && !selectable;

          return (
            <button
              key={thread.id}
              type="button"
              className={[
                "v-dmThread",
                "v-dmThread--tablet",
                isGlobal ? "v-dmThread--global" : "",
                isActive ? "is-active" : "",
                selected ? "is-selected" : "",
                disabledBySelection ? "is-selectionDisabled" : "",
                Number(thread.unreadCount || 0) > 0 ? "has-unread" : "",
              ].filter(Boolean).join(" ")}
              onClick={() => handleRowClick(thread)}
              disabled={busyAction}
            >
              <div className={`v-dmThread-row${isGlobal ? " v-dmThread-row--noAvatar" : ""}`}>
                {!isGlobal ? (
                  <div className="v-dmThread-avatar">
                    {thread.pfp ? (
                      <img src={resolveMediaUrl(thread.pfp)} alt="avatar" />
                    ) : (
                      <div className="v-dmThread-avatarFallback">{(thread.title || "?")[0]}</div>
                    )}
                  </div>
                ) : null}

                <div className="v-dmThread-main">
                  <div className="v-dmThread-top">
                    <div className="v-dmThread-topLead">
                      {Number(thread.unreadCount || 0) > 0 ? <span className="v-dmThread-unreadDot" /> : null}
                      <span className="v-dmThread-title">{thread.title}</span>
                    </div>
                    {Number(thread.unreadCount || 0) > 0 ? (
                      <span className="v-dmThread-badge">
                        {thread.unreadCount > 99 ? "99+" : thread.unreadCount}
                      </span>
                    ) : (
                      <span className="v-dmThread-time">{thread.lastAt ? formatShortDate(thread.lastAt) : ""}</span>
                    )}
                  </div>
                  <div className="v-dmThread-last">
                    {Number(thread.unreadCount || 0) > 0 ? <span className="v-dmThread-previewDot" /> : null}
                    <span>{formatThreadPreview(thread.last || "…")}</span>
                  </div>
                </div>

                {selectionAction ? (
                  <span className={`v-dmThread-selectMark${selected ? " is-on" : ""}${!selectable ? " is-disabled" : ""}`}>
                    {selected ? <Check size={13} /> : null}
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {groupTitleOpen ? (
        <div className="v-dmThreads-modalRoot" role="dialog" aria-modal="true">
          <button type="button" className="v-dmThreads-modalBackdrop" onClick={() => setGroupTitleOpen(false)} />
          <div className="v-dmThreads-modalCard">
            <div className="v-dmThreads-modalTitle">Group title</div>
            <input
              className="v-dmThreads-modalInput"
              value={groupTitle}
              onChange={(event) => setGroupTitle(event.target.value)}
              placeholder="Name the group"
              maxLength={200}
            />
            <div className="v-dmThreads-modalActions">
              <button type="button" onClick={() => setGroupTitleOpen(false)}>
                Cancel
              </button>
              <button type="button" onClick={() => void confirmCreateGroup()} disabled={busyAction || selectedIds.length === 0}>
                Create group
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
