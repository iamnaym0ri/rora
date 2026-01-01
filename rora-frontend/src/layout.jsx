import React from "react";
import "./index.css"

const hasChildren = (node) => React.Children.count(node) > 0;

export function GridLayout({ regions, layout }) {
  const hasLeft = hasChildren(regions.left);
  const hasRight = hasChildren(regions.right);
  const hasTopbar = hasChildren(regions.topbar);

  const leftW = layout?.leftWidth || "260px";
  const rightW = layout?.rightWidth || "320px";

  return (
    <div
      className="layout-grid"
      style={{
        "--gap": layout?.gap || "1rem",
        "--maxW": layout?.maxWidth || "1200px",
        "--leftW": leftW,
        "--rightW": rightW,
        gridTemplateColumns:
          hasLeft && hasRight
            ? "var(--leftW) 1fr var(--rightW)"
            : hasLeft
            ? "var(--leftW) 1fr"
            : hasRight
            ? "1fr var(--rightW)"
            : "1fr",
      }}
    >
      {hasTopbar && <header className="region-topbar">{regions.topbar}</header>}
      {hasLeft && <aside className="region-left">{regions.left}</aside>}
      <main className="region-center">{regions.center}</main>
      {hasRight && <aside className="region-right">{regions.right}</aside>}
    </div>
  );
}

export function StackLayout({ regions, layout }) {
  return (
    <div
      style={{
        maxWidth: layout?.maxWidth || "900px",
        margin: "0 auto",
        padding: layout?.padding || "1rem",
        display: "flex",
        flexDirection: "column",
        gap: layout?.gap || "1rem"
      }}
    >
      {regions.topbar}
      {regions.center}
      {regions.footer}
    </div>
  );
}

export function ChatLayout({ regions, layout }) {
  const hasOverlay = hasChildren(regions.overlay);

  return (
    <div
      className="layout-chat"
      style={{
        "--chatH": layout?.height || "95vh",
      }}
    >
      <header className="region-topbar">{regions.topbar}</header>

      <main className="region-center">{regions.center}</main>

      <footer className="region-footer">{regions.footer}</footer>

      {hasOverlay && <div className="region-overlay">{regions.overlay}</div>}
    </div>
  );
}

export function FreeformLayout({ regions }) {
  return (
    <div className="layout-freeform">
      {regions.background && <div className="region-bg">{regions.background}</div>}
      <div className="region-center">{regions.center}</div>
      {regions.floating && <div className="region-floating">{regions.floating}</div>}
      {regions.overlay && <div className="region-overlay">{regions.overlay}</div>}
    </div>
  );
}

export function PanelLayout({ regions, layout }) {
  const hasRight = hasChildren(regions.right);

  return (
    <div
      className="layout-panel"
      style={{
        "--gap": layout?.gap || "1rem",
        "--pad": layout?.padding || "1rem",
        "--leftW": layout?.leftWidth || "300px",
        "--rightW": layout?.rightWidth || "360px",
        gridTemplateColumns: hasRight ? "var(--leftW) 1fr var(--rightW)" : "var(--leftW) 1fr",
      }}
    >
      <header className="region-topbar">{regions.topbar}</header>
      <aside className="region-left">{regions.left}</aside>
      <main className="region-center">{regions.center}</main>
      {hasRight && <aside className="region-right">{regions.right}</aside>}
    </div>
  );
}

export function MasonryLayout({ regions, layout }) {
  const {
    columns = 3,
    gap = "1rem",
    maxWidth = "1200px",
    padding = "1rem",
  } = layout || {};

  return (
    <div className="layout-masonry" style={{ "--mCols": columns, "--mGap": gap, "--mMaxW": maxWidth, "--mPad": padding }}>
      {regions.topbar && <div className="masonry-topbar">{regions.topbar}</div>}
      <div className="masonry-grid">{regions.center}</div>
      {regions.footer && <div className="masonry-footer">{regions.footer}</div>}
    </div>
  );
}



