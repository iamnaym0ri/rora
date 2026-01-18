import { useEffect, useMemo, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import "../../../verse.css";

export default function PostBoardSavesDisplayBlock({ data, ui, behavior }) {
  const { emitIntent } = useVerse();

  const postId = data?.postId;
  const verseType = data?.verseType;

  const cfg = useMemo(() => {
    const endpointBase = behavior?.endpointBase || "/verses";
    return {
      autoFetch: behavior?.autoFetch ?? true,
      // Should return: { total, boards: [...], users: [...] }
      getSaves: behavior?.getSaves || `${endpointBase}/posts/:postId/saves`,
    };
  }, [behavior]);

  const [payload, setPayload] = useState(data?.saves || null);
  const [loading, setLoading] = useState(false);

  const buildUrl = (tpl, params) =>
    String(tpl).replace(/:([a-zA-Z0-9_]+)/g, (_, k) => params?.[k] ?? `:${k}`);

  const openProfile = (subAccId) => {
    emitIntent({
      type: "OPEN_USER_OVERLAY",
      from: "PostBoardSavesDisplayBlock",
      payload: { subAccId, verseType },
    });
  };

  useEffect(() => {
    if (!cfg.autoFetch) return;
    if (!postId) return;
    if (!cfg.getSaves?.includes(":postId")) return;

    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        const url = buildUrl(cfg.getSaves, { postId });
        const res = await axios.get(url, { params: { verseType, limit: 80 } });
        if (!cancelled) setPayload(res.data || null);
      } catch (e) {
        if (!cancelled) setPayload(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [cfg, postId, verseType]);

  const boards = Array.isArray(payload?.boards) ? payload.boards : [];
  const users = Array.isArray(payload?.users) ? payload.users : [];
  const total = payload?.total ?? users.length ?? 0;

  return (
    <div className="v-postSaves">
      <div className="v-postSaves-head">
        <div className="v-postSaves-title">{ui?.title || "Board saves"}</div>
        <div className="v-postSaves-sub">{total} saves</div>
      </div>

      <div className="v-postSaves-list">
        {loading && !payload ? <div className="v-postSaves-hint">Loading…</div> : null}

        {!loading && !payload ? (
          <div className="v-postSaves-hint">
            Not wired yet.
            <div className="v-postSaves-subhint">
              (Enable by adding GET saves endpoint.)
            </div>
          </div>
        ) : null}

        {boards.length ? (
          <div className="v-postSaves-section">
            <div className="v-postSaves-sectionTitle">Boards</div>
            <div className="v-postSaves-chips">
              {boards.map((b, i) => (
                <span key={i} className="v-postSaves-chip">
                  {b.name || b.title || "Board"}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {users.length ? (
          <div className="v-postSaves-section">
            <div className="v-postSaves-sectionTitle">People</div>
            <div className="v-postSaves-users">
              {users.map((u) => {
                const pd = u.profiledata || u.user_profile || {};
                const name = pd.name || pd.username || "user";
                const username = pd.username || "user";

                return (
                  <button
                    key={u.id || `${username}-${Math.random()}`}
                    type="button"
                    className="v-postSaves-user"
                    onClick={() => openProfile(u.id || pd.id)}
                  >
                    <div className="v-postSaves-userName">{name}</div>
                    <div className="v-postSaves-userHandle">@{username}</div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
