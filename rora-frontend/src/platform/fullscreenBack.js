/**
 * Fullscreen is above Rora's conversation/sheet/history layers. Consume Back
 * until its asynchronous exit finishes; rapid presses must not close a layer
 * underneath it. A failed exit stays actionable through the native control.
 */
export function createFullscreenBackDismiss(doc, onError = () => {}) {
  let exiting = false;
  return () => {
    if (exiting) return true;
    if (!doc?.fullscreenElement) return false;
    exiting = true;
    try {
      Promise.resolve(doc.exitFullscreen()).then(
        () => { exiting = false; },
        () => { exiting = false; onError(); },
      );
    } catch {
      exiting = false;
      onError();
    }
    return true;
  };
}
