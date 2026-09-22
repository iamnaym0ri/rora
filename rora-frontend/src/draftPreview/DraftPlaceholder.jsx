// A structural placeholder: marks where a region's content will live.
//
// Visually distinct from content by construction — a dashed outline, a faint
// hatch and a small "structure" mark — while inheriting the recipe's own ink
// and type from wherever it is placed, so it sits inside the real layout's
// design rather than on top of it. It never renders a name, a number, a date
// or anything shaped like a post.

import "./draftPreview.css";

export default function DraftPlaceholder({ kind, children, compact = false, as: Tag = "div", className = "" }) {
  return (
    <Tag
      className={`dp-ph${compact ? " is-compact" : ""}${className ? ` ${className}` : ""}`}
      data-draft-placeholder={kind}
    >
      <span className="dp-ph-mark" aria-hidden="true" />
      <span className="dp-ph-text">{children}</span>
    </Tag>
  );
}
