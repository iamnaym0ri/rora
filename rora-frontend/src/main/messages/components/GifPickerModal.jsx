import { Loader2, X } from "lucide-react";

export default function GifPickerModal({
  open,
  onClose,
  enabled,
  query,
  onChangeQuery,
  loading,
  results = [],
  onSelect,
}) {
  if (!open) return null;

  return (
    <div className="main-gif-modal" role="dialog" aria-modal="true">
      <div className="main-gif-modal-card">
        <header>
          <h4>GIF Picker</h4>
          <button type="button" onClick={onClose} aria-label="Close GIF picker">
            <X size={14} />
          </button>
        </header>

        {!enabled ? (
          <div className="main-empty-state is-warn">
            <p>GIF disabled. Add `VITE_TENOR_KEY` to enable.</p>
          </div>
        ) : (
          <>
            <input
              value={query}
              onChange={(event) => onChangeQuery?.(event.target.value)}
              placeholder="Search GIFs"
            />
            {loading ? (
              <div className="main-empty-state">
                <Loader2 size={14} className="spin" />
                <p>Loading GIFs...</p>
              </div>
            ) : results.length === 0 ? (
              <div className="main-empty-state">
                <p>No GIFs found.</p>
              </div>
            ) : (
              <div className="main-gif-grid">
                {results.map((gif) => (
                  <button
                    key={`gif-${gif.id}`}
                    type="button"
                    onClick={() => onSelect?.(gif)}
                    className="main-gif-tile"
                  >
                    <img src={gif.previewUrl || gif.url} alt={gif.title || "GIF"} loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
