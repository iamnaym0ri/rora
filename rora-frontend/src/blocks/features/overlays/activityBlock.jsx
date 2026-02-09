// ActivityOverlayBlock.jsx
import { useEffect, useMemo, useState } from "react";
import { useVerse } from "../../../verseContext.js";
import { UserPlus } from "lucide-react";
import { XI, DotI, CheckI, CommentI, HeartI, BellI } from "../../../assets/svg.jsx";

function timeAgo(ts) {
  const t = new Date(ts).getTime();
  if (!Number.isFinite(t)) return "";
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));  if (s < 60) return `${s}s`;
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

  const names = actors
    .filter(Boolean)
    .slice(0, 3)
    .map(a => a?.name || a?.username || "someone");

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

  const names = actors
    .filter(Boolean)
    .slice(0, 3)
    .map(a => a?.name || a?.username || "someone");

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
      });
      let j = null;
      try { j = await r.json(); } catch {}

      if (!r.ok || j?.error) {
        console.warn("[activity] load failed", { status: r.status, j });
        setItems([]);
        return;
      }
      setItems(Array.isArray(j?.items) ? j.items : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [verseType, unreadOnly]);

  async function markAllRead() {
    setBusy(true);
    try {
      await fetch(`/verses/activity/read-all`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ verseType }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function markReadOne(id) {
    try {
      await fetch(`/verses/activity/read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ verseType, ids: [id] }),
      });
    } catch {}
  }

  async function handleClickItem(it) {
    const payload = it?.payload || {};
    const intent = payload?.intent;

    await markReadOne(it.id);
    setItems(prev => prev.map(x => x.id === it.id ? { ...x, is_read: true } : x));

    // close the activity popover first
    emitIntent({ type: "CLOSE_OVERLAY", from: "ActivityOverlayBlock" });

    // then trigger the target action
    if (intent?.type) {
      queueMicrotask(() => emitIntent(intent));
    }
  }

  const emptyText = loading ? "Loading..." : (unreadOnly ? "No unread activity." : "No activity yet.");
  

  return (
    <div className="activity-pop">
      <div className="activity-top">
        <div className="activity-title">Activity Inbox</div>

        <div className="activity-actions">
          <button
            className="activity-btn"
            disabled={busy}
            onClick={markAllRead}
            title="Mark all read"
          >
            Mark As Read
          </button>
          <button
            className="activity-btn is-danger"
            onClick={() => emitIntent({ type: "CLOSE_OVERLAY", from: "ActivityOverlayBlock" })}
            title="Close"
          >
            <XI size={15} />
          </button>
        </div>
      </div>

      <div className="activity-tabs">
        <button
          className={`activity-tab ${tab === "forYou" ? "active" : ""}`}
          onClick={() => setTab("forYou")}
        >
          For You
        </button>
        <button
          className={`activity-tab ${tab === "unread" ? "active" : ""}`}
          onClick={() => setTab("unread")}
        >
          Unread
        </button>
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
            
            return (
              <button
                key={it.id}
                className={`activity-item ${unread ? "unread" : ""}`}
                onClick={() => handleClickItem(it)}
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
                  {unread ? <DotI size={22} /> : null}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
