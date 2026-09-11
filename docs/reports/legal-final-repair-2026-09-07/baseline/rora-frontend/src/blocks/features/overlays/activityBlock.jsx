// ActivityOverlayBlock.jsx
import { useCallback, useEffect, useRef, useState } from "react";
import { useVerse, useVerseRuntime } from "../../../verseContext.js";
import { UserPlus } from "lucide-react";
import { XI, DotI, CheckI, CommentI, HeartI, BellI, TrashI } from "../../../assets/svg.jsx";
import axios from "../../../axios.jsx";
import LoadingState from "../../../components/LoadingState.jsx";

function timeAgo(ts) {
  const t = new Date(ts).getTime();
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d`;
}

function pickIcon(type) {
  if (type === "follow" || type === "follow_user") return <UserPlus size={16} />;
  if (type === "follow_request") return <UserPlus size={16} />;
  if (type === "follow_request_result") return <UserPlus size={16} />;
  if (type === "like_post") return <HeartI size={16} />;
  if (type === "comment_post") return <CommentI size={16} />;
  if (type === "board_save") return <BellI size={16} />;
  return <BellI size={16} />;
}

function pickAccentColor(type) {
  if (type === "follow" || type === "follow_user") return "rgba(99,179,237,0.18)";
  if (type === "follow_request") return "rgba(99,179,237,0.24)";
  if (type === "follow_request_result") return "rgba(120,210,160,0.22)";
  if (type === "like_post") return "rgba(255,59,107,0.16)";
  if (type === "comment_post") return "rgba(130,220,160,0.16)";
  if (type === "board_save") return "rgba(255,190,80,0.16)";
  return "rgba(255,255,255,0.06)";
}

function getActors(it) {
  const p = it?.payload || {};
  if (Array.isArray(p.actors) && p.actors.length) return p.actors;
  if (p.actor) return [p.actor];
  return [];
}

function actorNames(it, max = 3) {
  return getActors(it).filter(Boolean).slice(0, max).map(a => a?.name || a?.username || "someone");
}

function othersLabel(it, names) {
  const n = Math.max(1, Number(it?.rollup_count || getActors(it).length || 1));
  const others = Math.max(0, n - names.length);
  return others > 0 ? ` and ${others} other${others === 1 ? "" : "s"}` : "";
}

function actorHandle(it) {
  const a = getActors(it)[0];
  return a?.username ? `@${a.username}` : "";
}

function renderFollowText(it) {
  const names = actorNames(it);
  const who = names[0] || "Someone";
  const handle = getActors(it)[0]?.username || "";
  return {
    title: `${who} started following you`,
    body: handle ? `go check out ${handle}'s profile` : "go check out their profile",
  };
}

function renderFollowRequestText(it) {
  const names = actorNames(it);
  const who = names[0] || "Someone";
  return {
    title: `${who} requested to follow you`,
    body: "Accept or deny this access request.",
  };
}

function renderFollowRequestResultText(it) {
  const p = it?.payload || {};
  const decision = String(p?.decision || "").toLowerCase();
  if (decision === "accept") {
    return {
      title: p?.title || "Follow request accepted",
      body: p?.body || "You can now follow this profile.",
    };
  }
  if (decision === "deny") {
    return {
      title: p?.title || "Follow request declined",
      body: p?.body || "This account declined your request.",
    };
  }
  return {
    title: p?.title || "Follow request update",
    body: p?.body || "There is an update on your request.",
  };
}

function resolveFollowTargetSubAccId(it) {
  const intentPayload = it?.payload?.intent?.payload || {};
  const actor = getActors(it)[0] || {};
  return (
    actor?.subAccId ??
    actor?.sub_acc_id ??
    actor?.subaccountId ??
    actor?.sub_account_id ??
    actor?.subaccount_id ??
    actor?.id ??
    it?.payload?.subAccId ??
    it?.payload?.sub_acc_id ??
    it?.payload?.subaccountId ??
    it?.payload?.sub_account_id ??
    it?.payload?.subaccount_id ??
    intentPayload?.subAccId ??
    intentPayload?.sub_acc_id ??
    intentPayload?.subaccountId ??
    intentPayload?.sub_account_id ??
    intentPayload?.subaccount_id ??
    it?.object_id ??
    null
  );
}

function renderLikeText(it) {
  const names = actorNames(it);
  const tail = othersLabel(it, names);
  if (names.length <= 1) {
    const who = names[0] || "Someone";
    return {
      title: `${who} liked your post`,
      body: actorHandle(it) || "Tap to see the post",
    };
  }
  return {
    title: `${names.join(", ")}${tail} liked your post`,
    body: `${names.length + (tail ? "+" : "")} people appreciated this`,
  };
}

function renderCommentText(it) {
  const p = it?.payload || {};
  const names = actorNames(it);
  const tail = othersLabel(it, names);
  const preview = p?.commentPreview ? `"${String(p.commentPreview).slice(0, 80)}"` : null;
  if (names.length <= 1) {
    const who = names[0] || "Someone";
    return {
      title: `${who} commented on your post`,
      body: preview || actorHandle(it) || "Tap to read",
    };
  }
  return {
    title: `${names.join(", ")}${tail} commented on your post`,
    body: preview || "Tap to read the conversation",
  };
}

function renderBoardSaveText(it) {
  const names = actorNames(it);
  const who = names[0] || "Someone";
  return {
    title: `${who} saved your post to a board`,
    body: actorHandle(it) || "Your post is getting curated",
  };
}

export default function ActivityOverlayBlock({ verseType = "aesthetics" }) {
  const { emitIntent } = useVerse();
  const runtime = useVerseRuntime();
  const resolvedVerseType = runtime.verseType || verseType;
  const resolvedVerseId = runtime.verseId;
  const [tab, setTab] = useState("forYou"); // forYou | unread
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [requestBusyIds, setRequestBusyIds] = useState(new Set());

  // selection mode: null | "select-read" | "select-unread" | "select-delete"
  const [mode, setMode] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const loadRequestRef = useRef(0);
  const itemsRef = useRef(items);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  const unreadOnly = tab === "unread";

  const load = useCallback(async () => {
    const requestId = loadRequestRef.current + 1;
    loadRequestRef.current = requestId;
    setLoading(itemsRef.current.length === 0);
    setLoadError("");
    try {
      const { data: j } = await axios.get("/verses/activity", {
        params: { verseType: resolvedVerseType, verseId: resolvedVerseId, unreadOnly: unreadOnly ? "1" : "0", limit: "60" },
      });
      if (requestId !== loadRequestRef.current) return;
      setItems(Array.isArray(j?.items) ? j.items : []);
      setMode(null);
      setSelected(new Set());
    } catch {
      if (requestId !== loadRequestRef.current) return;
      setLoadError("Activity could not be loaded. Your existing notifications are still here.");
    } finally {
      if (requestId === loadRequestRef.current) setLoading(false);
    }
  }, [resolvedVerseId, resolvedVerseType, unreadOnly]);

  useEffect(() => {
    void load();
    return () => { loadRequestRef.current += 1; };
  }, [load]);

  // mark many read
  async function submitMarkRead(ids = []) {
    if (!ids || ids.length === 0) return;
    setBusy(true);
    try {
      // optimistic update
      setItems(prev => prev.map(it => ids.includes(it.id) ? { ...it, is_read: true } : it));
      await axios.post("/verses/activity/read", { verseType: resolvedVerseType, verseId: resolvedVerseId, ids });
      await load();
    } catch (e) {
      console.warn("submitMarkRead failed", e);
      await load();
    } finally {
      setBusy(false);
      setMode(null);
      setSelected(new Set());
    }
  }

  // mark many unread (new endpoint)
  async function submitMarkUnread(ids = []) {
    if (!ids || ids.length === 0) return;
    setBusy(true);
    try {
      // optimistic update
      if (unreadOnly) {
        // remove read items from list immediately if showing unread-only view
        setItems(prev => prev.filter(it => !ids.includes(it.id)));
      } else {
        setItems(prev => prev.map(it => ids.includes(it.id) ? { ...it, is_read: false } : it));
      }
      
      await axios.post("/verses/activity/unread", { verseType: resolvedVerseType, verseId: resolvedVerseId, ids });
      await load();
    } catch (e) {
      console.warn("submitMarkUnread failed", e);
      await load();
    } finally {
      setBusy(false);
      setMode(null);
      setSelected(new Set());
    }
  }

  // mark single read (used on click navigation)
  async function markReadOne(id) {
    try {
      // optimistic
      setItems(prev => prev.map(x => x.id === id ? { ...x, is_read: true } : x));
      await axios.post("/verses/activity/read", { verseType: resolvedVerseType, verseId: resolvedVerseId, ids: [id] });
    } catch {
      // Best-effort read mark; UI already updated optimistically.
    }
  }

  async function submitDelete(ids = []) {
    if (!ids || ids.length === 0) return;
    setBusy(true);
    try {
      const idSet = new Set(ids.map((id) => String(id)));
      setItems((prev) => prev.filter((it) => !idSet.has(String(it?.id))));
      await axios.post("/verses/activity/delete", { verseType: resolvedVerseType, verseId: resolvedVerseId, ids });
      await load();
    } catch (e) {
      console.warn("submitDelete failed", e);
      await load();
    } finally {
      setBusy(false);
      setMode(null);
      setSelected(new Set());
    }
  }

  async function respondFollowRequest(it, decision) {
    const requesterSubAccId = resolveFollowTargetSubAccId(it);
    if (!requesterSubAccId) return;

    const key = String(it?.id || "");
    setRequestBusyIds((prev) => new Set([...prev, key]));
    try {
      await axios.post("/verses/users/follow/request/respond", {
        verseType: resolvedVerseType,
        verseId: resolvedVerseId,
        requesterSubAccId,
        decision,
      });
      setItems((prev) => prev.filter((x) => String(x?.id) !== key));
      await load();
    } catch (err) {
      console.warn("respondFollowRequest failed", err);
      await load();
    } finally {
      setRequestBusyIds((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  }

  // selection helpers
  function toggleSelect(id) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAllVisible() {
    setSelected(new Set(items.map(i => i.id)));
  }

  function clearSelection() {
    setSelected(new Set());
  }

  // click behavior: if in selection mode, toggle selection. Otherwise navigate.
  async function handleClickItem(it, e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    if (mode === "select-read" || mode === "select-unread" || mode === "select-delete") {
      toggleSelect(it.id);
      return;
    }

    // optimistic read
    markReadOne(it.id);

    // route based on activity type
    if (
      it.activity_type === "follow" ||
      it.activity_type === "follow_user" ||
      it.activity_type === "follow_request" ||
      it.activity_type === "follow_request_result"
    ) {
      const subAccId = resolveFollowTargetSubAccId(it);
      if (subAccId != null && String(subAccId).trim() !== "") {
        emitIntent({
          type: "OPEN_USER_OVERLAY",
          from: "ActivityOverlayBlock",
          payload: { subAccId, verseType },
        });
      } else {
        const intent = it?.payload?.intent;
        if (intent?.type) emitIntent(intent);
      }
    } else if (
      it.activity_type === "like_post" ||
      it.activity_type === "comment_post" ||
      it.activity_type === "board_save"
    ) {
      const postId = it?.payload?.intent?.payload?.postId || (it.object_type === "post" ? Number(it.object_id) : null);
      if (postId) {
        emitIntent({
          type: "OPEN_POST_FOCUS",
          from: "ActivityOverlayBlock",
          payload: {
            postId,
            verseType,
            initialLeftView: it.activity_type === "comment_post" ? "comments" : undefined,
          },
        });
      }
    } else {
      // generic fallback: use embedded intent if present
      const intent = it?.payload?.intent;
      if (intent?.type) {
        emitIntent({ type: "CLOSE_OVERLAY", from: "ActivityOverlayBlock" });
        emitIntent(intent);
      }
    }
  }

  // UI text helpers
  const emptyText = unreadOnly ? "No unread activity." : "No activity yet.";

  return (
    <div className="activity-pop">
      <div className="activity-top">
        <div className="activity-title">Activity Inbox</div>

        <div className="activity-btn">
          <button
            type="button"
            className={`activity-btn ${tab === "forYou" ? "active" : ""}`}
            onClick={() => { setTab("forYou"); }}
          >
            For You
          </button>

          <button
            type="button"
            className={`activity-btn ${tab === "unread" ? "active" : ""}`}
            onClick={() => { setTab("unread"); }}
          >
            Unread
          </button>

          {/* Selection-mode controls */}
          {mode ? (
            <>
              <button type="button" className="activity-btn" onClick={selectAllVisible}>All</button>
              <button type="button" className="activity-btn" onClick={clearSelection}>Clear</button>
              <button
                type="button"
                className="activity-btn"
                disabled={selected.size === 0 || busy}
                onClick={() => {
                  if (mode === "select-read") submitMarkRead(Array.from(selected));
                  else if (mode === "select-unread") submitMarkUnread(Array.from(selected));
                  else if (mode === "select-delete") submitDelete(Array.from(selected));
                }}
              >
                {mode === "select-read"
                  ? `Mark ${selected.size || ""} Read`
                  : mode === "select-unread"
                  ? `Mark ${selected.size || ""} Unread`
                  : `Delete ${selected.size || ""}`}
              </button>
              <button type="button" className="activity-btn is-danger" onClick={() => { setMode(null); setSelected(new Set()); }}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="activity-btn"
                onClick={() => setMode("select-read")}
                title="Select notifications to mark as read"
              >
                Mark As Read
              </button>

              <button
                type="button"
                className="activity-btn"
                onClick={() => setMode("select-unread")}
                title="Select notifications to mark as unread"
              >
                Mark As Unread
              </button>

              <button
                type="button"
                className="activity-btn"
                onClick={() => setMode("select-delete")}
                title="Select notifications to delete"
              >
                <TrashI size={15} />
              </button>

              <button
                type="button"
                className="activity-btn is-danger"
                onClick={() => emitIntent({ type: "CLOSE_OVERLAY", from: "ActivityOverlayBlock" })}
                title="Close"
              >
                <XI size={15} />
              </button>
            </>
          )}
        </div>
      </div>

      <div className="activity-list">
        {loadError ? (
          <div className="activity-empty activity-error" role="alert">
            <span>{loadError}</span>
            <button type="button" onClick={() => void load()}>Try again</button>
          </div>
        ) : items.length === 0 ? (
          loading ? <LoadingState compact className="activity-empty" /> : <div className="activity-empty">{emptyText}</div>
        ) : (
          items.map((it) => {
            const p = it.payload || {};
            const unread = !it.is_read;
            const actors = getActors(it);
            const mainActor = actors[0] || p.actor || {};
            const isSelected = selected.has(it.id);

            const isLike = it.activity_type === "like_post";
            const isComment = it.activity_type === "comment_post";
            const isFollow = it.activity_type === "follow" || it.activity_type === "follow_user";
            const isFollowRequest = it.activity_type === "follow_request";
            const isFollowRequestResult = it.activity_type === "follow_request_result";
            const isBoardSave = it.activity_type === "board_save";

            const showStack = (isLike || isComment) && (actors.length > 1 || Number(it.rollup_count || 0) > 1);

            // pick the right text renderer
            const txt = isFollow
              ? renderFollowText(it)
              : isFollowRequest
              ? renderFollowRequestText(it)
              : isFollowRequestResult
              ? renderFollowRequestResultText(it)
              : isLike
              ? renderLikeText(it)
              : isComment
              ? renderCommentText(it)
              : isBoardSave
              ? renderBoardSaveText(it)
              : { title: p.title || it.activity_type?.replace(/_/g, " ") || "Notification", body: p.body || "" };

            const accent = pickAccentColor(it.activity_type);

            return (
              <div
                key={it.id}
                role="button"
                tabIndex={0}
                className={`activity-item ${unread ? "unread" : ""} ${isSelected ? "selected" : ""}`}
                style={{ "--activity-accent": accent }}
                onClick={(e) => handleClickItem(it, e)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    void handleClickItem(it, e);
                  }
                }}
              >
                <div className="activity-left">
                  <div className="activity-avatar">
                    {showStack ? (
                      <div className="activity-avatarStack">
                        {actors.slice(0, 3).map((a, i) => (
                          <span key={i} className={`activity-avatarMini i-${i}`}>
                            {a?.pfp ? <img src={a.pfp} alt="" /> : <span />}
                          </span>
                        ))}
                      </div>
                    ) : (
                      mainActor?.pfp ? <img src={mainActor.pfp} alt="" /> : <div className="activity-avatar-fallback" />
                    )}
                  </div>

                  <div className="activity-icon" style={{ color: accent.replace(/0\.\d+\)$/, "0.9)") }}>
                    {pickIcon(it.activity_type)}
                  </div>
                </div>

                <div className="activity-mid">
                  <div className="activity-line1">
                    <span className="activity-text">{txt.title}</span>
                    <span className="activity-time">{timeAgo(it.created_at)}</span>
                  </div>
                  <div className="activity-line2">{txt.body}</div>
                  {isFollowRequest ? (
                    <div className="activity-inlineActions">
                      <button
                        type="button"
                        className="activity-inlineBtn"
                        disabled={requestBusyIds.has(String(it.id))}
                        onClick={(e) => {
                          e.stopPropagation();
                          respondFollowRequest(it, "accept");
                        }}
                      >
                        {requestBusyIds.has(String(it.id)) ? "…" : "Accept"}
                      </button>
                      <button
                        type="button"
                        className="activity-inlineBtn is-danger"
                        disabled={requestBusyIds.has(String(it.id))}
                        onClick={(e) => {
                          e.stopPropagation();
                          respondFollowRequest(it, "deny");
                        }}
                      >
                        {requestBusyIds.has(String(it.id)) ? "…" : "Deny"}
                      </button>
                    </div>
                  ) : null}
                </div>

                <div className="activity-right">
                  {mode ? (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); toggleSelect(it.id); }}
                      className={`activity-select-circle ${isSelected ? "on" : "off"}`}
                      aria-pressed={isSelected}
                    >
                      {isSelected ? <CheckI size={14} /> : <DotI size={14} />}
                    </button>
                  ) : (
                    unread ? <DotI size={30} color={true} /> : null
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
