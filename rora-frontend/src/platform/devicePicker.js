import { nativeSessionBoundary } from './sessionBoundary.js';
import { throwIfAborted } from './attachmentTransfer.js';
import { RoraDevice as Device } from './roraDevice.js';
import { createCaptureRestore, createPendingCapture } from './captureRestore.js';
export const openDeviceSettings = () => Device.openSettings();
export const cleanupNativeCaptures = () => Device.cleanupCaptures();
let capturing = false;
let storage = null;
try { storage = globalThis.localStorage || null; } catch { /* storage unavailable: a capture has no way back */ }
// Where a photo goes back to if Android ends Rora while its camera is open
// (captureRestore.js; NativePlatformBridge adds the listener as the app loads).
export const pendingCapture = createPendingCapture({ storage });
export function acceptsJpeg(accept = '') {
  return !accept || accept.split(',').some(part => /^(?:image\/(?:\*|jpeg)|\.jpe?g)$/i.test(part.trim()));
}
export function pickerFailure(error) {
  if (error?.name === 'AbortError' || /cancel|no image picked/i.test(error?.message || '')) return { state: 'cancelled' };
  if (/denied|permission|not authorized/i.test(error?.message || '')) return { state: 'denied', settings: true, message: 'Camera access is off. Allow it in phone settings, or choose a file.' };
  return { state: 'error', message: 'The photo could not be opened. Try again or choose a file.' };
}
/** `restore` ({ scope, path, state }, optional): where the photo goes back to if Android ends the app meanwhile. */
export async function capturePhoto({ signal, restore = null } = {}) {
  if (capturing) return { state: 'busy', message: 'Finish the open camera first.' };
  capturing = true;
  const generation = nativeSessionBoundary.capture();
  try {
    const { Camera, CameraSource, CameraResultType } = await import('@capacitor/camera');
    const { Filesystem } = await import('@capacitor/filesystem');
    throwIfAborted(signal);
    let permission = await Camera.checkPermissions();
    if (['prompt', 'prompt-with-rationale'].includes(permission.camera)) permission = await Camera.requestPermissions({ permissions: ['camera'] });
    if (permission.camera !== 'granted') return { state: 'denied', settings: true, message: 'Camera access is off. Allow it in phone settings, or choose a file.' };
    throwIfAborted(signal);
    // Only this capture's own record: an older one never claims its photo.
    pendingCapture.clear();
    if (restore) pendingCapture.write({ ...restore, account: nativeSessionBoundary.account() });
    const photo = await Camera.getPhoto({ source: CameraSource.Camera, resultType: CameraResultType.Uri, quality: 85,
      width: 2048, height: 2048, correctOrientation: true, allowEditing: false, saveToGallery: false });
    throwIfAborted(signal);
    if (!nativeSessionBoundary.current(generation)) return { state: 'cancelled' };
    return await readCapture(photo, { Filesystem, signal, generation });
  } catch (error) { return pickerFailure(error); }
  finally { pendingCapture.clear(); await cleanupNativeCaptures().catch(() => {}); capturing = false; }
}
// The camera's JPEG as a File, with the same checks whether it came back to
// this page or, after Android ended the app, to the next one.
async function readCapture(photo, { Filesystem, signal, generation }) {
  const { size } = await Filesystem.stat({ path: photo.path });
  const max = 12 * 1024 * 1024;
  if (!Number.isFinite(size) || size <= 0 || size > max) throw new Error('Invalid capture size');
  // Native camera output is a local, bounded JPEG. Never use base64 or save
  // the capture URI in a draft. Existing per-surface limits still validate File.
  const response = await fetch(photo.webPath, { signal });
  const blob = await response.blob();
  if (!blob.size || blob.size !== size || blob.size > max) throw new Error('Invalid capture');
  throwIfAborted(signal);
  if (!nativeSessionBoundary.current(generation)) return { state: 'cancelled' };
  return { state: 'selected', files: [new File([blob], `photo-${Date.now()}.jpg`, { type: 'image/jpeg' })], permission: 'granted' };
}
export const captureRestore = createCaptureRestore({
  pending: pendingCapture,
  boundary: nativeSessionBoundary,
  cleanup: cleanupNativeCaptures,
  readPhoto: async (photo, generation) => {
    try {
      const { Filesystem } = await import('@capacitor/filesystem');
      return await readCapture(photo, { Filesystem, generation });
    } catch (error) { return pickerFailure(error); }
  },
});
