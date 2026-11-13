import NativeFileInput from "../../../platform/NativeFileInput.jsx";
import { useCallback, useEffect, useRef, useState } from "react";
import axios from "../../../axios.jsx";
import { useVerse, useVerseRuntime } from "../../../verseContext.js";
import { XI } from "../../../assets/svg.jsx";
import "../../../verse.css";

function safeUrl(apiBase, u) {
  if (!u) return null;
  if (/^(https?:)?\/\//i.test(u)) return u;
  if (u.startsWith("data:")) return u;
  const path = u.startsWith("/") ? u : `/${u}`;
  return `${apiBase}${path}`;
}

/**
 * BoardCreationBlock
 *
 * Props:
 *   subAccId      – override logged-in user's subaccount id
 *   verseType     – defaults to "aesthetics"
 *   editBoard     – (optional) board object to pre-fill (edit mode)
 *   onSaved       – (optional) called with updated board after a successful edit save
 */
export default function BoardCreationBlock({
  subAccId: subAccIdProp,
  verseType: verseTypeProp = "aesthetics",
  verseId: verseIdProp = null,
  editBoard = null,
  onSaved = null,
}) {
  const { emitIntent, userSubAccount } = useVerse();
  const runtime = useVerseRuntime();
  const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

  const subAccId = subAccIdProp || userSubAccount?.id || null;
  const verseType = runtime.verseType || verseTypeProp || "aesthetics";
  const verseId = runtime.verseId ?? verseIdProp;

  const isEditMode = !!editBoard;

  // ── form state ─────────────────────────────────────────────────────────────
  const [name, setName] = useState(() =>
    isEditMode ? String(editBoard?.name || "") : ""
  );
  const [isPrivate, setIsPrivate] = useState(() =>
    isEditMode ? !!editBoard?.isPrivate : false
  );
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(() => {
    if (isEditMode) {
      return (
        safeUrl(API_BASE, editBoard?.displayImageUrl || editBoard?.cover_image_url || editBoard?.coverUrl) || null
      );
    }
    return null;
  });
  // track whether existing image was cleared in edit mode
  const [imageClearedInEdit, setImageClearedInEdit] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [boards, setBoards] = useState([]);
  const [error, setError] = useState("");

  const fileInputRef = useRef(null);

  const canSubmit = !!String(name || "").trim() && !!subAccId;

  // ── file preview ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // ── board list (only shown in create mode) ──────────────────────────────────
  const fetchBoards = useCallback(async () => {
    if (!subAccId || isEditMode) return;
    try {
      setLoading(true);
      const res = await axios.get("/verses/boards", {
        params: { verseType, verseId, subAccId, previewPerBoard: 1 },
      });
      setBoards(Array.isArray(res.data?.boards) ? res.data.boards : []);
    } catch (e) {
      console.error("[BoardCreationBlock] fetchBoards failed", e);
    } finally {
      setLoading(false);
    }
  }, [subAccId, verseId, verseType, isEditMode]);

  useEffect(() => {
    fetchBoards();
  }, [fetchBoards]);

  // ── file input ──────────────────────────────────────────────────────────────
  const onFileChange = (e) => {
    const f = e.target.files?.[0] || null;
    setFile(f);
    setImageClearedInEdit(false);
  };

  const clearImage = () => {
    setFile(null);
    setPreview(null);
    setImageClearedInEdit(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // ── reset (create mode only) ────────────────────────────────────────────────
  const resetForm = () => {
    setName("");
    setIsPrivate(false);
    setFile(null);
    setPreview(null);
    setImageClearedInEdit(false);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // ── create board ────────────────────────────────────────────────────────────
  const createBoard = async () => {
    const trimmed = String(name || "").trim();
    if (!trimmed || !subAccId || saving) return;

    setSaving(true);
    setError("");

    try {
      const fd = new FormData();
      fd.append("verseType", verseType);
      if (verseId != null) fd.append("verseId", String(verseId));
      fd.append("name", trimmed);
      fd.append("isPrivate", isPrivate ? "true" : "false");
      if (subAccId) fd.append("subAccId", String(subAccId));
      if (file) fd.append("coverImage", file);

      const res = await axios.post("/verses/boards", fd);

      const created = res.data?.board || res.data?.item || null;
      const warning = String(res.data?.warning || "").trim();

      await fetchBoards();

      emitIntent({
        type: "BOARD_CREATED",
        from: "BoardCreationBlock",
        payload: { board: created || null, subAccId, verseType, verseId },
      });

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

  // ── save edits ──────────────────────────────────────────────────────────────
  const saveEdit = async () => {
    const trimmed = String(name || "").trim();
    if (!trimmed || !subAccId || saving || !editBoard?.id) return;

    setSaving(true);
    setError("");

    try {
      // Send all text fields as query params — multer only reliably populates
      // req.body for multipart when a file is present; query params always work.
      const params = new URLSearchParams({
        verseType,
        name: trimmed,
        isPrivate: isPrivate ? "true" : "false",
      });
      if (verseId != null) params.append("verseId", String(verseId));
      if (imageClearedInEdit && !file) params.append("clearCoverImage", "true");

      const fd = new FormData();
      // The route validates the multipart body, so verseType goes in it as well (2.2.18 item 1).
      fd.append("verseType", verseType);
      if (file) fd.append("coverImage", file);

      const res = await axios.patch(
        `/verses/boards/${editBoard.id}?${params.toString()}`,
        fd
      );
      const updated = res.data?.board || null;

      emitIntent({
        type: "BOARD_CONTENT_UPDATED",
        from: "BoardCreationBlock",
        payload: { boardId: editBoard.id, board: updated, subAccId, verseType, verseId },
      });

      if (onSaved) onSaved(updated);
    } catch (e) {
      console.error("[BoardCreationBlock] saveEdit failed", e);
      setError(
        e?.response?.data?.error ||
          e?.response?.data?.message ||
          "Could not save changes."
      );
    } finally {
      setSaving(false);
    }
  };

  const close = () =>
    emitIntent({ type: "CLOSE_OVERLAY", from: "BoardCreationBlock" });

  // ── existing cover preview (edit mode, before user picks a new file) ────────
  const existingCover =
    isEditMode && !file && !imageClearedInEdit
      ? safeUrl(
          API_BASE,
          editBoard?.displayImageUrl || editBoard?.cover_image_url || editBoard?.coverUrl
        )
      : null;

  const shownPreview = file ? preview : existingCover;

  // ── render ──────────────────────────────────────────────────────────────────
  return (
    <div className="boardCreate">
      <div className="boardCreate__topbar">
        <div className="boardCreate__title">
          {isEditMode ? "Edit Board" : "Create Boards"}
        </div>
        <button
          type="button"
          className="boardCreate__iconBtn"
          onClick={isEditMode && onSaved ? () => onSaved(null) : close}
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
          <div className="boardCreate__label">
            Board name <span className="boardCreate__req">*</span>
          </div>
          <input
            className="boardCreate__input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Soft Pink, Grunge Fits, Night Shots..."
            maxLength={80}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                isEditMode ? saveEdit() : createBoard();
              }
            }}
          />

          {/* ── Private / Public toggle ── */}
          <div className="boardCreate__toggleRow">
            <div className="boardCreate__toggleInfo">
              <div className="boardCreate__label" style={{ margin: 0 }}>
                {isPrivate ? "Private" : "Public"}
              </div>
              <div className="boardCreate__toggleHint">
                {isPrivate
                  ? "Only you can see this board"
                  : "Anyone visiting your profile can see this board"}
              </div>
            </div>
            <button
              type="button"
              className={`boardCreate__toggle${isPrivate ? " is-on" : ""}`}
              onClick={() => setIsPrivate((v) => !v)}
              aria-pressed={isPrivate}
              aria-label="Toggle private board"
            >
              <span className="boardCreate__toggleKnob" />
            </button>
          </div>

          <div className="boardCreate__label" style={{ marginTop: 12 }}>
            Display image <span className="boardCreate__muted">(optional)</span>
          </div>

          <label className="boardCreate__upload">
            <NativeFileInput
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={onFileChange}
              hidden
            />
            <span className="boardCreate__uploadBtn">
              {shownPreview ? "Change image" : "Choose image"}
            </span>
            <span className="boardCreate__uploadHint">
              Custom board cover instead of using first post image
            </span>
          </label>

          <div className="boardCreate__preview">
            {shownPreview ? (
              <div className="boardCreate__previewImgWrap">
                <img src={shownPreview} alt="" />
                <button
                  type="button"
                  className="boardCreate__clearImg"
                  onClick={clearImage}
                  title="Remove image"
                >
                  <XI />
                </button>
              </div>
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
              onClick={isEditMode ? () => onSaved?.(null) : resetForm}
              disabled={saving}
            >
              {isEditMode ? "Cancel" : "Reset"}
            </button>

            <button
              type="button"
              className="boardCreate__btn is-primary"
              onClick={isEditMode ? saveEdit : createBoard}
              disabled={!canSubmit || saving}
            >
              {saving
                ? isEditMode
                  ? "Saving..."
                  : "Creating..."
                : isEditMode
                ? "Save changes"
                : "Create board"}
            </button>
          </div>
        </div>

        {/* ── Board list (create mode only) ── */}
        {!isEditMode && (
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
                No boards yet. Make the first one and pretend this wasn't the plan all along ✨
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
                      <div className="boardCreate__rowSub">
                        {count} item{count === 1 ? "" : "s"}
                        {b?.isPrivate || b?.is_private ? (
                          <span className="boardCreate__privateBadge"> · Private</span>
                        ) : null}
                      </div>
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
        )}
      </div>
    </div>
  );
}
