// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// PHASE 10B-A3 Task 2 — block-mode seal.
// Owner: shared core
// Policy: Pure presentational chrome. Now stamps `data-block-mode` on
//   every shell so CSS selectors and DOM inspection can tell predefined
//   blocks from self-verse blocks at a glance, and so adaptive styling
//   has a deterministic root attribute to read.

import { useVerseBlockMode } from "../verseContext.js";

export default function BlockShell({
  chrome = "card",
  join = "none",
  pad = "md",
  className = "",
  blockMode: blockModeProp,
  children,
}) {
  const ctxBlockMode = useVerseBlockMode();
  const blockMode = blockModeProp || ctxBlockMode;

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
      data-block-mode={blockMode}
    >
      <div className={["v-block-b", padClass].join(" ")}>
        {children}
      </div>
    </section>
  );
}
