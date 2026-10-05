import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { transferSnapshot, observeTransfers, finishDeviceTransfer } from './deviceTransfers.js';
import { prepareNativeAttachment } from './nativeFiles.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { useDismissLayer } from './useDismissLayer.js';
import { useSwipeDownToClose } from './useSwipeDownToClose.js';
import useModalFocus from '../main/mobile/useModalFocus.js';

function TransferDialog({ operation }) {
  const panel = useRef(null);
  const file = useRef(null);
  const [state, setState] = useState({ kind: 'loading', bytes: 0 });
  const [attempt, setAttempt] = useState(0);
  const close = () => finishDeviceTransfer();
  useDismissLayer(true, close);
  useModalFocus({ active: true, containerRef: panel, onEscape: close });
  useSwipeDownToClose(panel, close);
  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    let held;
    const unregister = nativeSessionBoundary.register(close);
    const expiry = setTimeout(() => finishDeviceTransfer({ ok: false, reason: "expired" }), 10 * 60 * 1000);
    setState({ kind: 'loading', bytes: 0 });
    prepareNativeAttachment(operation.attachment, { signal: controller.signal,
      onProgress: progress => { if (live) setState({ kind: 'loading', ...progress }); },
    }).then(result => {
      if (!live) { void result.release(); return; }
      held = result; file.current = result;
      setState({ kind: 'ready', filename: result.filename, bytes: result.bytes });
    }).catch(error => { if (live && error.name !== 'AbortError') setState({ kind: 'error', message: error.message }); });
    return () => { clearTimeout(expiry); live = false; controller.abort(); unregister(); file.current = null; void held?.release(); };
  }, [operation, attempt]);
  async function share() {
    setState(prior => ({ ...prior, kind: 'sharing' }));
    try { const result = await file.current.share(); finishDeviceTransfer(result); }
    catch (error) {
      if (/cancel/i.test(error?.message || '') || error?.name === 'AbortError') close();
      else setState({ kind: 'error', message: 'Export could not open. Try again.' });
    }
  }
  return createPortal(<div className="rora-device-overlay"><section ref={panel} className="rora-device-panel" role="dialog" aria-modal="true" aria-label="Export attachment">
    <h2>Export attachment</h2>
    <p role="status">{state.kind === 'loading' ? `Downloading… ${Math.round((state.bytes || 0) / 1024)} KB` : state.message || state.filename}</p>
    {state.kind === 'loading' && <progress max={state.total || undefined} value={state.total ? state.bytes : undefined} />}
    {state.kind === 'ready' && <><p>A copy you export is kept by the destination you choose.</p><button type="button" className="is-primary" onClick={() => { void share(); }}>Share or save a copy</button></>}
    {state.kind === 'error' && <button type="button" className="is-primary" onClick={() => setAttempt(n => n + 1)}>Retry download</button>}
    <button type="button" className="rora-device-cancel" onClick={close}>Cancel</button>
  </section></div>, document.body);
}
export default function NativeTransferHost() {
  const operation = useSyncExternalStore(observeTransfers, transferSnapshot, () => null);
  return operation ? <TransferDialog key={operation.id} operation={operation} /> : null;
}
