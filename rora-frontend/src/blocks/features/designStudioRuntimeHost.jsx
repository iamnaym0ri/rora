import { lazy, Suspense } from "react";
import { useVerse } from "../../verseContext.js";
import { isExactDesignStudioDescriptor } from "../../main/utils/channelHubDesignAuthority.js";
// Statically imported ON PURPOSE: it is the fallback for the lazy chunk, so it
// has to be present before that chunk arrives. It lives outside
// `src/designStudio/` and imports nothing from it, so it adds no Studio code to
// the main bundle — see the file's own header.
import DesignStudioBootFrame from "./designStudioBootFrame.jsx";

const LazyDesignStudioRuntime = lazy(() =>
  import("../../designStudio/runtime/DesignStudioRuntime.jsx"));

export default function DesignStudioRuntimeHost({ verseId, descriptor }) {
  const { emitIntent } = useVerse();
  const closeAndRestoreCommandFocus = () => {
    emitIntent({
      type: "CLOSE_OVERLAY",
      from: "DesignStudioRuntime",
    });
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        document.querySelector('[data-role="verse-command-launcher"]')?.focus();
      });
    }
  };
  return (
    <Suspense fallback={<DesignStudioBootFrame />}>
      <LazyDesignStudioRuntime
        verseId={verseId}
        descriptor={descriptor}
        descriptorAuthorized={isExactDesignStudioDescriptor(descriptor, verseId)}
        onClose={closeAndRestoreCommandFocus}
      />
    </Suspense>
  );
}
