import { useCallback, useEffect, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse } from "../../../verseContext.js";
import { XI } from "../../../assets/svg.jsx";
import "../../../verse.css";

function safeUrl(apiBase, u) {
  if (!u) return null;
  if (/^(https?:)?\/\//i.test(u)) return u;
  if (u.startsWith("data:")) return u;
  const path = u.startsWith("/") ? u : `/${u}`;
  return `${apiBase}${path}`;
}

export default function BoardCreationBlock({ subAccId: subAccIdProp, verseType: verseTypeProp = "aesthetics" }) {
  const { emitIntent, userSubAccount } = useVerse();
  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

  const subAccId = subAccIdProp || userSubAccount?.id || null;
  const verseType = verseTypeProp || "aesthetics";

  const [name, setName] = useState("");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [boards, setBoards] = useState([]);
  const [error, setError] = useState("");

  const canSubmit = !!String(name || "").trim() && !!subAccId;

  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const fetchBoards = useCallback(async () => {
    if (!subAccId) return;
    try {
      setLoading(true);
      const res = await axios.get("/verses/boards", {
        params: { verseType, subAccId, previewPerBoard: 1 },
      });
      setBoards(Array.isArray(res.data?.boards) ? res.data.boards : []);
    } catch (e) {
      console.error("[BoardCreationBlock] fetchBoards failed", e);
    } finally {
      setLoading(false);
    }
  }, [subAccId, verseType]);

  useEffect(() => {
    fetchBoards();
  }, [fetchBoards]);

  const onFileChange = (e) => {
    const f = e.target.files?.[0] || null;
    setFile(f);
  };

  const resetForm = () => {
    setName("");
    setFile(null);
    setPreview(null);
    setError("");
  };

  const createBoard = async () => {
    const trimmed = String(name || "").trim();
    if (!trimmed || !subAccId || saving) return;

    setSaving(true);
    setError("");

    try {
      const fd = new FormData();
      fd.append("verseType", verseType);
      fd.append("name", trimmed);
      if (subAccId) fd.append("subAccId", String(subAccId));
      if (file) fd.append("coverImage", file);

      const res = await axios.post("/verses/boards", fd);

      const created = res.data?.board || res.data?.item || null;
      const warning = String(res.data?.warning || "").trim();

      // refresh own list
      await fetchBoards();

      // notify profile panel to refresh carousel
      emitIntent({
        type: "BOARD_CREATED",
        from: "BoardCreationBlock",
        payload: { board: created || null, subAccId, verseType },
      });

      // keep overlay open so user can create multiple
      resetForm();
      if (warning) setError(warning);
    } catch (e) {
      console.error("[BoardCreationBlock] createBoard failed", e);
      setError(
        e?.response?.data?.error ||
          e?.response?.data?.message ||
          "Could not create board."
      );
    } finally {
      setSaving(false);
    }
  };

  const close = () =>
    emitIntent({ type: "CLOSE_OVERLAY", from: "BoardCreationBlock" });

  return (
    <div className="boardCreate">
      <div className="boardCreate__topbar">
        <div className="boardCreate__title">Create Boards</div>
        <button
          type="button"
          className="boardCreate__iconBtn"
          onClick={close}
          aria-label="Close"
          title="Close"
        >
          <span className="v-nav-ic" aria-hidden="true">
            <XI />
          </span>
        </button>
      </div>

      <div className="boardCreate__scroll">
        <div className="boardCreate__panel">
          <div className="boardCreate__label">Board name <span className="boardCreate__req">*</span></div>
          <input
            className="boardCreate__input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Soft Pink, Grunge Fits, Night Shots..."
            maxLength={80}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                createBoard();
              }
            }}
          />

          <div className="boardCreate__label" style={{ marginTop: 12 }}>
            Display image <span className="boardCreate__muted">(optional)</span>
          </div>

          <label className="boardCreate__upload">
            <input
              type="file"
              accept="image/*"
              onChange={onFileChange}
              hidden
            />
            <span className="boardCreate__uploadBtn">Choose image</span>
            <span className="boardCreate__uploadHint">
              Custom board cover instead of using first post image
            </span>
          </label>

          <div className="boardCreate__preview">
            {preview ? (
              <img src={preview} alt="" />
            ) : (
              <div className="boardCreate__previewFallback">
                <div className="boardCreate__previewName">
                  {name.trim() || "Board Preview"}
                </div>
              </div>
            )}
          </div>

          {error ? <div className="boardCreate__error">{error}</div> : null}

          <div className="boardCreate__actions">
            <button
              type="button"
              className="boardCreate__btn"
              onClick={resetForm}
              disabled={saving}
            >
              Reset
            </button>

            <button
              type="button"
              className="boardCreate__btn is-primary"
              onClick={createBoard}
              disabled={!canSubmit || saving}
            >
              {saving ? "Creating..." : "Create board"}
            </button>
          </div>
        </div>

        <div className="boardCreate__panel">
          <div className="boardCreate__sectionHead">
            <div className="boardCreate__sectionTitle">Your boards</div>
            <button
              type="button"
              className="boardCreate__miniBtn"
              onClick={fetchBoards}
              disabled={loading}
            >
              {loading ? "..." : "Refresh"}
            </button>
          </div>

          {!boards.length && !loading ? (
            <div className="boardCreate__empty">
              No boards yet. Make the first one and pretend this wasn’t the plan all along ✨
            </div>
          ) : null}

          <div className="boardCreate__list">
            {boards.map((b) => {
              const cover =
                safeUrl(API_BASE, b?.displayImageUrl || b?.cover_image_url || b?.coverUrl) ||
                safeUrl(API_BASE, b?.items?.[0]?.coverUrl || b?.items?.[0]?.mediaUrl);

              const count = Array.isArray(b?.items) ? b.items.length : Number(b?.item_count || 0);

              return (
                <div key={b.id} className="boardCreate__row">
                  <div
                    className="boardCreate__thumb"
                    style={cover ? { backgroundImage: `url(${cover})` } : undefined}
                  >
                    {!cover ? <span>{(b?.name || "B").slice(0, 1)}</span> : null}
                  </div>

                  <div className="boardCreate__rowMeta">
                    <div className="boardCreate__rowName">{b?.name || "Untitled Board"}</div>
                    <div className="boardCreate__rowSub">{count} item{count === 1 ? "" : "s"}</div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="boardCreate__footer">
            <button type="button" className="boardCreate__btn is-primary" onClick={close}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
