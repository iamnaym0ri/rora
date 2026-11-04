import { useCallback, useEffect, useRef } from 'react';
import { nativeSessionBoundary } from '../../platform/sessionBoundary.js';

// A late share resolver must not open a sheet or write setup progress for a
// departed Verse, account, or mount. This guards the continuation, not authority.
export default function useRecipeShareGuard(scope) {
  const owner = useRef(null);
  const session = nativeSessionBoundary.capture();
  if (owner.current?.scope !== scope || owner.current?.session !== session) owner.current = { scope, active: true, session };
  useEffect(() => {
    const current = owner.current;
    current.active = true;
    return () => { current.active = false; };
  }, [scope, session]);
  const rendered = owner.current;
  return useCallback(() => {
    const started = rendered;
    return () => owner.current === started && started.active && nativeSessionBoundary.current(started.session);
  }, [rendered]);
}
