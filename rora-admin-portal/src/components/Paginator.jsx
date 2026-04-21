const PAGE_SIZE_OPTIONS = [25, 50, 100, 200];

export default function Paginator({
  offset = 0,
  limit = 50,
  loadedCount = 0,
  onChange,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  disabled = false,
  label = "items",
}) {
  const page = Math.floor(offset / limit) + 1;
  const hasPrev = offset > 0;
  const hasNext = loadedCount >= limit;
  const from = loadedCount === 0 ? 0 : offset + 1;
  const to = offset + loadedCount;

  function go(nextOffset) {
    if (disabled) return;
    onChange({ offset: Math.max(0, nextOffset), limit });
  }

  function resize(event) {
    if (disabled) return;
    const nextLimit = Math.max(1, parseInt(event.target.value, 10) || limit);
    onChange({ offset: 0, limit: nextLimit });
  }

  return (
    <div className="paginator">
      <div className="paginator__info">
        {loadedCount > 0
          ? <>Showing <strong>{from}</strong>–<strong>{to}</strong> {label} (page {page})</>
          : <>No {label} on this page</>}
      </div>
      <div className="paginator__controls">
        <label className="paginator__size">
          <span>Per page</span>
          <select value={limit} onChange={resize} disabled={disabled}>
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="button button--ghost"
          onClick={() => go(offset - limit)}
          disabled={disabled || !hasPrev}
        >
          ← Prev
        </button>
        <button
          type="button"
          className="button button--ghost"
          onClick={() => go(offset + limit)}
          disabled={disabled || !hasNext}
        >
          Next →
        </button>
      </div>
    </div>
  );
}
