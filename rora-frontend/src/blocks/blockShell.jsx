export default function BlockShell({
  chrome = "card",
  join = "none",
  pad = "md",
  className = "",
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
      <div className={["v-block-b", padClass].join(" ")}>
        {children}
      </div>
    </section>
  );
}
