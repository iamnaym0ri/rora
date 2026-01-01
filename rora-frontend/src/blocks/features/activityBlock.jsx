import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../index.css";

/**
 * ActivityBlock (core)
 * Intents:
 * - OPEN_ACTIVITY_TARGET { targetType, targetId }
 * - MARK_ACTIVITY_READ { activityId }
 */
export default function ActivityBlock({ verseId: verseIdProp, data, ui, behavior }) {
  const { emitIntent, verseId: verseIdCtx } = useVerse();
  const verseId = verseIdProp || verseIdCtx;

  const [items, setItems] = useState(Array.isArray(data?.items) ? data.items : []);
  const [loading, setLoading] = useState(false);

  const cfg = useMemo(() => ({
    endpoint: "/verses/activity",
    autoFetch: true,
    ...behavior,
  }), [behavior]);

  const handleIntent = (type, payload = {}, meta = {}) =>
    emitIntent({ type, from: "ActivityBlock", payload, meta });

  useEffect(() => {
    if (!cfg.autoFetch) return;
    if (!verseId) return;
    if (Array.isArray(data?.items)) return;

    let cancelled = false;

    const fetch = async () => {
      try {
        setLoading(true);
        const res = await axios.get(cfg.endpoint, { params: { verseId } });
        if (!cancelled) setItems(res.data.items || []);
      } catch (e) {
        if (!cancelled) console.error("ActivityBlock fetch failed:", e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetch();
    return () => { cancelled = true; };
  }, [verseId, cfg, data?.items]);

  const open = (a) => {
    handleIntent("MARK_ACTIVITY_READ", { activityId: a.id });
    handleIntent("OPEN_ACTIVITY_TARGET", { targetType: a.targetType, targetId: a.targetId });
  };

  return (
    <div className="activity-block">
      <h3>{ui?.title || "Activity"}</h3>

      {loading && <p className="muted">Loading…</p>}
      {!loading && items.length === 0 && <p className="muted">No activity.</p>}

      {!loading && items.map(a => (
        <button key={a.id} type="button" className={`activity-item ${a.read ? "read" : "unread"}`} onClick={() => open(a)}>
          <span>{a.text}</span>
          <span className="muted">{a.timeAgo || ""}</span>
        </button>
      ))}
    </div>
  );
}
