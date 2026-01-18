import { useEffect, useMemo, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import "../../../verse.css";

export default function PostCommentsDisplayBlock({ data, ui, behavior }) {
  const { emitIntent } = useVerse();

  const postId = data?.postId;
  const verseType = data?.verseType;

  const cfg = useMemo(() => {
    const endpointBase = behavior?.endpointBase || "/verses";
    return {
      autoFetch: behavior?.autoFetch ?? true,
      getComments:
        behavior?.getComments || `${endpointBase}/posts/:postId/comments`,
      addComment:
        behavior?.addComment || `${endpointBase}/posts/:postId/comments`,
    };
  }, [behavior]);

  const [rows, setRows] = useState(Array.isArray(data?.comments) ? data.comments : []);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);

  const buildUrl = (tpl, params) =>
    String(tpl).replace(/:([a-zA-Z0-9_]+)/g, (_, k) => params?.[k] ?? `:${k}`);

  const openProfile = (subAccId) => {
    emitIntent({
      type: "OPEN_USER_OVERLAY",
      from: "PostCommentsDisplayBlock",
      payload: { subAccId, verseType },
    });
  };

  useEffect(() => {
    if (!cfg.autoFetch) return;
    if (!postId) return;
    if (!cfg.getComments?.includes(":postId")) return;

    let cancelled = false;

    (async () => {
      try {
        setLoading(true);
        const url = buildUrl(cfg.getComments, { postId });
        const res = await axios.get(url, { params: { verseType, limit: 60 } });
        const list = Array.isArray(res.data?.comments) ? res.data.comments : [];
        if (!cancelled) setRows(list);
      } catch (e) {
        if (!cancelled) setRows([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [cfg, postId, verseType]);

  const send = async () => {
    const t = text.trim();
    if (!t || !postId) return;
    if (!cfg.addComment?.includes(":postId")) return;

    setText("");

    try {
      const url = buildUrl(cfg.addComment, { postId });
      await axios.post(url, { verseType, text: t });

      // refresh
      const ref = await axios.get(buildUrl(cfg.getComments, { postId }), {
        params: { verseType, limit: 60 },
      });
      const list = Array.isArray(ref.data?.comments) ? ref.data.comments : [];
      setRows(list);
    } catch (e) {
      // restore input if needed
      setText(t);
    }
  };

  return (
    <div className="v-postComments">
      <div className="v-postComments-head">
        <div className="v-postComments-title">{ui?.title || "Comments"}</div>
      </div>

      <div className="v-postComments-list">
        {loading && !rows.length ? <div className="v-postComments-hint">Loading…</div> : null}
        {!loading && !rows.length ? (
          <div className="v-postComments-hint">
            No comments yet.
            <div className="v-postComments-subhint">
              (Enable by adding GET/POST comments endpoints.)
            </div>
          </div>
        ) : null}

        {rows.map((c) => {
          const pd = c.profiledata || c.user_profile || {};
          const name = pd.name || pd.username || "user";
          const username = pd.username || "user";

          return (
            <button
              key={c.id}
              type="button"
              className="v-postComments-row"
              onClick={() => openProfile(c.user_id || c.subAccId || pd.id)}
              title="Open profile"
            >
              <div className="v-postComments-meta">
                <div className="v-postComments-name">{name}</div>
                <div className="v-postComments-handle">@{username}</div>
              </div>
              <div className="v-postComments-text">{c.text || c.content || ""}</div>
            </button>
          );
        })}
      </div>

      <div className="v-postComments-compose">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add a comment…"
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button type="button" onClick={send}>
          Send
        </button>
      </div>
    </div>
  );
}
