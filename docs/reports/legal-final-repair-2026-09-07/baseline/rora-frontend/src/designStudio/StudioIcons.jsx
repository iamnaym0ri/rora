// Variant Layer — Design Studio — the icon set.
//
// One file, one stroke weight, one viewBox. Two rules:
//
//   1. NOTHING HERE CARRIES MEANING ALONE. Every icon is `aria-hidden` and sits
//      beside real words or inside a button with a real label. An icon is a
//      landmark that helps you find the sentence again — it is never the only
//      thing telling you what happened.
//   2. NO DECORATIVE UNICODE. The chrome this replaces used ◫, ◉, ◐, ● and ✕
//      as UI glyphs. They render differently on every platform, are unreadable
//      at 200% zoom on some, and mean nothing to anyone who has not already
//      learned this particular Studio. Drawn strokes are consistent, scale, and
//      inherit `currentColor` so every tone the sheet defines still applies.

const PATHS = Object.freeze({
  // Structural / informational
  info: "M8 7.2v4.4M8 4.7h.01",
  alert: "M8 4.6v4.1M8 11.3h.01",
  check: "M3.4 8.4l3.1 3.1 6.1-6.6",
  // Actions
  refresh: "M13 8a5 5 0 11-1.6-3.7M13 2.2V5h-2.8",
  revert: "M3.2 8a4.8 4.8 0 104.8-4.8H3.4M3.4 3.2v3.4h3.4",
  // Disclosure
  chevron: "M6 3.6L10.4 8 6 12.4",
});

/**
 * @param {"info"|"alert"|"check"|"refresh"|"revert"|"chevron"} name
 */
export function StudioIcon({ name, size = 14, className }) {
  const d = PATHS[name];
  if (!d) return null;
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {/* `info` and `alert` are the same mark in two containers, so the ring is
          drawn here rather than duplicated into both path strings. */}
      {name === "info" && <circle cx="8" cy="8" r="5.9" />}
      {name === "alert" && (
        <path d="M7.05 2.3L1.6 12a1.1 1.1 0 00.95 1.65h10.9A1.1 1.1 0 0014.4 12L8.95 2.3a1.1 1.1 0 00-1.9 0z" />
      )}
      <path d={d} />
    </svg>
  );
}

/**
 * The tile that carries an icon at the head of a notice or a message block.
 * `tone` selects the reviewed colour pair; the tile never encodes state on its
 * own, because the block it heads always states that state in words.
 */
export function StudioGlyphTile({ name, tone = "info", size = 30 }) {
  return (
    <span className={`dsx-glyph ${tone}`} style={{ width: size, height: size }}>
      <StudioIcon name={name} size={Math.round(size * 0.5)} />
    </span>
  );
}
