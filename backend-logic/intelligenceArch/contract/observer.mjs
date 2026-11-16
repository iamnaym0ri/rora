// Intelligence Core: an optional observer for one caller's invocations.
//
// Release 2.2.19g (brief B3): Verse assembly shows "Rora is trying it again" when the Core repeats a provably
// unbilled attempt. The Core cannot know about assemblies, so a caller wraps its work in an observer and the
// executor reports retries to whichever observer is current. No observer, no effect; an observer that throws is
// ignored, because a progress notice must never cost the call it describes.
import { AsyncLocalStorage } from "node:async_hooks";

const current = new AsyncLocalStorage();

/** Run `fn` with `observer` ({ onRetry({ workload, callRole, attemptIndex }) }) current for every call inside it. */
export function withInvocationObserver(observer, fn) {
  return current.run(observer || null, fn);
}

/** Tell the current observer, if any, that an attempt is about to be repeated. Never throws. */
export function noteRetry(event) {
  try {
    current.getStore()?.onRetry?.(event);
  } catch {
    // A notice is a courtesy; the retry goes ahead regardless.
  }
}
