export default function VerseSettingsLayout({ header, rail, status, children, footer, contentScrollerRef = null, rootRef = null, rootClassName = "" }) {
  return (
    <div ref={rootRef} className={`main-verse-root-shell${rootClassName ? ` ${rootClassName}` : ""}`}>
      <header className="main-verse-root-top">{header}</header>
      <div className="main-verse-root-body">
        <aside className="main-verse-root-rail-wrap">{rail}</aside>
        <main className="main-verse-root-content-shell">
          <div ref={contentScrollerRef} className="main-verse-root-content-scroller">
            <div className="main-verse-root-content">{children}</div>
          </div>
        </main>
        {status ? <aside className="main-settings-status-wrap">{status}</aside> : null}
      </div>
      {footer}
    </div>
  );
}
