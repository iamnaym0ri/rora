import useDismissLayer from "../../../platform/useDismissLayer.js";
import { useCallback, useEffect, useRef, useState } from "react";
import useModalFocus from "../../mobile/useModalFocus.js";
import { MobileBottomSheet } from "../../mobile/MobileOverlayPrimitives.jsx";
import { X as XIcon, ChevronDown } from "lucide-react";
import { fetchGifSearch, fetchGifTrending, mapGifProviderError } from "../lib/gifProviderClient.js";
import LoadingState from "../../../components/LoadingState.jsx";

const GIF_PAGE_LIMIT = 24;
const GIF_SEARCH_DEBOUNCE_MS = 200;

export default function GifPickerModal({
  open,
  onClose,
  enabled,
  unavailableMessage = "",
  cooldownUntil = 0,
  onSelect,
  iconUtilities = false,
  // A Verse's phone composer: a half sheet from the bottom (Main's own
  // MobileBottomSheet) that its handle lifts higher, instead of the dialog.
  sheet = false,
}) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextPos, setNextPos] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [clockTick, setClockTick] = useState(Date.now());

  const abortRef = useRef(null);
  const requestIdRef = useRef(0);

  const cancelInFlight = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, []);

  const loadResults = useCallback(async ({ append = false, pos = null } = {}) => {
    if (!enabled || !open) return;

    cancelInFlight();
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const controller = new AbortController();
    abortRef.current = controller;

    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
      setErrorMessage("");
    }

    try {
      const searchTerm = String(query || "").trim();
      const payload = searchTerm
        ? await fetchGifSearch({
          q: searchTerm,
          limit: GIF_PAGE_LIMIT,
          pos,
          rating: "pg",
          lang: "en",
          media: "gif",
          signal: controller.signal,
        })
        : await fetchGifTrending({
          limit: GIF_PAGE_LIMIT,
          pos,
          rating: "pg",
          media: "gif",
          signal: controller.signal,
        });

      if (requestId !== requestIdRef.current) return;
      setResults((prev) => (append ? [...prev, ...(payload.results || [])] : (payload.results || [])));
      setNextPos(payload.nextPos || null);
      setErrorMessage("");
    } catch (error) {
      const mapped = mapGifProviderError(error);
      if (mapped.canceled || requestId !== requestIdRef.current) return;
      setErrorMessage(mapped.message || "GIF search failed.");
      if (!append) {
        setResults([]);
        setNextPos(null);
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setLoadingMore(false);
      }
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }, [cancelInFlight, enabled, open, query]);

  useEffect(() => {
    if (!open) {
      cancelInFlight();
      return;
    }

    const timer = setTimeout(() => {
      void loadResults({ append: false, pos: null });
    }, GIF_SEARCH_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [cancelInFlight, loadResults, open, query]);

  const resetPicker = useCallback(() => {
    setQuery("");
    setResults([]);
    setLoading(false);
    setLoadingMore(false);
    setNextPos(null);
    setErrorMessage("");
  }, []);

  useEffect(() => {
    if (!open) {
      // A sheet keeps its page while it slides away and starts fresh when it
      // next opens; it owns its own Escape and Back.
      if (!sheet) resetPicker();
      return;
    }
    if (sheet) return;

    const onEscape = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [open, onClose, sheet, resetPicker]);
  useEffect(() => {
    if (!sheet || !open) return;
    resetPicker();
    setExpanded(false);
  }, [open, sheet, resetPicker]);
  useDismissLayer(Boolean(open) && !sheet, onClose);
  // The shared focus contract (its own Escape handler stays): focus moves in on
  // open and back to the composer on close, and what is behind is inert.
  const cardRef = useRef(null);
  useModalFocus({ active: Boolean(open) && !sheet, containerRef: cardRef });

  useEffect(() => {
    if (!open) return;
    const target = Number(cooldownUntil || 0);
    if (target <= Date.now()) return;
    const timer = setInterval(() => setClockTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [cooldownUntil, open]);

  if (!open && !sheet) return null;

  const now = clockTick;
  const cooldownMs = Math.max(0, Number(cooldownUntil || 0) - now);
  const cooldownSeconds = cooldownMs > 0 ? Math.ceil(cooldownMs / 1000) : 0;
  const unavailableText = unavailableMessage || "GIFs unavailable right now.";
  const hasResults = results.length > 0;

  const picker = !enabled ? (
          <div className="main-empty-state is-warn">
            <p>{cooldownSeconds > 0 ? `Slow down. Try again in ${cooldownSeconds}s.` : unavailableText}</p>
          </div>
        ) : (
          <>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search GIFs"
              aria-label="Search GIFs"
            />
            {loading ? (
              <div className="main-empty-state">
                <LoadingState />
              </div>
            ) : errorMessage ? (
              <div className="main-empty-state is-warn">
                <p>{errorMessage}</p>
              </div>
            ) : hasResults ? (
              <div className="main-gif-grid">
                {results.map((gif, index) => (
                  <button
                    key={`gif-${gif.providerId}`}
                    type="button"
                    aria-label={gif.title || `GIF ${index + 1}`}
                    onClick={() => {
                      onSelect?.(gif);
                      onClose?.();
                    }}
                    className="main-gif-tile"
                  >
                    <img src={gif.previewUrl || gif.url} alt={gif.title || "GIF"} loading="lazy" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="main-empty-state">
                <p>{String(query || "").trim() ? "No GIFs found." : "No GIFs right now."}</p>
              </div>
            )}
            <footer className="main-gif-modal-foot">
              <button
                type="button"
                className="main-inline-btn"
                aria-label={iconUtilities ? (loadingMore ? 'Loading GIFs' : 'Load more GIFs') : undefined}
                onClick={() => void loadResults({ append: true, pos: nextPos })}
                disabled={!nextPos || loading || loadingMore}
              >
                {iconUtilities ? <ChevronDown size={20} aria-hidden="true" /> : loadingMore ? "Loading..." : "Load more"}
              </button>
              <small>Powered by GIPHY</small>
            </footer>
          </>
        );

  if (sheet) {
    return (
      <MobileBottomSheet open={Boolean(open)} onClose={onClose} title="GIF Picker" labelledBy="main-gif-sheet-title"
        expandable expanded={expanded} onExpandedChange={setExpanded} containViewport className="main-gif-sheet">
        {picker}
      </MobileBottomSheet>
    );
  }

  return (
    <div className="main-gif-modal" role="dialog" aria-modal="true" aria-label="GIF picker" onClick={onClose}>
      <div ref={cardRef} className="main-gif-modal-card" onClick={(event) => event.stopPropagation()}>
        <header>
          <h4>GIF Picker</h4>
          <button type="button" className="main-gif-close-btn" onClick={onClose} aria-label="Close GIF picker">
            <XIcon size={14} strokeWidth={2.4} color="#f4f7ff" />
          </button>
        </header>

        {picker}
      </div>
    </div>
  );
}
