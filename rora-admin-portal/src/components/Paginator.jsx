const PAGE_SIZE_OPTIONS = [25, 50, 100, 200];

/**
 * Paging, and an honest statement of what is being paged.
 *
 * R3 / F-16. This used to infer everything from the page it was handed:
 * "Showing 1–50 items (page 1)" with a Next button enabled whenever the page
 * came back full. That is all the information a client has when the server only
 * returns rows — but it meant the portal could never say how many items existed,
 * and the last page always offered a Next that led to nothing.
 *
 * The list endpoints now return a `page` block ({ returned, total, totalIsKnown,
 * hasMore, offset, limit }). When it is present this component states the real
 * total and asks the server whether more exist. When the total is UNKNOWN it
 * says so, in those words — it does not fall back to printing 0, because an
 * unknown count and an empty result are different facts and reading one as the
 * other is how an operator concludes a queue is clear when it is not.
 *
 * `page` is optional so screens not yet on the new contract keep working with
 * the old inference, which is now labelled as an inference.
 */
export default function Paginator({
  offset = 0,
  limit = 50,
  loadedCount = 0,
  page = null,
  onChange,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  disabled = false,
  label = "items",
}) {
  const returned = page ? page.returned : loadedCount;
  const totalKnown = Boolean(page && page.totalIsKnown);
  const total = totalKnown ? page.total : null;
  const pageNumber = Math.floor(offset / limit) + 1;
  const pageCount = totalKnown && limit > 0 ? Math.max(1, Math.ceil(total / limit)) : null;
  const hasPrev = offset > 0;
  const hasNext = page ? Boolean(page.hasMore) : returned >= limit;
  const from = returned === 0 ? 0 : offset + 1;
  const to = offset + returned;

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
        {returned === 0 ? (
          totalKnown && total === 0
            ? <>No {label} match these filters</>
            : <>No {label} on this page</>
        ) : (
          <>
            <span className="paginator__range">
              Showing <strong>{from.toLocaleString()}</strong>–<strong>{to.toLocaleString()}</strong>
              {totalKnown ? <> of <strong>{total.toLocaleString()}</strong></> : null} {label}
            </span>
            <span className="paginator__page">
              {pageCount ? `Page ${pageNumber} of ${pageCount.toLocaleString()}` : `Page ${pageNumber}`}
            </span>
            {page && !totalKnown ? (
              <span className="paginator__unknown" title="The store did not return a count for this query. This is not a claim that the total is zero.">
                total unavailable
              </span>
            ) : null}
          </>
        )}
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
