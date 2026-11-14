import { useEffect, useSyncExternalStore } from "react";

// Binds one lazy read (lib/lazyResource.js) to a section: it starts when `wanted` first turns true, and again after a
// session boundary reset it to idle while the section is still open.
export default function useLazyResource(resource, wanted) {
  const state = useSyncExternalStore(resource.subscribe, resource.getState, resource.getState);
  useEffect(() => {
    if (wanted && state.status === "idle") void resource.want();
  }, [resource, wanted, state.status]);
  return state;
}
