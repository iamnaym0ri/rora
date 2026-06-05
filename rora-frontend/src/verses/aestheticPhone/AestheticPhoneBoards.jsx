import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Edit3,
  Grid3X3,
  Lock,
  MoreHorizontal,
  Plus,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import axios from "../../axios.jsx";
import { normalizeVerseAvailabilityKey } from "../../main/utils/verseAvailability.js";
import { useVerse, useVerseRuntime } from "../../verseContext.js";
import AestheticPhoneBoardCover from "./AestheticPhoneBoardCover.jsx";
import {
  formatCount,
  getBoardItemMedia,
  getBoardItemPostId,
  normalizeBoard,
} from "./aestheticPhoneUtils.js";

function emptyDraft(board = null) {
  return {
    name: board?.title || board?.name || "",
    description: board?.description || "",
    isPrivate: Boolean(board?.isPrivate || board?.is_private),
    coverImage: null,
  };
}

export default function AestheticPhoneBoards({
  onClose,
  initialBoardId = null,
  readOnly = false,
  ownerSubAccId = null,
}) {
  const { emitIntent, routeState } = useVerse();
  const runtime = useVerseRuntime();
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType) || "aesthetics";
  const verseId = runtime.verseId;
  const [boards, setBoards] = useState([]);
  const [boardsLoading, setBoardsLoading] = useState(false);
  const [boardsError, setBoardsError] = useState("");
  const [selectedBoardId, setSelectedBoardId] = useState(initialBoardId || routeState?.phoneBoardDetailId || null);
  const [boardDetail, setBoardDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [sheet, setSheet] = useState(null);
  const [draft, setDraft] = useState(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState("");

  useEffect(() => {
    setSelectedBoardId(initialBoardId || routeState?.phoneBoardDetailId || null);
  }, [initialBoardId, routeState?.phoneBoardDetailId]);

  const loadBoards = useCallback(async () => {
    if (readOnly && initialBoardId) return;
    setBoardsLoading(true);
    setBoardsError("");
    try {
      const response = await axios.get("/verses/boards", {
        params: {
          verseType,
          verseId,
          subAccId: ownerSubAccId || undefined,
          previewPerBoard: 4,
          limit: 80,
        },
      });
      const rows = Array.isArray(response.data?.boards) ? response.data.boards : [];
      setBoards(rows.map(normalizeBoard).filter((board) => board.id));
    } catch (error) {
      setBoards([]);
      setBoardsError(error?.response?.data?.error || "Could not load boards.");
    } finally {
      setBoardsLoading(false);
    }
  }, [initialBoardId, ownerSubAccId, readOnly, verseId, verseType]);

  useEffect(() => {
    void loadBoards();
  }, [loadBoards, routeState?.boardMutationNonce]);

  const loadBoardDetail = useCallback(async () => {
    if (!selectedBoardId) {
      setBoardDetail(null);
      setDetailError("");
      setDetailLoading(false);
      return;
    }
    setDetailLoading(true);
    setDetailError("");
    try {
      const response = await axios.get(`/verses/boards/${selectedBoardId}`, {
        params: { verseType, verseId, limit: 160 },
      });
      setBoardDetail(response.data?.board || null);
    } catch (error) {
      setBoardDetail(null);
      setDetailError(error?.response?.data?.error || "Could not load board.");
    } finally {
      setDetailLoading(false);
    }
  }, [selectedBoardId, verseId, verseType]);

  useEffect(() => {
    void loadBoardDetail();
  }, [loadBoardDetail, routeState?.boardMutationNonce]);

  const selectedBoard = useMemo(() => (
    boardDetail ? normalizeBoard(boardDetail) : null
  ), [boardDetail]);

  const openCreate = useCallback(() => {
    setDraft(emptyDraft());
    setSheetError("");
    setSheet({ type: "create" });
  }, []);

  const openEdit = useCallback(() => {
    if (!selectedBoard) return;
    setDraft(emptyDraft(selectedBoard.raw || selectedBoard));
    setSheetError("");
    setSheet({ type: "edit", board: selectedBoard });
  }, [selectedBoard]);

  const submitBoard = useCallback(async () => {
    if (saving) return;
    const name = String(draft.name || "").trim();
    if (!name) {
      setSheetError("Board title is required.");
      return;
    }
    setSaving(true);
    setSheetError("");
    try {
      if (sheet?.type === "edit" && sheet?.board?.id) {
        const params = new URLSearchParams();
        params.set("verseType", verseType);
        if (verseId != null) params.set("verseId", String(verseId));
        params.set("name", name);
        params.set("description", draft.description || "");
        params.set("isPrivate", draft.isPrivate ? "true" : "false");
        const form = new FormData();
        if (draft.coverImage) form.append("coverImage", draft.coverImage);
        const response = await axios.patch(`/verses/boards/${sheet.board.id}?${params.toString()}`, form);
        setBoardDetail(response.data?.board || boardDetail);
      } else {
        const form = new FormData();
        form.append("verseType", verseType);
        if (verseId != null) form.append("verseId", String(verseId));
        form.append("name", name);
        form.append("description", draft.description || "");
        form.append("isPrivate", draft.isPrivate ? "true" : "false");
        if (draft.coverImage) form.append("coverImage", draft.coverImage);
        const response = await axios.post("/verses/boards", form);
        const created = response.data?.board || null;
        if (created?.id) setSelectedBoardId(created.id);
      }
      emitIntent({ type: sheet?.type === "edit" ? "BOARD_CONTENT_UPDATED" : "BOARD_CREATED", from: "AestheticPhoneBoards" });
      setSheet(null);
      await loadBoards();
      await loadBoardDetail();
    } catch (error) {
      setSheetError(error?.response?.data?.error || "Could not save board.");
    } finally {
      setSaving(false);
    }
  }, [boardDetail, draft, emitIntent, loadBoardDetail, loadBoards, saving, sheet, verseId, verseType]);

  const deleteBoard = useCallback(async () => {
    if (!selectedBoard?.id || saving) return;
    setSaving(true);
    setSheetError("");
    try {
      await axios.delete(`/verses/boards/${selectedBoard.id}`, {
        params: { verseType, verseId },
        data: { verseType, verseId },
      });
      emitIntent({ type: "BOARD_CONTENT_UPDATED", from: "AestheticPhoneBoards" });
      setSheet(null);
      setSelectedBoardId(null);
      setBoardDetail(null);
      await loadBoards();
    } catch (error) {
      setSheetError(error?.response?.data?.error || "Could not delete board.");
    } finally {
      setSaving(false);
    }
  }, [emitIntent, loadBoards, saving, selectedBoard?.id, verseId, verseType]);

  const openPost = useCallback((item) => {
    const postId = getBoardItemPostId(item);
    if (!postId) return;
    emitIntent({
      type: "OPEN_POST_FOCUS",
      from: "AestheticPhoneBoards",
      payload: { postId, verseType, post: item?.post || item },
      meta: { source: "phone_board_detail" },
    });
  }, [emitIntent, verseType]);

  const closeDetail = useCallback(() => {
    if (readOnly && initialBoardId) {
      onClose?.();
      return;
    }
    setSelectedBoardId(null);
    setBoardDetail(null);
  }, [initialBoardId, onClose, readOnly]);

  const renderBody = () => {
    if (selectedBoardId) {
      return (
        <BoardDetail
          board={selectedBoard}
          loading={detailLoading}
          error={detailError}
          readOnly={readOnly}
          onBack={closeDetail}
          onMore={() => setSheet({ type: "more" })}
          onShare={() => emitIntent({
            type: "SHARE_BOARD",
            from: "AestheticPhoneBoards",
            payload: { boardId: selectedBoard?.id, boardTitle: selectedBoard?.title, board: selectedBoard?.raw, verseType, verseId },
          })}
          onOpenPost={openPost}
        />
      );
    }

    return (
      <div className="av-phone-boards__body">
        {boardsLoading ? <BoardSkeleton /> : null}
        {!boardsLoading && boardsError ? (
          <div className="av-phone-state" data-state="error">
            <h3>Boards could not load.</h3>
            <p>{boardsError}</p>
            <button type="button" onClick={loadBoards}>Retry</button>
          </div>
        ) : null}
        {!boardsLoading && !boardsError && !boards.length ? (
          <div className="av-phone-state" data-state="empty">
            <h3>No boards yet.</h3>
            <p>Save a post to start a board, or create one here.</p>
          </div>
        ) : null}
        {!boardsLoading && !boardsError && boards.length ? (
          <div className="av-phone-boards__grid" data-role="phone-boards-grid">
            {boards.map((board) => (
              <button key={board.id} type="button" className="av-phone-board-card" onClick={() => setSelectedBoardId(board.id)}>
                <AestheticPhoneBoardCover board={board} />
                <span className="av-phone-board-card__meta">
                  <b>{board.title}</b>
                  <em>{formatCount(board.itemCount)} items{board.isPrivate ? " · private" : ""}</em>
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <section className="av-phone-fullroute av-phone-boards" data-role="phone-boards">
      <header className="av-phone-fullroute__bar">
        <button type="button" className="av-phone-fullroute__icon" onClick={selectedBoardId ? closeDetail : onClose} aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <span>{selectedBoardId ? selectedBoard?.title || "Board" : "Boards"}</span>
        {!readOnly && !selectedBoardId ? (
          <button type="button" className="av-phone-fullroute__icon" onClick={openCreate} aria-label="Create board">
            <Plus size={20} />
          </button>
        ) : <span aria-hidden="true" />}
      </header>
      {renderBody()}
      {sheet ? (
        <BoardSheet
          sheet={sheet}
          draft={draft}
          setDraft={setDraft}
          saving={saving}
          error={sheetError}
          onClose={() => setSheet(null)}
          onEdit={openEdit}
          onDelete={() => setSheet({ type: "delete" })}
          onSubmit={submitBoard}
          onConfirmDelete={deleteBoard}
          readOnly={readOnly}
        />
      ) : null}
    </section>
  );
}

function BoardDetail({
  board,
  loading,
  error,
  readOnly,
  onBack,
  onMore,
  onShare,
  onOpenPost,
}) {
  const items = Array.isArray(board?.raw?.items) ? board.raw.items : [];
  return (
    <div className="av-phone-board-detail" data-role="phone-board-detail">
      <div className="av-phone-board-detail__head">
        <button type="button" onClick={onBack} aria-label="Back to boards"><ArrowLeft size={18} /></button>
        <div>
          <h2>{board?.title || "Board"}</h2>
          <p>{board?.description || `${formatCount(board?.itemCount || 0)} saved items`}</p>
        </div>
        <div className="av-phone-board-detail__actions">
          <button type="button" onClick={onShare} aria-label="Share board" disabled={!board?.id}><Share2 size={17} /></button>
          {!readOnly ? <button type="button" onClick={onMore} aria-label="Board actions"><MoreHorizontal size={18} /></button> : null}
        </div>
      </div>

      {board?.isPrivate ? (
        <div className="av-phone-board-detail__privacy"><Lock size={14} /> Private board</div>
      ) : null}

      {loading ? <BoardItemSkeleton /> : null}
      {!loading && error ? (
        <div className="av-phone-state" data-state="error">
          <h3>Board could not load.</h3>
          <p>{error}</p>
        </div>
      ) : null}
      {!loading && !error && !items.length ? (
        <div className="av-phone-state" data-state="empty">
          <h3>This board is empty.</h3>
          <p>Saved posts will appear here as a masonry board.</p>
        </div>
      ) : null}
      {!loading && !error && items.length ? (
        <div className="av-phone-board-detail__masonry" data-role="phone-board-masonry">
          {items.map((item, index) => {
            const media = getBoardItemMedia(item);
            return (
              <button key={`${getBoardItemPostId(item)}-${index}`} type="button" onClick={() => onOpenPost(item)}>
                {media ? <img src={media} alt="" loading="lazy" draggable={false} /> : <span>saved</span>}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function BoardSheet({
  sheet,
  draft,
  setDraft,
  saving,
  error,
  onClose,
  onEdit,
  onDelete,
  onSubmit,
  onConfirmDelete,
  readOnly,
}) {
  if (sheet.type === "more") {
    return (
      <div className="av-phone-sheet" data-role="phone-board-sheet">
        <button type="button" className="av-phone-sheet__backdrop" onClick={onClose} aria-label="Close board actions" />
        <div className="av-phone-sheet__card">
          <h3>Board actions</h3>
          <button type="button" onClick={onEdit} disabled={readOnly}><Edit3 size={17} /> Edit board</button>
          <button type="button" className="is-danger" onClick={onDelete} disabled={readOnly}><Trash2 size={17} /> Delete board</button>
        </div>
      </div>
    );
  }

  if (sheet.type === "delete") {
    return (
      <div className="av-phone-sheet" data-role="phone-board-delete-sheet">
        <button type="button" className="av-phone-sheet__backdrop" onClick={onClose} aria-label="Cancel delete" />
        <div className="av-phone-sheet__card">
          <h3>Delete board?</h3>
          <p>This removes the board and its saved-item links. Posts are not deleted.</p>
          {error ? <span className="av-phone-sheet__error">{error}</span> : null}
          <button type="button" className="is-danger" disabled={saving} onClick={onConfirmDelete}><Trash2 size={17} /> Delete</button>
          <button type="button" onClick={onClose}>Cancel</button>
        </div>
      </div>
    );
  }

  return (
    <div className="av-phone-sheet" data-role="phone-board-form-sheet">
      <button type="button" className="av-phone-sheet__backdrop" onClick={onClose} aria-label="Close board form" />
      <div className="av-phone-sheet__card av-phone-sheet__card--form">
        <div className="av-phone-sheet__header">
          <h3>{sheet.type === "edit" ? "Edit board" : "Create board"}</h3>
          <button type="button" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <label>
          <span>Title</span>
          <input value={draft.name} onChange={(event) => setDraft((prev) => ({ ...prev, name: event.target.value }))} />
        </label>
        <label>
          <span>Description</span>
          <textarea value={draft.description} onChange={(event) => setDraft((prev) => ({ ...prev, description: event.target.value }))} />
        </label>
        <label className="av-phone-sheet__check">
          <input type="checkbox" checked={draft.isPrivate} onChange={(event) => setDraft((prev) => ({ ...prev, isPrivate: event.target.checked }))} />
          <span>Private board</span>
        </label>
        <label>
          <span>Cover image</span>
          <input type="file" accept="image/*" onChange={(event) => setDraft((prev) => ({ ...prev, coverImage: event.target.files?.[0] || null }))} />
        </label>
        {error ? <span className="av-phone-sheet__error">{error}</span> : null}
        <button type="button" className="av-phone-sheet__primary" disabled={saving} onClick={onSubmit}>
          <Grid3X3 size={17} />
          {saving ? "Saving" : "Save board"}
        </button>
      </div>
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="av-phone-boards__grid is-loading" data-role="phone-boards-loading">
      {Array.from({ length: 4 }).map((_, index) => <span key={index} />)}
    </div>
  );
}

function BoardItemSkeleton() {
  return (
    <div className="av-phone-board-detail__masonry is-loading">
      {Array.from({ length: 8 }).map((_, index) => <span key={index} />)}
    </div>
  );
}
