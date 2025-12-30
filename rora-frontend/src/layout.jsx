export function GridLayout({ regions, layout }) {
  const hasLeft = regions.left?.length > 0;
  const hasRight = regions.right?.length > 0;

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns:
          hasLeft && hasRight
            ? "260px 1fr 320px"
            : hasLeft
            ? "260px 1fr"
            : hasRight
            ? "1fr 320px"
            : "1fr",
        gap: layout?.gap || "1rem",
        maxWidth: layout?.maxWidth || "1200px",
        width: "100%"
      }}
    >
      {regions.topbar && (
        <div style={{ gridColumn: "1 / -1" }}>
          {regions.topbar}
        </div>
      )}

      {regions.left && <aside>{regions.left}</aside>}
      <main>{regions.center}</main>
      {regions.right && <aside>{regions.right}</aside>}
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

export function ChatLayout({ regions }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateRows: "auto 1fr auto",
        height: "95vh"
      }}
    >
      <header>{regions.topbar}</header>

      <main style={{ overflowY: "auto" }}>
        {regions.center}
      </main>

      <footer>{regions.footer}</footer>

      {regions.overlay}
    </div>
  );
}

export function PanelLayout({ regions, layout }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateAreas: `
          "topbar topbar"
          "left center"
          "left right"
        `,
        gridTemplateColumns: "300px 1fr",
        gap: layout?.gap || "1rem",
        padding: "1rem"
      }}
    >
      <div style={{ gridArea: "topbar" }}>{regions.topbar}</div>
      <div style={{ gridArea: "left" }}>{regions.left}</div>
      <div style={{ gridArea: "center" }}>{regions.center}</div>
      <div style={{ gridArea: "right" }}>{regions.right}</div>
    </div>
  );
}

export function FreeformLayout({ regions }) {
  return (
    <div style={{ position: "relative", minHeight: "95vh" }}>
      {regions.background}
      {regions.center}
      {regions.overlay}
      {regions.floating}
    </div>
  );
}

