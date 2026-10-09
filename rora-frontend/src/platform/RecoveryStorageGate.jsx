import { useEffect, useState } from 'react';
import LoadingState from '../components/LoadingState.jsx';
import { recoveryReady } from './browserRecovery.js';
import { isNativeTrial } from './native.js';

// Hydrate before Auth's first boundary and before draft/journal readers mount.
// Failure still opens the app; existing send-error handling keeps the draft.
export default function RecoveryStorageGate({ children }) {
  const [ready, setReady] = useState(!isNativeTrial());
  useEffect(() => {
    let current = true;
    void recoveryReady.then(() => { if (current) setReady(true); });
    return () => { current = false; };
  }, []);
  return ready ? children : <LoadingState fullScreen label="Opening Rora" />;
}
