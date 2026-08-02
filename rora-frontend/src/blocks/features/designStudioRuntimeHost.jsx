import { lazy, Suspense } from "react";
import { useVerse } from "../../verseContext.js";
import { isExactDesignStudioDescriptor } from "../../main/utils/channelHubDesignAuthority.js";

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
    <Suspense fallback={<div role="status">Loading Design Studio…</div>}>
      <LazyDesignStudioRuntime
        verseId={verseId}
        descriptor={descriptor}
        descriptorAuthorized={isExactDesignStudioDescriptor(descriptor, verseId)}
        onClose={closeAndRestoreCommandFocus}
      />
    </Suspense>
  );
}
