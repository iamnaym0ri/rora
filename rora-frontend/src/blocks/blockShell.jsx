export default function BlockShell({
  title,
  chrome = "card",
  join = "none",
  pad = "md",
  className = "",
  actions,
  children,
}) {
  if (chrome === "none") return <>{children}</>;

  const padClass =
    pad === "none" ? "pad-none" :
    pad === "sm" ? "pad-sm" :
    pad === "lg" ? "pad-lg" :
    "pad-md";

  return (
    <section
      className={[
        "v-block",
        `chrome-${chrome}`,
        `join-${join}`,
        className,
      ].join(" ")}
    >
      {(title || actions) && (
        <header className="v-block-h">
          {title && <div className="v-block-title">{title}</div>}
          {actions && <div className="v-block-actions">{actions}</div>}
        </header>
      )}

      <div className={["v-block-b", padClass].join(" ")}>
        {children}
      </div>
    </section>
  );
}
