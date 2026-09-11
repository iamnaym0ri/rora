import { useCallback, useEffect, useState } from "react";
import axios from "../../../axios.jsx";
import { Back } from "../../../assets/svg.jsx";
import { useVerse, useVerseRuntime } from "../../../verseContext.js";
import LoadingState from "../../../components/LoadingState.jsx";
import { firstMediaUrl, getBoardItemPostId, safeUrl } from "./aestheticProfileSharedView.jsx";
import { normalizeVerseAvailabilityKey } from "../../../main/utils/verseAvailability.js";
import "../../../verse.css";

export default function AestheticTabletViewBoardBlock() {
  const { routeState, emitIntent } = useVerse();
  const runtime = useVerseRuntime();

  const apiBase = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";
  const boardId = routeState?.viewBoardId || null;
  const boardTitle = routeState?.viewBoardTitle || "Board";
  const verseType = normalizeVerseAvailabilityKey(runtime.verseType || routeState?.verseType) || "aesthetics";
  const verseId = runtime.verseId ?? routeState?.verseId ?? null;

  const [boardDetail, setBoardDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!boardId) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError("");
        const res = await axios.get(`/verses/boards/${boardId}`, {
          params: { verseType, verseId },
        });
        if (cancelled) return;
        setBoardDetail(res?.data?.board || null);
      } catch {
        if (!cancelled) setError("Could not load board.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [boardId, verseId, verseType]);

  const goBack = useCallback(() => {
    emitIntent({ type: "CLOSE_VIEW_BOARD" });
  }, [emitIntent]);

  const openPostFocus = useCallback((item) => {
    const postId = getBoardItemPostId(item);
    if (!postId) return;
    emitIntent({
      type: "OPEN_AESTHETIC_TABLET_POST_FOCUS",
      from: "AestheticTabletViewBoardBlock",
      payload: { postId, returnTo: "viewBoard" },
    });
  }, [emitIntent]);

  const items = Array.isArray(boardDetail?.items) ? boardDetail.items : [];

  return (
    <section className="aest-tablet-section aest-tablet-section--viewBoard">
      <header className="aest-tablet-viewProfile-header">
        <button
          type="button"
          className="aest-tablet-viewProfile-back"
          onClick={goBack}
          aria-label="Back to profile"
        >
          <Back size={20} />
        </button>
        <span className="aest-tablet-viewProfile-title">{boardTitle}</span>
        <button
          type="button"
          className="aest-tablet-viewProfile-back"
          onClick={() => emitIntent({
            type: "SHARE_BOARD",
            from: "AestheticTabletViewBoardBlock",
            payload: {
              boardId,
              boardTitle,
              board: boardDetail,
              verseType,
              verseId,
            },
          })}
          aria-label="Share board"
        >
          Share
        </button>
      </header>

      <div className="aest-tablet-viewBoard-body">
        {loading ? (
          <div className="aest-boardDetail__loading"><LoadingState compact /></div>
        ) : error ? (
          <div className="aest-boardDetail__loading">
            <div className="aest-boardDetail__status">{error}</div>
          </div>
        ) : !items.length ? (
          <div className="aest-boardDetail__empty">This board is empty.</div>
        ) : (
          <div className="aest-boardDetail__grid">
            {items.map((item, index) => {
              const media = safeUrl(
                apiBase,
                firstMediaUrl(item) || item?.coverUrl || item?.thumb || item?.mediaUrl || item?.media || null
              );
              return (
                <button
                  key={String(getBoardItemPostId(item) || item?.id || `vb-item-${index}`)}
                  type="button"
                  className="aest-boardDetail__item"
                  onClick={() => openPostFocus(item)}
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
    </section>
  );
}
