export default function VerseSettingsLayout({ header, rail, children, footer }) {
  return (
    <div className="main-verse-root-shell">
      <header className="main-verse-root-top">{header}</header>
      <div className="main-verse-root-body">
        <aside className="main-verse-root-rail-wrap">{rail}</aside>
        <main className="main-verse-root-content">{children}</main>
      </div>
      {footer}
    </div>
  );
}
