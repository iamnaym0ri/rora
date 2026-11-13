import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  Circle,
  Image,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import axios from "../../axios.jsx";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import {
  activityCopy,
  firstMediaUrl,
  normalizeActivityTarget,
} from "./aestheticPhoneUtils.js";
import AestheticBottomSheet from "./AestheticBottomSheet.jsx";
import { isTrackerActivity, trackerActivityCopy, trackerActivityIntent } from "../aestheticTrackerDisplay.js";

function isFollowRequest(item) {
  return String(item?.activity_type || item?.type || "").toLowerCase().includes("follow_request");
}

function activityTime(item) {
  const raw = item?.created_at || item?.createdAt || item?.timestamp || "";
  const time = raw ? new Date(raw) : null;
  if (!time || Number.isNaN(time.getTime())) return 0;
  return time.getTime();
}

function activityGroupLabel(item) {
  const stamp = activityTime(item);
  if (!stamp) return "Earlier";
  const diff = Math.max(0, Date.now() - stamp);
  if (diff < 60_000) return "Just now";
  if (diff < 3_600_000) {
    const minutes = Math.max(1, Math.floor(diff / 60_000));
    return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  }
  if (diff < 86_400_000) {
    const hours = Math.max(1, Math.floor(diff / 3_600_000));
    return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  }
  if (diff < 604_800_000) {
    const days = Math.max(1, Math.floor(diff / 86_400_000));
    return days === 1 ? "1 day ago" : `${days} days ago`;
  }
  if (diff < 2_592_000_000) {
    const weeks = Math.max(1, Math.floor(diff / 604_800_000));
    return weeks === 1 ? "a week ago" : `${weeks} weeks ago`;
  }
  const date = new Date(stamp);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, {
    month: "long",
    year: sameYear ? undefined : "numeric",
  });
}

function activityActor(item = {}) {
  const payload = item?.payload || {};
  const actor = Array.isArray(payload?.actors) ? payload.actors[0] : payload?.actor || payload?.user || {};
  return actor && typeof actor === "object" ? actor : {};
}

function activityActorAvatar(item = {}) {
  const actor = activityActor(item);
  const profile = actor?.profiledata || actor?.profileData || actor?.profile || {};
  return String(
    actor?.pfp ||
    actor?.avatar ||
    actor?.avatarUrl ||
    actor?.avatar_url ||
    actor?.profile_picture ||
    profile?.pfp ||
    profile?.avatar ||
    profile?.profile_picture ||
    ""
  ).trim();
}

function activityActorInitial(item = {}) {
  const actor = activityActor(item);
  const value = String(actor?.displayName || actor?.name || actor?.username || "U").trim();
  return value.slice(0, 1).toUpperCase() || "U";
}

export default function AestheticPhoneActivity({
  onClose,
  onOpenBoardsDetail,
  onUnreadChanged,
}) {
  const { emitIntent, routeState } = useVerse();
  const runtime = useVerseRuntime();
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType) || "aesthetics";
  const verseId = runtime.verseId;
  const [tab, setTab] = useState("all");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [requestBusy, setRequestBusy] = useState(new Set());
  const [confirmDelete, setConfirmDelete] = useState(false);
  const itemsRef = useRef(items);
  const loadRequestRef = useRef(0);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const unreadOnly = tab === "unread";

  const load = useCallback(async () => {
    const requestId = loadRequestRef.current + 1;
    loadRequestRef.current = requestId;
    setLoading(itemsRef.current.length === 0);
    setRefreshing(itemsRef.current.length > 0);
    setError("");
    try {
      const response = await axios.get("/verses/activity", {
        params: {
          verseType,
          verseId,
          unreadOnly: unreadOnly ? "1" : "0",
          limit: 80,
        },
      });
      if (requestId !== loadRequestRef.current) return;
      setItems(Array.isArray(response.data?.items) ? response.data.items : []);
      setSelected(new Set());
      setSelectionMode(false);
    } catch (loadError) {
      if (requestId !== loadRequestRef.current) return;
      setError(loadError?.response?.data?.error || "Could not load activity.");
    } finally {
      if (requestId === loadRequestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [unreadOnly, verseId, verseType]);

  useEffect(() => {
    void load();
    return () => { loadRequestRef.current += 1; };
  }, [load, routeState?.activityUnreadNonce]);

  const followRequests = useMemo(() => items.filter(isFollowRequest), [items]);
  const events = useMemo(() => items.filter((item) => !isFollowRequest(item)), [items]);
  const grouped = useMemo(() => {
    const groups = new Map();
    events
      .slice()
      .sort((a, b) => activityTime(b) - activityTime(a))
      .forEach((item) => {
        const label = activityGroupLabel(item);
        if (!groups.has(label)) groups.set(label, []);
        groups.get(label).push(item);
      });
    return Array.from(groups.entries());
  }, [events]);

  const selectedIds = useMemo(() => Array.from(selected), [selected]);

  const refreshAfterMutation = useCallback(async () => {
    onUnreadChanged?.();
    await load();
  }, [load, onUnreadChanged]);

  const mutateRead = useCallback(async (ids, read) => {
    if (!ids.length || busy) return;
    setBusy(true);
    try {
      await axios.post(read ? "/verses/activity/read" : "/verses/activity/unread", {
        verseType,
        verseId,
        ids,
      });
      await refreshAfterMutation();
      toast.success(read ? "Selected activity marked as read." : "Selected activity marked as unread.");
    } catch {
      await load();
      toast.error("That activity update did not save. Please try again.");
    } finally {
      setBusy(false);
      setSelectionMode(false);
      setSelected(new Set());
    }
  }, [busy, load, refreshAfterMutation, verseId, verseType]);

  const markReadOne = useCallback(async (id) => {
    if (!id) return;
    setItems((prev) => prev.map((item) => item.id === id ? { ...item, is_read: true } : item));
    try {
      await axios.post("/verses/activity/read", { verseType, verseId, ids: [id] });
      onUnreadChanged?.();
    } catch {
      // Best-effort read marking mirrors the existing activity overlay.
    }
  }, [onUnreadChanged, verseId, verseType]);

  const readAll = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      await axios.post("/verses/activity/read-all", { verseType, verseId });
      await refreshAfterMutation();
      toast.success("All activity marked as read.");
    } catch {
      await load();
      toast.error("Activity could not be marked as read.");
    } finally {
      setBusy(false);
    }
  }, [busy, load, refreshAfterMutation, verseId, verseType]);

  const deleteSelected = useCallback(async () => {
    if (!selectedIds.length || busy) return;
    setBusy(true);
    try {
      await axios.post("/verses/activity/delete", { verseType, verseId, ids: selectedIds });
      await refreshAfterMutation();
      setConfirmDelete(false);
      toast.success(selectedIds.length === 1 ? "Activity removed." : `${selectedIds.length} activity items removed.`);
    } catch {
      await load();
      toast.error("Activity could not be removed.");
    } finally {
      setBusy(false);
      setSelectionMode(false);
      setSelected(new Set());
    }
  }, [busy, load, refreshAfterMutation, selectedIds, verseId, verseType]);

  const respondFollowRequest = useCallback(async (item, decision) => {
    const target = normalizeActivityTarget(item);
    if (!target.subAccId) return;
    const key = String(item?.id || "");
    setRequestBusy((prev) => new Set([...prev, key]));
    try {
      await axios.post("/verses/users/follow/request/respond", {
        verseType,
        verseId,
        requesterSubAccId: target.subAccId,
        decision,
      });
      await refreshAfterMutation();
      toast.success(decision === "accept" ? "Follow request accepted." : "Follow request declined.");
    } catch {
      await load();
      toast.error("The follow request could not be updated.");
    } finally {
      setRequestBusy((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }, [load, refreshAfterMutation, verseId, verseType]);

  const toggleSelected = useCallback((id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const openItem = useCallback((item) => {
    if (!item?.id) return;
    if (selectionMode) {
      toggleSelected(item.id);
      return;
    }
    void markReadOne(item.id);
    // 2.2.17 item 14: a tracker update opens the member's own tracker, always
    // through the fixed intent (never one carried in the item).
    if (isTrackerActivity(item)) {
      emitIntent(trackerActivityIntent({ verseType, verseId }));
      return;
    }
    const target = normalizeActivityTarget(item);
    const type = String(item?.activity_type || item?.type || "").toLowerCase();
    if (target.postId && !type.includes("follow")) {
      emitIntent({
        type: "OPEN_POST_FOCUS",
        from: "AestheticPhoneActivity",
        payload: { postId: target.postId, verseType },
        meta: { source: "phone_activity" },
      });
      return;
    }
    if (target.boardId) {
      onOpenBoardsDetail?.(target.boardId, { readOnly: true });
      return;
    }
    if (target.subAccId) {
      emitIntent({
        type: "OPEN_USER_OVERLAY",
        from: "AestheticPhoneActivity",
        payload: { subAccId: target.subAccId, verseType },
      });
      return;
    }
    const intent = item?.payload?.intent;
    if (intent?.type) emitIntent(intent);
  }, [emitIntent, markReadOne, onOpenBoardsDetail, selectionMode, toggleSelected, verseId, verseType]);

  const closeOrClear = useCallback(() => {
    if (selectionMode) {
      setSelectionMode(false);
      setSelected(new Set());
      return;
    }
    onClose?.();
  }, [onClose, selectionMode]);

  return (
    <section className="av-phone-fullroute av-phone-activity" data-role="phone-activity">
      <header className="av-phone-fullroute__bar">
        <button type="button" className="av-phone-fullroute__icon" onClick={closeOrClear} aria-label={selectionMode ? "Exit selection" : "Back"}>
          <ArrowLeft size={20} />
        </button>
        <span>Activity</span>
        <button type="button" className="av-phone-fullroute__icon" onClick={() => setSelectionMode((value) => !value)} aria-label="Select activity">
          {selectionMode ? <X size={20} /> : <Circle size={20} />}
        </button>
      </header>

      <div className="av-phone-activity__toolbar">
        <div className="av-phone-activity__segments" role="tablist" aria-label="Activity filter">
          <button type="button" role="tab" aria-selected={tab === "all"} tabIndex={tab === "all" ? 0 : -1} data-active={tab === "all" ? "true" : "false"} onClick={() => setTab("all")}>All</button>
          <button type="button" role="tab" aria-selected={tab === "unread"} tabIndex={tab === "unread" ? 0 : -1} data-active={tab === "unread" ? "true" : "false"} onClick={() => setTab("unread")}>Unread</button>
        </div>
        <button type="button" onClick={readAll} disabled={busy}>
          <CheckCheck size={16} />
          Read all
        </button>
      </div>

      {loading && !items.length ? <ActivitySkeleton /> : null}
      {error && !items.length ? (
        <div className="av-phone-state" data-state="error" role="alert">
          <h3>Activity could not load.</h3>
          <p>{error}</p>
          <button type="button" onClick={load}>Retry</button>
        </div>
      ) : null}

      {!loading && !error && !items.length ? (
        <div className="av-phone-state" data-state="empty">
          <h3>{unreadOnly ? "You’re all caught up." : "No activity yet."}</h3>
          <p>{unreadOnly ? "New unread activity will appear here." : "Likes, follows, comments, and saves will collect here."}</p>
        </div>
      ) : null}

      {items.length ? (
        <div className="av-phone-activity__scroll" role="tabpanel" aria-label={unreadOnly ? "Unread activity" : "All activity"} aria-busy={refreshing ? "true" : "false"}>
          {refreshing ? <span className="av-phone-activity__refreshing" role="status">Refreshing activity…</span> : null}
          {error ? (
            <div className="av-phone-state is-inline" data-state="error" role="alert">
              <h3>Couldn’t refresh activity.</h3>
              <p>{error}</p>
              <button type="button" onClick={load}>Try again</button>
            </div>
          ) : null}
          {followRequests.length ? (
            <section className="av-phone-activity__requests" data-role="activity-follow-requests">
              <h3>Follow requests</h3>
              {followRequests.map((item) => (
                <FollowRequestRow
                  key={item.id}
                  item={item}
                  busy={requestBusy.has(String(item.id || ""))}
                  onAccept={() => respondFollowRequest(item, "accept")}
                  onDecline={() => respondFollowRequest(item, "deny")}
                />
              ))}
            </section>
          ) : null}

          {grouped.map(([label, group]) => (
            <section key={label} className="av-phone-activity__group" data-role="activity-event-group">
              <h3>{label}</h3>
              {group.map((item) => (
                <ActivityRow
                  key={item.id}
                  item={item}
                  selected={selected.has(item.id)}
                  selectionMode={selectionMode}
                  onClick={() => openItem(item)}
                />
              ))}
            </section>
          ))}
        </div>
      ) : null}

      {selectionMode ? (
        <div className="av-phone-activity__selection" data-role="activity-selection-bar">
          <span>{selectedIds.length} selected</span>
          <button type="button" disabled={!selectedIds.length || busy} onClick={() => mutateRead(selectedIds, true)}><Check size={16} />Read</button>
          <button type="button" disabled={!selectedIds.length || busy} onClick={() => mutateRead(selectedIds, false)}><Bell size={16} />Unread</button>
          <button type="button" disabled={!selectedIds.length || busy} onClick={() => setConfirmDelete(true)}><Trash2 size={16} />Delete</button>
        </div>
      ) : null}

      <AestheticBottomSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        ariaLabel="Remove selected activity"
        role="alertdialog"
        dataRole="activity-delete-confirm"
        bodyClassName="av-phone-sheet__card"
      >
        <h3>Remove selected activity?</h3>
        <p>{selectedIds.length === 1 ? "This activity item will be removed." : `${selectedIds.length} activity items will be removed.`}</p>
        <button type="button" className="is-danger" disabled={busy} onClick={deleteSelected}><Trash2 size={17} />{busy ? "Removing" : "Remove"}</button>
        <button type="button" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
      </AestheticBottomSheet>
    </section>
  );
}

function ActivityRow({ item, selected, selectionMode, onClick }) {
  const tracker = isTrackerActivity(item);
  const trackerCopy = tracker ? trackerActivityCopy(item) : null;
  const copy = trackerCopy || activityCopy(item);
  const media = tracker ? "" : firstMediaUrl(item?.payload?.post || item?.payload || item);
  const actorAvatar = tracker ? "" : activityActorAvatar(item);
  const unread = item?.is_read === false || item?.read === false;
  return (
    <button
      type="button"
      className="av-phone-activity-row"
      data-unread={unread ? "true" : "false"}
      data-selected={selected ? "true" : "false"}
      data-kind={tracker ? "tracker" : undefined}
      onClick={onClick}
    >
      <span className="av-phone-activity-row__dot" aria-hidden="true" />
      <span
        className="av-phone-activity-row__thumb"
        style={trackerCopy ? { "--trk-accent": trackerCopy.accent } : undefined}
      >
        {tracker ? (
          <Sparkles size={18} aria-hidden="true" />
        ) : actorAvatar ? (
          <img src={actorAvatar} alt="" loading="lazy" draggable={false} />
        ) : media ? (
          <img src={media} alt="" loading="lazy" draggable={false} />
        ) : (
          <em>{activityActorInitial(item)}</em>
        )}
      </span>
      <span className="av-phone-activity-row__copy">
        <b>{copy.title}</b>
        <em>{copy.body}</em>
      </span>
      {selectionMode ? <span className="av-phone-activity-row__select">{selected ? <Check size={15} /> : null}</span> : null}
    </button>
  );
}

function FollowRequestRow({ item, busy, onAccept, onDecline }) {
  const copy = activityCopy(item);
  return (
    <article className="av-phone-activity-request">
      <div>
        <UserCheck size={18} />
        <span>
          <b>{copy.title}</b>
          <em>{copy.body}</em>
        </span>
      </div>
      <div>
        <button type="button" disabled={busy} onClick={onAccept}>Accept</button>
        <button type="button" disabled={busy} onClick={onDecline}>Decline</button>
      </div>
    </article>
  );
}

function ActivitySkeleton() {
  return (
    <div className="av-phone-activity__skeleton">
      {Array.from({ length: 7 }).map((_, index) => <span key={index} />)}
    </div>
  );
}
