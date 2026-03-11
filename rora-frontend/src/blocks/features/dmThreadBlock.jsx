import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../axios.jsx";
import { useVerse } from "../../verseContext.js";
import LoadingState from "../../components/LoadingState.jsx";
import "../../verse.css";

export default function DmThreadsBlock({ data, ui }) {
  const { emitIntent, routeState, userSubAccount, verseName } = useVerse();

  // verseType for backend
  const verseType = data?.verseType || userSubAccount?.versetype || verseName; // e.g. "aesthetics"

  //base url
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
  const resolveMediaUrl = (url) => {
    if (!url) return "";
    const u = String(url);
    if (/^https?:\/\//i.test(u) || u.startsWith("data:") || u.startsWith("blob:")) return u;
    if (!API_BASE_URL) return u;
    if (u.startsWith("/")) return `${API_BASE_URL}${u}`;
    return `${API_BASE_URL}/${u}`;
  };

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
  const [loadedOnce, setLoadedOnce] = useState(false);
  const autoSelectedRef = useRef(false);
  const hasCachedDmThreads =
    Array.isArray(userSubAccount?.acc_settings?.dm_threads) &&
    userSubAccount.acc_settings.dm_threads.length > 0;

  // Fetch from DM tables (source of truth)
  useEffect(() => {
    if (!verseType) return;

    let cancelled = false;

    (async () => {
      setLoading(true);
      setLoadedOnce(false);
      try {
        const res = await axios.get(`/verses/dm/threads`, {
          params: { verseType },
        });

        const rows = Array.isArray(res.data?.threads) ? res.data.threads : [];

        const mapped = rows.map((t) => {
          const pd = t.other?.profiledata || {};
          const username = pd.username || "";
          const name = pd.name || username || t.title || "Direct Message";
          const pfp = pd.pfp || null;

          return {
            id: t.id,
            title: name,
            handle: username ? `@${username}` : "",
            pfp,
            last: t.last_message_text || "",
            updatedAt: t.updated_at,
            lastAt: t.last_message_at,
            isGroup: !!t.is_group,
          };
        });

        if (!cancelled) setThreads(mapped);
      } catch (e) {
        if (!cancelled) console.error("DmThreadsBlock fetch failed:", e);
        // keep whatever we had (cache/seed) on error
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLoadedOnce(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [verseType]);

  const active = routeState?.activeDmThreadId || null;
  const chatMode = routeState?.chatMode || null;

  const intent = useCallback(
    (type, payload = {}) => emitIntent({ type, from: "DmThreadsBlock", payload }),
    [emitIntent]
  );

  useEffect(() => {
    if (chatMode !== "dm") {
      autoSelectedRef.current = false;
    }
  }, [chatMode]);

  useEffect(() => {
    if (chatMode !== "dm") return;
    if (!loadedOnce) return;
    if (active) return;
    if (!threads.length) return;
    if (autoSelectedRef.current) return;

    const first = threads[0];
    if (!first?.id) return;
    if (!hasCachedDmThreads && /^dm-\d+$/i.test(String(first.id))) return;

    autoSelectedRef.current = true;
    intent("OPEN_DM_THREAD", { threadId: first.id, label: first.title });
  }, [chatMode, active, threads, loadedOnce, hasCachedDmThreads, intent]);

  return (
    <div className="v-dmThreads">
      <div className="v-dmThreads-head">
        <div>
          <div className="v-dmThreads-title">{ui?.title || "Messages"}</div>
          <div className="v-dmThreads-sub">{ui?.subtitle || "Select a chat"}</div>
          {loading ? <LoadingState compact className="v-dmThreads-sub" /> : null}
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
            <div className="v-dmThread-row">
              <div className="v-dmThread-avatar">
                {t.pfp ? (
                  <img src={resolveMediaUrl(t.pfp)} alt="avatar" />
                ) : (
                  <div className="v-dmThread-avatarFallback">{(t.title || "?")[0]}</div>
                )}
              </div>

              <div className="v-dmThread-main">
                <div className="v-dmThread-top">
                  <span className="v-dmThread-title">{t.title}</span>
                  {/* optional */}
                  <span className="v-dmThread-time">{t.lastAt ? new Date(t.lastAt).toLocaleTimeString() : ""}</span> 
                </div>
                <div className="v-dmThread-last">{t.last || "…"}</div>
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
