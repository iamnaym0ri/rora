import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../useAuth.js';
import { isNativeTrial } from './native.js';
import { startPushProof } from './pushProof.js';
export default function NativeTrialControls() {
  const auth = useAuth();
  const cleanup = useRef(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => () => { void cleanup.current?.(); }, [auth.user?.id]);
  if (import.meta.env.VITE_MOBILE_PUSH_PROOF !== '1' || !isNativeTrial() || !auth.user?.id) return null;
  return <details style={{ position: 'fixed', bottom: 'env(safe-area-inset-bottom, 8px)', left: 8, zIndex: 10000, background: '#182026', color: '#fff', padding: 8, maxWidth: 280 }}>
    <summary>Trial notification check</summary>
    <button disabled={busy} onClick={async () => {
      setBusy(true);
      try {
        cleanup.current = await startPushProof(setMessage);
      } catch (error) { setMessage(error.message || 'Notification check could not start.'); }
      finally { setBusy(false); }
    }}>Enable one test notification</button>
    <button onClick={() => { void cleanup.current?.(); setMessage('Test registration removed.'); }}>Stop test</button>
    <p role="status">{message}</p>
  </details>;
}
