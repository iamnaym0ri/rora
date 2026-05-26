export default function SettingsLayout({ header, rail, status, children, footer, contentScrollerRef = null, rootClassName = "" }) {
  return (
    <div className={`main-settings-shell${rootClassName ? ` ${rootClassName}` : ""}`}>
      <header className="main-settings-top">{header}</header>

      <div className="main-settings-body">
        <aside className="main-settings-rail-wrap">{rail}</aside>

        <main className="main-settings-content-shell">
          <div ref={contentScrollerRef} className="main-settings-content-scroller">
            <div className="main-settings-content">{children}</div>
          </div>
        </main>

        {status ? <aside className="main-settings-status-wrap">{status}</aside> : null}
      </div>

      {footer}
    </div>
  );
}
