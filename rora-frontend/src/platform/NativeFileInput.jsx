import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { isNativeIOS, isNativeTrial } from './native.js';
import { acceptsJpeg, capturePhoto, openDeviceSettings } from './devicePicker.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { useDismissLayer } from './useDismissLayer.js';
import useModalFocus from '../main/mobile/useModalFocus.js';

/** Drop-in File input: original validation, upload identities and progress own
 * the File objects. Browser/WebView native document pickers keep URI access in
 * the engine; the app neither copies nor deletes the user's selected original. */
export default function NativeFileInput({ ref: suppliedRef, onChange, onClick, accept = '', multiple, disabled, ...props }) {
  const input = useRef(null);
  const panel = useRef(null);
  const active = useRef(null);
  const bypass = useRef(false);
  const generation = useRef(null);
  const [state, setState] = useState(null);
  const location = useLocation();
  const native = isNativeTrial();
  // iOS answers a file input with its own Photo Library / Take Photo / Choose
  // File menu, so Rora's chooser is not shown there; the selection still goes
  // through deliver() (account boundary, HEIC refusal). Android keeps it.
  const systemChooser = isNativeIOS();
  function close() { active.current?.abort(); active.current = null; generation.current = null; setState(null); }
  useDismissLayer(Boolean(state), close);
  useModalFocus({ active: Boolean(state), containerRef: panel, onEscape: close });
  useEffect(() => {
    if (!native) return undefined;
    const abandon = () => { active.current?.abort(); active.current = null; generation.current = null; setState(null); if (input.current) input.current.value = ''; };
    const unregister = nativeSessionBoundary.register(abandon);
    return () => { unregister(); abandon(); };
  }, [native, location.key]);
  function deliver(files) {
    if (!files?.length || generation.current === null || !nativeSessionBoundary.current(generation.current)) return;
    const selected = multiple ? [...files] : [files[0]];
    if (selected.some(file => /\.(?:heic|heif)$/i.test(file.name) || /image\/hei[cf]/i.test(file.type))) {
      setState({ message: 'Choose JPEG, PNG, WebP or GIF instead of HEIC. The camera option creates a JPEG.' }); return;
    }
    const list = new DataTransfer();
    for (const file of selected) list.items.add(file);
    input.current.files = list.files;
    const node = input.current;
    onChange?.({ target: node, currentTarget: node, preventDefault() {}, stopPropagation() {} });
    close();
  }
  function chooseFiles(photosOnly = false) {
    generation.current = nativeSessionBoundary.capture();
    setState(null);
    input.current.accept = photosOnly ? accept.split(',').filter(part => /^image\/|^video\//.test(part.trim())).join(',') || 'image/*' : accept;
    bypass.current = true;
    input.current.click();
    bypass.current = false;
  }
  async function camera() {
    const controller = new AbortController(); active.current = controller;
    generation.current = nativeSessionBoundary.capture();
    setState({ busy: true, message: 'Opening camera…' });
    const result = await capturePhoto({ signal: controller.signal });
    if (controller.signal.aborted || active.current !== controller) return;
    if (result.state === 'selected') deliver(result.files);
    else if (result.state === 'cancelled') close();
    else setState(result);
  }
  return <>
    <input {...props} type="file" accept={accept} multiple={multiple} disabled={disabled}
      ref={node => { input.current = node; if (typeof suppliedRef === 'function') suppliedRef(node); else if (suppliedRef) suppliedRef.current = node; }}
      onCancel={() => { generation.current = null; }}
      onClick={event => {
        if (!native || bypass.current) { onClick?.(event); return; }
        if (systemChooser) {
          if (disabled) { event.preventDefault(); return; }
          generation.current = nativeSessionBoundary.capture();
          onClick?.(event);
          return;
        }
        event.preventDefault();
        if (!disabled) { generation.current = nativeSessionBoundary.capture(); setState({}); }
      }}
      onChange={event => { if (!native) onChange?.(event); else deliver(event.target.files); }} />
    {state && createPortal(<div className="rora-device-overlay"><section ref={panel} role="dialog" aria-modal="true" aria-label="Choose attachment" className="rora-device-panel">
      <h2>Choose attachment</h2>
      {state.message && <p role="status">{state.message}</p>}
      {!state.busy && !systemChooser && <>
        {acceptsJpeg(accept) && <button type="button" onClick={() => { void camera(); }}>Take photo</button>}
        {/image\/|video\//.test(accept) && <button type="button" onClick={() => chooseFiles(true)}>Choose photos or videos</button>}
        <button type="button" onClick={() => chooseFiles(false)}>Choose files</button>
        {state.settings && <button type="button" onClick={() => { void openDeviceSettings().catch(() => setState({ message: 'Open your phone settings and select Rora to change camera access.' })); }}>Open phone settings</button>}
      </>}
      <button type="button" onClick={close}>Cancel</button>
    </section></div>, document.body)}
  </>;
}
