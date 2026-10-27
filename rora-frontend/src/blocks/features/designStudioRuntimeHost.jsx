import { lazy, Suspense, useCallback, useMemo } from "react";
import { useVerse } from "../../verseContext.js";
import { isExactDesignStudioDescriptor } from "../../main/utils/channelHubDesignAuthority.js";
import { createDesignStudioApplyConvergence } from "../../main/utils/designStudioApplyConvergence.mjs";
// Statically imported ON PURPOSE: it is the fallback for the lazy chunk, so it
// has to be present before that chunk arrives. It lives outside
// `src/designStudio/` and imports nothing from it, so it adds no Studio code to
// the main bundle — see the file's own header.
import DesignStudioBootFrame from "./designStudioBootFrame.jsx";

const LazyDesignStudioRuntime = lazy(() =>
  import("../../designStudio/runtime/DesignStudioRuntime.jsx"));

export default function DesignStudioRuntimeHost({ verseId, descriptor, verseName, closeRequestRef, onClose }) {
  const { emitIntent } = useVerse();
  const closeAndRestoreCommandFocus = useCallback(() => {
    if (onClose) { onClose(); return; }
    emitIntent({
      type: "CLOSE_OVERLAY",
      from: "DesignStudioRuntime",
    });
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        document.querySelector('[data-role="verse-command-launcher"]')?.focus();
      });
    }
  }, [emitIntent, onClose]);
  // One shared production boundary for every eligible recipe. A successful
  // Apply closes the transient Studio and reloads this exact URL once, which
  // makes the Verse re-bootstrap from canonical Config Core truth without
  // reconstructing any recipe state in the browser. Rejections never reach
  // this callback, and the closure suppresses a duplicate success/replay.
  const applyConvergence = useMemo(() => createDesignStudioApplyConvergence({
    close: closeAndRestoreCommandFocus,
    refresh: () => {
      if (typeof window !== "undefined") window.location.reload();
    },
  }), [closeAndRestoreCommandFocus]); // One convergence lifetime per mounted Studio session.
  return (
    <Suspense fallback={<DesignStudioBootFrame />}>
      <LazyDesignStudioRuntime
        verseId={verseId}
        verseName={verseName}
        descriptor={descriptor}
        descriptorAuthorized={isExactDesignStudioDescriptor(descriptor, verseId)}
        onClose={closeAndRestoreCommandFocus}
        closeRequestRef={closeRequestRef}
        onAppliedSuccess={applyConvergence.handle}
      />
    </Suspense>
  );
}
