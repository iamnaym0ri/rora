export default function SettingsLayout({ header, rail, status, children, footer }) {
  return (
    <div className="main-settings-shell">
      <header className="main-settings-top">{header}</header>

      <div className="main-settings-body">
        <aside className="main-settings-rail-wrap">{rail}</aside>

        <main className="main-settings-content">{children}</main>

        {status ? <aside className="main-settings-status-wrap">{status}</aside> : null}
      </div>

      {footer}
    </div>
  );
}
