import { boardIsEmpty, boardCountLabel, preserveBoardCounts, preserveBoardCount } from "../boardCounts.js";
import { useAuth } from "../../useAuth.js";
import NativeFileInput from "../../platform/NativeFileInput.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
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
import AestheticBottomSheet from "./AestheticBottomSheet.jsx";
import ErrorToast from "../../platform/ErrorToast.jsx";
import { verseContentCache } from "../verseContentCache.js";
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

function boardDraftSignature(draft) {
  return JSON.stringify({
    name: String(draft?.name || ""),
    description: String(draft?.description || ""),
    isPrivate: Boolean(draft?.isPrivate),
    coverImage: draft?.coverImage ? {
      name: draft.coverImage.name,
      size: draft.coverImage.size,
      lastModified: draft.coverImage.lastModified,
    } : null,
  });
}

export default function AestheticPhoneBoards({
  onClose,
  initialBoardId = null,
  readOnly = false,
  ownerSubAccId = null,
}) {
  const { emitIntent, routeState } = useVerse();
  const runtime = useVerseRuntime();
  const { user } = useAuth();
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType) || "aesthetics";
  const verseId = runtime.verseId;
  // Refinement list 02 correction (owner, 22 Nov 2026: "any and all data that is cachable"): the boards opened before
  // in this app session show at the first frame (verses/verseContentCache.js); the read then runs quietly over them.
  const boardsCacheKey = readOnly && initialBoardId ? null
    : JSON.stringify(["aesthetic-boards", user?.id ?? null, verseId, verseType, ownerSubAccId, readOnly]);
  const [boardsSeed] = useState(() => (boardsCacheKey ? verseContentCache.read("recipe", boardsCacheKey) : null) || null);
  const [boards, setBoards] = useState(() => boardsSeed?.boards || []);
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
  const boardsRequestRef = useRef(0);
  const detailRequestRef = useRef(0);
  const boardsRef = useRef(boards);
  const boardScope = JSON.stringify([user?.id ?? null, verseId, verseType, ownerSubAccId, readOnly]);

  const boardsSeedScope = useRef(boardsSeed ? boardScope : null);
  useEffect(() => {
    boardsRequestRef.current += 1;
    detailRequestRef.current += 1;
    if (boardsSeedScope.current !== boardScope) {
      boardsSeedScope.current = null;
      setBoards([]);
    }
    setBoardDetail(null);
    return () => { boardsRequestRef.current += 1; detailRequestRef.current += 1; };
  }, [boardScope]);

  useEffect(() => {
    boardsRef.current = boards;
  }, [boards]);
  useEffect(() => {
    if (!boardsCacheKey || boardsLoading || boardsError || !boards.length) return;
    verseContentCache.write("recipe", boardsCacheKey, { boards });
  }, [boards, boardsCacheKey, boardsError, boardsLoading]);

  useEffect(() => {
    const nextId = initialBoardId || routeState?.phoneBoardDetailId || null;
    setSelectedBoardId((currentId) => {
      if (String(currentId || "") !== String(nextId || "")) {
        detailRequestRef.current += 1;
        setBoardDetail(null);
        setDetailError("");
      }
      return nextId;
    });
  }, [initialBoardId, routeState?.phoneBoardDetailId]);

  const loadBoards = useCallback(async () => {
    if (readOnly && initialBoardId) return;
    const requestId = boardsRequestRef.current + 1;
    boardsRequestRef.current = requestId;
    setBoardsLoading(boardsRef.current.length === 0);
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
      if (requestId !== boardsRequestRef.current) return;
      setBoards((previous) => preserveBoardCounts(rows.map(normalizeBoard).filter((board) => board.id), previous));
    } catch (error) {
      if (requestId !== boardsRequestRef.current) return;
      if ([401, 403, 404].includes(error?.response?.status)) setBoards([]);
      setBoardsError(error?.response?.data?.error || "Could not load boards.");
    } finally {
      if (requestId === boardsRequestRef.current) setBoardsLoading(false);
    }
  }, [initialBoardId, ownerSubAccId, readOnly, verseId, verseType]);

  useEffect(() => {
    void loadBoards();
    return () => { boardsRequestRef.current += 1; };
  }, [loadBoards, boardScope, routeState?.boardMutationNonce]);

  const loadBoardDetail = useCallback(async (requestedBoardId = null) => {
    const targetBoardId = requestedBoardId && typeof requestedBoardId !== "object"
      ? requestedBoardId
      : selectedBoardId;
    if (!targetBoardId) {
      setBoardDetail(null);
      setDetailError("");
      setDetailLoading(false);
      return;
    }
    const requestId = detailRequestRef.current + 1;
    detailRequestRef.current = requestId;
    setDetailLoading(true);
    setDetailError("");
    try {
      const response = await axios.get(`/verses/boards/${targetBoardId}`, {
        params: { verseType, verseId, limit: 160 },
      });
      if (requestId !== detailRequestRef.current) return;
      const nextBoard = response.data?.board || null;
      setBoardDetail((previous) => preserveBoardCount(nextBoard, previous));
      if (!nextBoard) setDetailError("This board is no longer available.");
    } catch (error) {
      if (requestId !== detailRequestRef.current) return;
      if ([401, 403, 404].includes(error?.response?.status)) setBoardDetail(null);
      setDetailError(error?.response?.data?.error || "Could not load board.");
    } finally {
      if (requestId === detailRequestRef.current) setDetailLoading(false);
    }
  }, [selectedBoardId, verseId, verseType]);

  useEffect(() => {
    void loadBoardDetail();
    return () => { detailRequestRef.current += 1; };
  }, [loadBoardDetail, boardScope, routeState?.boardMutationNonce]);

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
        // The route validates the multipart body, so it must carry verseType too (2.2.18 item 1: every
        // board edit, a new cover included, was refused as "Invalid request body"). The query keeps it for older servers.
        form.append("verseType", verseType);
        if (draft.coverImage) form.append("coverImage", draft.coverImage);
        const response = await axios.patch(`/verses/boards/${sheet.board.id}?${params.toString()}`, form);
        setBoardDetail(response.data?.board || boardDetail);
        toast.success(`“${name}” updated.`);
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
        if (created?.id) {
          setSelectedBoardId(created.id);
          setBoardDetail(created);
        }
        toast.success(`“${name}” created.`);
      }
      emitIntent({ type: sheet?.type === "edit" ? "BOARD_CONTENT_UPDATED" : "BOARD_CREATED", from: "AestheticPhoneBoards" });
      setSheet(null);
      await loadBoards();
      const detailId = sheet?.type === "edit" ? sheet?.board?.id : null;
      if (detailId) await loadBoardDetail(detailId);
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
      toast.success(`“${selectedBoard.title || "Board"}” deleted.`);
    } catch (error) {
      setSheetError(error?.response?.data?.error || "Could not delete board.");
    } finally {
      setSaving(false);
    }
  }, [emitIntent, loadBoards, saving, selectedBoard?.id, selectedBoard?.title, verseId, verseType]);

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

  const selectBoard = useCallback((boardId) => {
    detailRequestRef.current += 1;
    setBoardDetail(null);
    setDetailError("");
    setSelectedBoardId(boardId);
  }, []);

  const renderBody = () => {
    if (selectedBoardId) {
      return (
        <BoardDetail
          board={selectedBoard}
          loading={detailLoading}
          error={detailError}
          readOnly={readOnly}
          onMore={() => setSheet({ type: "more" })}
          onShare={() => emitIntent({
            type: "SHARE_BOARD",
            from: "AestheticPhoneBoards",
            payload: { boardId: selectedBoard?.id, boardTitle: selectedBoard?.title, board: selectedBoard?.raw, verseType, verseId },
          })}
          onOpenPost={openPost}
          onRetry={() => void loadBoardDetail(selectedBoardId)}
        />
      );
    }

    return (
      <div className="av-phone-boards__body">
        {boardsLoading && !boards.length ? <BoardSkeleton /> : null}
        {boardsError ? (
          <div className={`av-phone-state${boards.length ? " is-inline" : ""}`} data-state="error" role="alert">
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
        {boards.length ? (
          <div className="av-phone-boards__grid" data-role="phone-boards-grid">
            {boards.map((board) => (
              <button key={board.id} type="button" className="av-phone-board-card" onClick={() => selectBoard(board.id)}>
                <AestheticPhoneBoardCover board={board} />
                <span className="av-phone-board-card__meta">
                  <b>{board.title}</b>
                  <em>{boardCountLabel(board, formatCount)} items{board.isPrivate ? " · private" : ""}</em>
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
          key={`${sheet.type}:${sheet.board?.id || "new"}`}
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
  onMore,
  onShare,
  onOpenPost,
  onRetry,
}) {
  const items = Array.isArray(board?.raw?.items) ? board.raw.items : [];
  return (
    <div className="av-phone-board-detail" data-role="phone-board-detail">
      <div className="av-phone-board-detail__head">
        <div>
          <h2>{board?.title || "Board"}</h2>
          <p>{board?.description || `${boardCountLabel(board, formatCount)} saved items`}</p>
        </div>
        <div className="av-phone-board-detail__actions">
          <button type="button" onClick={onShare} aria-label="Share board" disabled={!board?.id}><Share2 size={17} /></button>
          {!readOnly ? <button type="button" onClick={onMore} aria-label="Board actions"><MoreHorizontal size={18} /></button> : null}
        </div>
      </div>

      {board?.isPrivate ? (
        <div className="av-phone-board-detail__privacy"><Lock size={14} /> Private board</div>
      ) : null}

      {loading && !board ? <BoardItemSkeleton /> : null}
      {loading && board ? <span className="av-phone-board-detail__refreshing" role="status">Refreshing board…</span> : null}
      {error ? (
        <div className={`av-phone-state${board ? " is-inline" : ""}`} data-state="error" role="alert">
          <h3>{board ? "Board couldn’t refresh." : "Board could not load."}</h3>
          <p>{error}</p>
          <button type="button" onClick={onRetry}>Try again</button>
        </div>
      ) : null}
      {!loading && !error && board && !items.length && boardIsEmpty(board) ? (
        <div className="av-phone-state" data-state="empty">
          <h3>This board is empty.</h3>
          <p>Saved posts will appear here as a masonry board.</p>
        </div>
      ) : null}
      {items.length ? (
        <div className="av-phone-board-detail__masonry" data-role="phone-board-masonry">
          {items.map((item, index) => {
            const media = getBoardItemMedia(item);
            return (
              <button key={`${getBoardItemPostId(item)}-${index}`} type="button" onClick={() => onOpenPost(item)}>
                {media ? <img src={media} alt={`Saved post ${index + 1}`} loading="lazy" draggable={false} /> : <span>saved</span>}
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
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const initialDraftSignatureRef = useRef(boardDraftSignature(draft));

  if (sheet.type === "more") {
    return (
      <AestheticBottomSheet open onClose={onClose} ariaLabel="Board actions" dataRole="phone-board-sheet" bodyClassName="av-phone-sheet__card">
        <h3>Board actions</h3>
        <button type="button" onClick={onEdit} disabled={readOnly}><Edit3 size={17} /> Edit board</button>
        <button type="button" className="is-danger" onClick={onDelete} disabled={readOnly}><Trash2 size={17} /> Delete board</button>
      </AestheticBottomSheet>
    );
  }

  if (sheet.type === "delete") {
    return (
      <AestheticBottomSheet open onClose={onClose} ariaLabel="Delete board" dataRole="phone-board-delete-sheet" bodyClassName="av-phone-sheet__card">
        <h3>Delete board?</h3>
        <p>This removes the board and its saved-item links. Posts are not deleted.</p>
        <ErrorToast message={error} id="aesthetic-board-delete-error" />
        <button type="button" className="is-danger" disabled={saving} onClick={onConfirmDelete}><Trash2 size={17} /> Delete</button>
        <button type="button" onClick={onClose}>Cancel</button>
      </AestheticBottomSheet>
    );
  }

  const hasUnsavedChanges = boardDraftSignature(draft) !== initialDraftSignatureRef.current;
  const requestClose = () => {
    if (saving) return;
    if (confirmDiscard) {
      setConfirmDiscard(false);
      return;
    }
    if (hasUnsavedChanges) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  return (
    <AestheticBottomSheet open onClose={requestClose} ariaLabel={confirmDiscard ? "Discard board changes" : "Board form"} dataRole="phone-board-form-sheet" bodyClassName="av-phone-sheet__card av-phone-sheet__card--form">
      {confirmDiscard ? (
        <div className="av-phone-sheet__confirm" role="group" aria-labelledby="av-board-discard-title" aria-describedby="av-board-discard-copy">
          <h3 id="av-board-discard-title">Discard your changes?</h3>
          <p id="av-board-discard-copy">Your board edits have not been saved.</p>
          <button type="button" className="is-danger" onClick={onClose}>Discard changes</button>
          <button type="button" onClick={() => setConfirmDiscard(false)}>Keep editing</button>
        </div>
      ) : (
        <>
          <div className="av-phone-sheet__header">
            <h3>{sheet.type === "edit" ? "Edit board" : "Create board"}</h3>
            <button type="button" onClick={requestClose} aria-label="Close"><X size={18} /></button>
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
            <NativeFileInput type="file" accept="image/*" onChange={(event) => setDraft((prev) => ({ ...prev, coverImage: event.target.files?.[0] || null }))} />
          </label>
          <ErrorToast message={error} id="aesthetic-board-save-error" />
          <button type="button" className="av-phone-sheet__primary" disabled={saving} onClick={onSubmit}>
            <Grid3X3 size={17} />
            {saving ? "Saving" : "Save board"}
          </button>
        </>
      )}
    </AestheticBottomSheet>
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
