import React from "react";
import "./verse.css"

const hasChildren = (node) => React.Children.count(node) > 0;

export function GridLayout({ regions, layout }) {
  const hasLeft = hasChildren(regions.left);
  const hasRight = hasChildren(regions.right);
  const hasTopbar = hasChildren(regions.topbar);

  const leftW = layout?.leftWidth || "300px";
  const rightW = layout?.rightWidth || "360px";

  const cols =
    hasLeft && hasRight
      ? `var(--leftW) minmax(0, 1fr) var(--rightW)`
      : hasLeft
      ? `var(--leftW) minmax(0, 1fr)`
      : hasRight
      ? `minmax(0, 1fr) var(--rightW)`
      : `minmax(0, 1fr)`;

  const areas = hasTopbar
    ? hasLeft && hasRight
      ? `"topbar topbar topbar" "left center right"`
      : hasLeft
      ? `"topbar topbar" "left center"`
      : hasRight
      ? `"topbar topbar" "center right"`
      : `"topbar" "center"`
    : hasLeft && hasRight
    ? `"left center right"`
    : hasLeft
    ? `"left center"`
    : hasRight
    ? `"center right"`
    : `"center"`;

  const rows = hasTopbar ? "auto minmax(0, 1fr)" : "minmax(0, 1fr)";

  return (
    <div
      className="layout-grid"
      style={{
        "--gap": layout?.gap || "12px",
        "--maxW": layout?.maxWidth || "100%",
        "--pad": layout?.padding || "16px",
        "--leftW": leftW,
        "--rightW": rightW,
        gridTemplateColumns: cols,
        gridTemplateAreas: areas,
        gridTemplateRows: rows,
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
      className="layout-stack"
      style={{
        "--maxW": layout?.maxWidth || "100%",
        "--pad": layout?.padding || "16px",
        "--gap": layout?.gap || "12px",
      }}
    >
      {regions.topbar}
      {regions.center}
      {regions.footer}
    </div>
  );
}

export function ChatLayout({ regions, layout }) {
  const hasTopbar = hasChildren(regions.topbar);
  const hasFooter = hasChildren(regions.footer);
  const hasOverlay = hasChildren(regions.overlay);
  const rows = [
    hasTopbar ? "auto" : null,
    "minmax(0, 1fr)",
    hasFooter ? "auto" : null,
  ].filter(Boolean).join(" ");

  return (
    <div
      className="layout-chat"
      style={{
        "--chatH": layout?.height || "95vh",
        gridTemplateRows: rows,
      }}
    >
      {hasTopbar && <header className="region-topbar">{regions.topbar}</header>}

      <main className="region-center">{regions.center}</main>

      {hasFooter && <footer className="region-footer">{regions.footer}</footer>}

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
  const hasLeft = hasChildren(regions.left);
  const hasRight = hasChildren(regions.right);
  const hasTopbar = hasChildren(regions.topbar);

  const leftW = layout?.leftWidth || "300px";
  const rightW = layout?.rightWidth || "360px";

  const cols =
    hasLeft && hasRight
      ? `var(--leftW) minmax(0, 1fr) var(--rightW)`
      : hasLeft
      ? `var(--leftW) minmax(0, 1fr)`
      : hasRight
      ? `minmax(0, 1fr) var(--rightW)`
      : `minmax(0, 1fr)`;

  const areas = hasTopbar
    ? hasLeft && hasRight
      ? `"topbar topbar topbar" "left center right"`
      : hasLeft
      ? `"topbar topbar" "left center"`
      : hasRight
      ? `"topbar topbar" "center right"`
      : `"topbar" "center"`
    : hasLeft && hasRight
    ? `"left center right"`
    : hasLeft
    ? `"left center"`
    : hasRight
    ? `"center right"`
    : `"center"`;

  const rows = hasTopbar ? "auto minmax(0, 1fr)" : "minmax(0, 1fr)";

  return (
    <div
      className="layout-panel"
      style={{
        "--gap": layout?.gap || "1rem",
        "--pad": layout?.padding || "1rem",
        "--maxW": layout?.maxWidth || "1200px",
        "--leftW": leftW,
        "--rightW": rightW,
        gridTemplateColumns: cols,
        gridTemplateAreas: areas,
        gridTemplateRows: rows,
      }}
    >
      {hasTopbar && <header className="region-topbar">{regions.topbar}</header>}
      {hasLeft && <aside className="region-left">{regions.left}</aside>}
      <main className="region-center">{regions.center}</main>
      {hasRight && <aside className="region-right">{regions.right}</aside>}
    </div>
  );
}

// PHASE 11UX — Channel Hub recipe layout. Five regions: a topbar
// across the top, then [rail | left | center | right] columns. Scoped
// CSS in `verse-channel-hub.css` collapses the rail / right columns at
// tablet and mobile breakpoints; the layout stays declarative here.
export function ChatHubLayout({ regions, layout }) {
  const hasTopbar = hasChildren(regions.topbar);
  const hasTabs   = hasChildren(regions.tabs);
  const hasRail   = hasChildren(regions.rail);
  const hasLeft   = hasChildren(regions.left);
  const hasRight  = hasChildren(regions.right);
  const hasFooter = hasChildren(regions.footer);
  const navigationSkin = layout?.navigationSkin || "";
  const railW = layout?.railWidth
    || (navigationSkin === "rails-dense" ? "40px" : "64px");
  const leftW = layout?.leftWidth
    || (navigationSkin === "rails-dense" ? "168px" : "264px");
  const rightW = layout?.rightWidth
    || (navigationSkin === "top-tabs" ? "168px" : navigationSkin === "channel-pills" ? "132px" : "280px");
  const bodyCols = [
    hasRail ? "var(--railW)" : null,
    hasLeft ? "var(--leftW)" : null,
    "minmax(0, 1fr)",
    hasRight ? "var(--rightW)" : null,
  ].filter(Boolean).join(" ");

  return (
    <div
      className="layout-chat-hub"
      data-variant={layout?.variantKey || undefined}
      data-navigation-skin={navigationSkin || undefined}
      style={{
        "--gap": layout?.gap || "0",
        "--pad": layout?.padding || "0",
        "--railW":   railW,
        "--leftW":   leftW,
        "--rightW":  rightW,
      }}
    >
      {hasTopbar && <header className="region-topbar">{regions.topbar}</header>}
      {hasTabs && <nav className="region-tabs">{regions.tabs}</nav>}
      <div className="layout-chat-hub-body" style={{ gridTemplateColumns: bodyCols }}>
        {hasRail  && <aside className="region-rail">{regions.rail}</aside>}
        {hasLeft  && <aside className="region-left">{regions.left}</aside>}
        <main className="region-center">{regions.center}</main>
        {hasRight && <aside className="region-right">{regions.right}</aside>}
      </div>
      {hasFooter && <footer className="region-footer">{regions.footer}</footer>}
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
