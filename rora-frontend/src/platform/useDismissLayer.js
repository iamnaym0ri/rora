import { useEffect, useRef } from "react";
import { registerNativeDismiss } from "./backStack.js";

/**
 * Put an open overlay on the native back stack for as long as it is open.
 *
 * `onDismiss` is read through a ref, so a handler that is recreated on every
 * render does not re-register the layer (which would move it above layers
 * that opened later). The layer registers exactly once per open → close.
 *
 * Works everywhere: on the web the stack is simply never drained, so this is
 * a no-op with no listeners of its own. Nothing here decides whether a layer
 * MAY close — `onDismiss` is the overlay's own close request, which is free to
 * refuse (a non-dismissible sheet passes a no-op).
 */
export function useDismissLayer(open, onDismiss) {
  const handlerRef = useRef(onDismiss);
  handlerRef.current = onDismiss;
  useEffect(() => {
    if (!open) return undefined;
    return registerNativeDismiss(() => { handlerRef.current?.(); });
  }, [open]);
}

export default useDismissLayer;
