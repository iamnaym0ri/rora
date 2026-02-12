// ActivityOverlayBlock.jsx
import { useEffect, useMemo, useState } from "react";
import { useVerse } from "../../../verseContext.js";
import { UserPlus } from "lucide-react";
import { XI, DotI, CheckI, CommentI, HeartI, BellI } from "../../../assets/svg.jsx";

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
  if (type === "follow") return <UserPlus size={16} />;
  if (type === "like_post") return <HeartI size={16} />;
  if (type === "comment_post") return <CommentI size={16} />;
  return <BellI size={16} />;
}

function getActors(it) {
  const p = it?.payload || {};
  if (Array.isArray(p.actors) && p.actors.length) return p.actors;
  if (p.actor) return [p.actor];
  return [];
}

function renderLikeText(it) {
  const p = it?.payload || {};
  const actors = getActors(it);
  const n = Math.max(1, Number(it?.rollup_count || actors.length || 1));
  const names = actors.filter(Boolean).slice(0, 3).map(a => a?.name || a?.username || "someone");
  if (n <= 1) {
    const who = names[0] || "Someone";
    return { title: `${who} liked your post`, body: "Tap to view" };
  }
  const others = Math.max(0, n - names.length);
  const head = names.join(", ");
  const tail = others > 0 ? ` and ${others} other${others === 1 ? "" : "s"}` : "";
  return { title: `${head}${tail} liked your post`, body: "Tap to view" };
}

function renderCommentText(it) {
  const p = it?.payload || {};
  const actors = getActors(it);
  const n = Math.max(1, Number(it?.rollup_count || actors.length || 1));
  const names = actors.filter(Boolean).slice(0, 3).map(a => a?.name || a?.username || "someone");
  const preview = p?.commentPreview ? String(p.commentPreview) : "Tap to view";
  if (n <= 1) {
    const who = names[0] || "Someone";
    return { title: `${who} commented on your post`, body: preview };
  }
  const others = Math.max(0, n - names.length);
  const head = names.join(", ");
  const tail = others > 0 ? ` and ${others} other${others === 1 ? "" : "s"}` : "";
  return { title: `${head}${tail} commented on your post`, body: "Tap to view" };
}

export default function ActivityOverlayBlock({ verseType = "aesthetics" }) {
  const { emitIntent } = useVerse();
  const [tab, setTab] = useState("forYou"); // forYou | unread
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // selection mode: null | "select-read" | "select-unread"
  const [mode, setMode] = useState(null);
  const [selected, setSelected] = useState(new Set());

  const unreadOnly = tab === "unread";

  async function load() {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        verseType,
        unreadOnly: unreadOnly ? "1" : "0",
        limit: "60",
      });

      const r = await fetch(`/verses/activity?${qs.toString()}`, {
        credentials: "include",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });

      const ct = r.headers.get("content-type") || "";
      if (!ct.includes("application/json")) {
        const head = (await r.text()).slice(0, 200);
        console.warn("[activity] non-json response", { url: r.url, status: r.status, ct, head });
        setItems([]);
        return;
      }

      const j = await r.json();
      if (!r.ok || j?.error) {
        console.warn("[activity] load failed", { url: r.url, status: r.status, j });
        setItems([]);
        return;
      }

      setItems(Array.isArray(j?.items) ? j.items : []);
      // clear selection mode when reloading
      setMode(null);
      setSelected(new Set());
    } catch (e) {
      console.warn("[activity] load crashed", e);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [verseType, unreadOnly]);

  // mark many read
  async function submitMarkRead(ids = []) {
    if (!ids || ids.length === 0) return;
    setBusy(true);
    try {
      // optimistic update
      setItems(prev => prev.map(it => ids.includes(it.id) ? { ...it, is_read: true } : it));
      await fetch(`/verses/activity/read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ verseType, ids }),
      });
      // reload to be safe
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
        setItems(prev => prev.map(it => ids.includes(it.id) ? { ...it, is_read: true } : it));
      }
      
      await fetch(`/verses/activity/unread`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ verseType, ids }),
      });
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
      await fetch(`/verses/activity/read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ verseType, ids: [id] }),
      });
    } catch {}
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

  // click behavior: if in selection mode, toggle selection. Otherwise navigate like before.
  async function handleClickItem(it, e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    if (mode === "select-read" || mode === "select-unread") {
      toggleSelect(it.id);
      return;
    }

    const intent = it?.payload?.intent;
    // optimistic read but don't block navigation
    markReadOne(it.id);

    // close overlay and navigate
    if (intent?.type) {
      // emit navigation intent first so routeState updates properly
      emitIntent(intent);
    }
    // close overlay after tick to give routeState a chance
    setTimeout(() => emitIntent({ type: "CLOSE_OVERLAY", from: "ActivityOverlayBlock" }), 0);
  }

  // UI text helpers
  const emptyText = loading ? "Loading..." : (unreadOnly ? "No unread activity." : "No activity yet.");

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
                }}
              >
                {mode === "select-read" ? `Mark ${selected.size || ""} Read` : `Mark ${selected.size || ""} Unread`}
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
        {items.length === 0 ? (
          <div className="activity-empty">{emptyText}</div>
        ) : (
          items.map((it) => {
            const p = it.payload || {};
            const unread = !it.is_read;

            const actors = getActors(it);
            const isLike = it.activity_type === "like_post";
            const likeTxt = isLike ? renderLikeText(it) : null;

            const showStack = isLike && (actors.length > 1 || Number(it.rollup_count || 0) > 1);
            const mainActor = actors[0] || p.actor || {};

            const isComment = it.activity_type === "comment_post";
            const commentTxt = isComment ? renderCommentText(it) : null;

            const isSelected = selected.has(it.id);

            return (
              <button
                key={it.id}
                type="button"
                className={`activity-item ${unread ? "unread" : ""} ${isSelected ? "selected" : ""}`}
                onClick={(e) => handleClickItem(it, e)}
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

                  <div className="activity-icon">{pickIcon(it.activity_type)}</div>
                </div>

                <div className="activity-mid">
                  <div className="activity-line1">
                    <span className="activity-text">
                      {likeTxt ? likeTxt.title : commentTxt ? commentTxt.title : (p.title || it.activity_type)}
                    </span>
                    <span className="activity-time">{timeAgo(it.created_at)}</span>
                  </div>
                  <div className="activity-line2">
                    {likeTxt ? likeTxt.body : commentTxt ? commentTxt.body : (p.body || "")}
                  </div>
                </div>

                <div className="activity-right">
                  {mode ? (
                    // clickable selector circle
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
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
