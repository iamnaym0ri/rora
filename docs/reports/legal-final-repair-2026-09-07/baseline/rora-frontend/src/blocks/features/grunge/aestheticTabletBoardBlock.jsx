import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "../../../axios.jsx";
import { Back, PrivateI, SendI, XI } from "../../../assets/svg.jsx";
import { useAuth } from "../../../useAuth.js";
import { useVerse, useVerseRuntime, useVerseBehavior } from "../../../verseContext.js";
import LoadingState from "../../../components/LoadingState.jsx";
import {
  buildAestheticSelfIdentity,
  firstMediaUrl,
  getBoardItemPostId,
  isBoardPrivate,
  resolveCockpitBackerBadgeState,
  safeUrl,
} from "./aestheticProfileSharedView.jsx";
import { normalizeVerseAvailabilityKey } from "../../../main/utils/verseAvailability.js";
import "../../../verse.css";

function resolveBoardCover(board, apiBase) {
  const direct =
    board?.displayImageUrl ||
    board?.cover_image_url ||
    board?.coverUrl ||
    board?.cover ||
    null;

  if (direct) return safeUrl(apiBase, direct);

  const firstItem = Array.isArray(board?.items) ? board.items[0] : null;
  const fallback =
    firstMediaUrl(firstItem) ||
    firstItem?.coverUrl ||
    firstItem?.thumb ||
    firstItem?.mediaUrl ||
    firstItem?.media ||
    null;

  return safeUrl(apiBase, fallback);
}

function getBoardItemCount(board) {
  const explicit = Number(board?.itemCount ?? board?.item_count);
  if (Number.isFinite(explicit)) return Math.max(0, explicit);
  return Array.isArray(board?.items) ? board.items.length : 0;
}

export default function AestheticTabletBoardBlock() {
  const { emitIntent, routeState, userSubAccount, verseName } = useVerse();
  const runtime = useVerseRuntime();
  const { user: authUser } = useAuth();
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType || userSubAccount?.versetype || verseName) || "aesthetics";
  const verseId = runtime.verseId;
  // PHASE 10B-A2 Task 3 — declared board ordering policy. `null` for
  // predefined verses or archetypes that don't enable boards.
  const boardOrderingPolicy = useVerseBehavior("board.ordering");
  const apiBase = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
  const selection = routeState?.tabletBoardSelection || null;
  const selectedBoardId = selection?.boardId || selection?.id || null;

  const [boards, setBoards] = useState([]);
  const [boardsLoading, setBoardsLoading] = useState(false);
  const [boardsError, setBoardsError] = useState("");
  const [boardDetail, setBoardDetail] = useState(selection);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [selfBadgeState, setSelfBadgeState] = useState(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      setBoardsLoading(true);
      setBoardsError("");
      try {
        const res = await axios.get("/verses/boards", {
          params: {
            verseType,
            verseId,
            previewPerBoard: 1,
            limit: 80,
            // PHASE 10B-A2 Task 3 — board ordering hint from manifest
            // policy. The backend treats this as advisory; predefined
            // verses (no manifest) keep server-default ordering.
            order: boardOrderingPolicy?.defaultOrder || undefined,
          },
        });
        if (cancelled) return;
        const incomingBoards = Array.isArray(res.data?.boards) ? res.data.boards : [];
        // PHASE 10B-A2 Task 3 — if the backend ignored the order hint,
        // re-sort client-side by the declared default ordering. Curated
        // boards bubble up; collected boards land near the top; recent
        // is left as-returned.
        if (boardOrderingPolicy?.defaultOrder === "curated") {
          incomingBoards.sort((a, b) => Number(b?.curated === true) - Number(a?.curated === true));
        } else if (boardOrderingPolicy?.defaultOrder === "collected") {
          incomingBoards.sort((a, b) => Number(b?.collected === true) - Number(a?.collected === true));
        }
        setBoards(incomingBoards);
      } catch (err) {
        if (cancelled) return;
        setBoards([]);
        setBoardsError(err?.response?.data?.error || "Could not load boards.");
      } finally {
        if (!cancelled) setBoardsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [routeState?.boardMutationNonce, verseId, verseType, boardOrderingPolicy?.defaultOrder]);

  useEffect(() => {
    setBoardDetail(selection || null);
    setDetailError("");
  }, [selection]);

  useEffect(() => {
    const selfSubaccountId = userSubAccount?.id;
    if (selfSubaccountId == null) {
      setSelfBadgeState(null);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const response = await axios.get("/rora/main/cockpit");
        if (cancelled) return;
        setSelfBadgeState(resolveCockpitBackerBadgeState(response?.data, selfSubaccountId));
      } catch {
        if (!cancelled) setSelfBadgeState(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [userSubAccount?.id]);

  useEffect(() => {
    if (!selectedBoardId) {
      setDetailLoading(false);
      setDetailError("");
      return;
    }

    let cancelled = false;

    (async () => {
      setDetailLoading(true);
      setDetailError("");
      try {
        const res = await axios.get(`/verses/boards/${selectedBoardId}`, {
          params: { verseType, verseId },
        });
        if (cancelled) return;
        setBoardDetail(res.data?.board || selection || null);
      } catch (err) {
        if (cancelled) return;
        setDetailError(err?.response?.data?.error || "Could not load board.");
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [routeState?.boardMutationNonce, selectedBoardId, selection, verseId, verseType]);

  const currentIdentity = useMemo(() => {
    return buildAestheticSelfIdentity({
      authUser,
      userSubAccount,
      apiBase,
      badgeState: selfBadgeState,
    });
  }, [apiBase, authUser, selfBadgeState, userSubAccount]);

  const openBoard = useCallback((board) => {
    if (!board?.id) return;
    emitIntent({
      type: "OPEN_AESTHETIC_TABLET_BOARD",
      from: "AestheticTabletBoardBlock",
      payload: {
        boardId: board.id,
        boardTitle: board.name || board.title || "Board",
        board,
        items: Array.isArray(board?.items) ? board.items : [],
        originProfileSubAccId: userSubAccount?.id || null,
        readOnly: false,
        profileIdentity: currentIdentity,
        verseType,
        verseId,
      },
    });
  }, [currentIdentity, emitIntent, userSubAccount?.id, verseId, verseType]);

  const exitBoardToList = useCallback(() => {
    emitIntent({
      type: "OPEN_AESTHETIC_TABLET_BOARD_SECTION",
      from: "AestheticTabletBoardBlock",
      payload: { tabletViewer: null, tabletBoardSelection: null },
    });
  }, [emitIntent]);

  const closeBoardsSection = useCallback(() => {
    emitIntent({
      type: "OPEN_HOME",
      from: "AestheticTabletBoardBlock",
      payload: { tabletViewer: null, tabletBoardSelection: null },
    });
  }, [emitIntent]);

  const openBoardPostFocus = useCallback((item) => {
    const postId = getBoardItemPostId(item);
    if (!postId) return;
    emitIntent({
      type: "OPEN_AESTHETIC_TABLET_POST_FOCUS",
      from: "AestheticTabletBoardBlock",
      payload: { postId },
    });
  }, [emitIntent]);

  const detailItems = Array.isArray(boardDetail?.items) ? boardDetail.items : [];

  if (selectedBoardId) {
    return (
      <section className="aest-tablet-section aest-tablet-section--board is-detailOpen">
        <div className="aest-boardDetail">
          <div className="aest-boardDetail__head">
            <div className="aest-boardDetail__title">
              {boardDetail?.name || boardDetail?.title || selection?.boardTitle || "Board"}
            </div>

            <div className="aest-boardDetail__actions">
              <button
                type="button"
                className="aest-boardDetail__action"
                onClick={() => emitIntent({
                  type: "SHARE_BOARD",
                  from: "AestheticTabletBoardBlock",
                  payload: {
                    boardId: boardDetail?.id || selectedBoardId,
                    boardTitle: boardDetail?.name || boardDetail?.title || selection?.boardTitle || "Board",
                    board: boardDetail || selection || null,
                    verseType,
                  },
                })}
                aria-label="Share board"
                title="Share board"
              >
                <SendI size={16} />
              </button>
              <button
                type="button"
                className="aest-boardDetail__action"
                onClick={exitBoardToList}
                aria-label="Back to boards"
                title="Back to boards"
              >
                <Back size={15} />
              </button>
              <button
                type="button"
                className="aest-boardDetail__iconAction"
                onClick={closeBoardsSection}
                aria-label="Close boards"
                title="Close boards"
              >
                <span className="aest-boardDetail__iconGlyph" aria-hidden="true">
                  <XI size={16} />
                </span>
              </button>
            </div>
          </div>

          {detailLoading ? (
            <div className="aest-boardDetail__loading">
              <LoadingState compact />
            </div>
          ) : detailError ? (
            <div className="aest-boardDetail__loading">
              <div className="aest-boardDetail__status">{detailError}</div>
            </div>
          ) : (
            <div className="aest-boardDetail__body">
              {!detailItems.length ? (
                <div className="aest-boardDetail__empty">This board is empty.</div>
              ) : (
                <div className="aest-boardDetail__grid">
                  {detailItems.map((item, index) => {
                    const media = safeUrl(
                      apiBase,
                      firstMediaUrl(item) ||
                        item?.coverUrl ||
                        item?.thumb ||
                        item?.mediaUrl ||
                        item?.media ||
                        null
                    );
                    return (
                      <button
                        key={String(getBoardItemPostId(item) || item?.id || `board-item-${index}`)}
                        type="button"
                        className="aest-boardDetail__item"
                        onClick={() => openBoardPostFocus(item)}
                      >
                        {media ? (
                          <img src={media} alt="" loading="lazy" draggable={false} />
                        ) : (
                          <div className="aest-boardDetail__itemFallback" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="aest-tablet-section aest-tablet-section--board">
      <div className="aest-boardShelf">
        <div className="aest-boardShelf__head">
          <div className="aest-boardShelf__title">{currentIdentity.displayName} Boards</div>
        </div>

        {!boardsLoading && boardsError ? <div className="aest-boardShelf__status">{boardsError}</div> : null}

        {boardsLoading ? (
          <div className="aest-boardShelf__loading">
            <LoadingState compact />
          </div>
        ) : (
          <div className="aest-boardShelf__list">
            {!boards.length ? (
              <div className="aest-boardShelf__empty">No boards yet.</div>
            ) : null}

            {boards.map((board) => {
              const cover = resolveBoardCover(board, apiBase);
              const count = getBoardItemCount(board);
              const privateBoard = isBoardPrivate(board);

              return (
                <button
                  key={board.id}
                  type="button"
                  className="aest-boardShelf__card"
                  style={cover ? { backgroundImage: `url(${cover})` } : undefined}
                  onClick={() => openBoard(board)}
                  title={board?.name || board?.title || "Board"}
                >
                  <div className="aest-boardShelf__shade" />
                  {privateBoard ? (
                    <span className="aest-boardShelf__privateBadge" title="Private board">
                      <PrivateI size={14} />
                    </span>
                  ) : null}

                  <div className="aest-boardShelf__meta">
                    <span className="aest-boardShelf__name">{board?.name || board?.title || "Untitled Board"}</span>
                    <span className="aest-boardShelf__count">{count}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
