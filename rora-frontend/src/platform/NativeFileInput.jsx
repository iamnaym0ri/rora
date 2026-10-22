import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { Camera, FolderOpen, Images, Settings, X } from 'lucide-react';
import { isNativeIOS, isNativeTrial } from './native.js';
import { acceptsJpeg, capturePhoto, captureRestore, openDeviceSettings } from './devicePicker.js';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { useDismissLayer } from './useDismissLayer.js';
import { useSwipeDownToClose } from './useSwipeDownToClose.js';
import useModalFocus from '../main/mobile/useModalFocus.js';
import { verseDeviceAppearance } from './verseDeviceAppearance.js';
import './verseDeviceAppearance.css';

/** Drop-in File input: original validation, upload identities and progress own
 * the File objects. Browser/WebView native document pickers keep URI access in
 * the engine; the app neither copies nor deletes the user's selected original.
 * `cameraReturn` ({ scope, place() }, optional): where a photo goes back to if
 * Android ends the app while the camera is open (captureRestore.js); the input
 * with that scope then takes it as a camera return. */
export default function NativeFileInput({ ref: suppliedRef, onChange, onClick, accept = '', multiple, disabled, cameraReturn = null, ...props }) {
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
  const verseAppearance = state ? verseDeviceAppearance(input.current) : undefined;
  function close() { active.current?.abort(); active.current = null; generation.current = null; setState(null); }
  useDismissLayer(Boolean(state), close);
  useModalFocus({ active: Boolean(state), containerRef: panel, onEscape: close });
  useSwipeDownToClose(panel, close, Boolean(state) && !state?.busy);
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
  // What a camera return does, to this page or (below) to the one Android started again.
  function finishCamera(result) {
    if (result.state === 'selected') deliver(result.files);
    else if (result.state === 'cancelled') close();
    else setState(result);
  }
  const returnScope = native ? cameraReturn?.scope || null : null;
  const finishRestored = useRef(null);
  finishRestored.current = result => { generation.current = nativeSessionBoundary.capture(); finishCamera(result); };
  useEffect(() => {
    if (!returnScope) return undefined;
    return captureRestore.take(returnScope, result => finishRestored.current(result));
  }, [returnScope]);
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
    const result = await capturePhoto({ signal: controller.signal, restore: cameraPlace(cameraReturn) });
    if (controller.signal.aborted || active.current !== controller) return;
    finishCamera(result);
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
    {state && createPortal(<div className="rora-device-overlay" data-verse-device={verseAppearance ? 'true' : undefined} style={verseAppearance} onClick={event => { if (event.target === event.currentTarget && !state.busy) close(); }}>
      <section ref={panel} role="dialog" aria-modal="true" aria-label="Choose attachment" className="rora-device-panel">
        <h2>Choose attachment</h2>
        {state.message && <p role="status">{state.message}</p>}
        {!state.busy && !systemChooser && <div className="rora-device-options">
          {acceptsJpeg(accept) && <ChooserOption icon={<Camera size={19} />} label="Take photo" detail="Use the camera" onClick={() => { void camera(); }} />}
          {/image\/|video\//.test(accept) && <ChooserOption icon={<Images size={19} />} label="Choose photos or videos" detail="From your gallery" onClick={() => chooseFiles(true)} />}
          <ChooserOption icon={<FolderOpen size={19} />} label="Choose files" detail="Anything saved on your phone" onClick={() => chooseFiles(false)} />
          {state.settings && <ChooserOption icon={<Settings size={19} />} label="Open phone settings" detail="Allow Rora to use the camera" onClick={() => { void openDeviceSettings().catch(() => setState({ message: 'Open your phone settings and select Rora to change camera access.' })); }} />}
        </div>}
        <button type="button" className="rora-device-cancel" aria-label={verseAppearance ? 'Cancel' : undefined} onClick={close}>{verseAppearance ? <X size={20} aria-hidden="true" /> : 'Cancel'}</button>
      </section>
    </div>, document.body)}
  </>;
}

// The place named as the camera opens, or none (the photo then has no way back, as before).
function cameraPlace(cameraReturn) {
  if (!cameraReturn?.scope) return null;
  try { return { scope: cameraReturn.scope, ...cameraReturn.place?.() }; } catch { return null; }
}

function ChooserOption({ icon, label, detail, onClick }) {
  return <button type="button" className="rora-device-option" onClick={onClick}>
    <span className="rora-device-option-icon" aria-hidden="true">{icon}</span>
    <span className="rora-device-option-copy"><strong>{label}</strong><small>{detail}</small></span>
  </button>;
}
