import { useEffect, useMemo, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import "../../verse.css";

export default function DmThreadsBlock({ data, ui }) {
  const { emitIntent, routeState, userSubAccount, verseName } = useVerse();

  // verseType for backend
  const verseType = data?.verseType || userSubAccount?.versetype || verseName; // e.g. "aesthetics"

  // initial fallback: cache -> seed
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
  }, [userSubAccount, data]);

  const [threads, setThreads] = useState(initialThreads);
  const [loading, setLoading] = useState(false);

  // Fetch from DM tables (source of truth)
  useEffect(() => {
    if (!verseType) return;

    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const res = await axios.get(`/verses/dm/threads`, {
          params: { verseType },
        });

        const rows = Array.isArray(res.data?.threads) ? res.data.threads : [];

        // Map DB thread row -> UI thread card
        const mapped = rows.map((t) => ({
          id: t.id,
          title: t.title || (t.is_group ? "Group" : "Direct Message"),
          last: t.last_message_text || "",
          handle: "", // later: enrich with participant handles
          updatedAt: t.updated_at,
          lastAt: t.last_message_at,
        }));

        if (!cancelled) setThreads(mapped);
      } catch (e) {
        if (!cancelled) console.error("DmThreadsBlock fetch failed:", e);
        // keep whatever we had (cache/seed) on error
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [verseType]);

  const active = routeState?.activeDmThreadId || null;

  const intent = (type, payload = {}) =>
    emitIntent({ type, from: "DmThreadsBlock", payload });

  return (
    <div className="v-dmThreads">
      <div className="v-dmThreads-head">
        <div>
          <div className="v-dmThreads-title">{ui?.title || "Messages"}</div>
          <div className="v-dmThreads-sub">
            {ui?.subtitle || "Select a chat"}
            {loading ? " • Loading…" : ""}
          </div>
        </div>

        <button
          type="button"
          className="v-dmThreads-close"
          onClick={() => intent("CLOSE_PRIVATE_MESSAGES")}
        >
          Close
        </button>
      </div>

      <div className={`v-dmThreads-list ${!threads.length ? "v-dmThreads-center" : ""}`}>
        {!threads.length && (
          <div className="v-dmThreads-empty">You don’t have any chats yet.</div>
        )}

        {threads.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`v-dmThread ${active === t.id ? "is-active" : ""}`}
            onClick={() => intent("OPEN_DM_THREAD", { threadId: t.id, label: t.title })}
          >
            <div className="v-dmThread-top">
              <span className="v-dmThread-title">{t.title}</span>
              <span className="v-dmThread-handle">{t.handle || ""}</span>
            </div>
            <div className="v-dmThread-last">{t.last || "…"}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
