import { registerPlugin } from '@capacitor/core';
import { nativeSessionBoundary } from './sessionBoundary.js';
import { throwIfAborted } from './attachmentTransfer.js';

const Device = registerPlugin('RoraDevice');
export const openDeviceSettings = () => Device.openSettings();
export const cleanupNativeCaptures = () => Device.cleanupCaptures();
let capturing = false;
export function acceptsJpeg(accept = '') {
  return !accept || accept.split(',').some(part => /^(?:image\/(?:\*|jpeg)|\.jpe?g)$/i.test(part.trim()));
}
export function pickerFailure(error) {
  if (error?.name === 'AbortError' || /cancel|no image picked/i.test(error?.message || '')) return { state: 'cancelled' };
  if (/denied|permission|not authorized/i.test(error?.message || '')) return { state: 'denied', settings: true, message: 'Camera access is off. Allow it in phone settings, or choose a file.' };
  return { state: 'error', message: 'The photo could not be opened. Try again or choose a file.' };
}
export async function capturePhoto({ signal } = {}) {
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
    const photo = await Camera.getPhoto({ source: CameraSource.Camera, resultType: CameraResultType.Uri, quality: 85,
      width: 2048, height: 2048, correctOrientation: true, allowEditing: false, saveToGallery: false });
    throwIfAborted(signal);
    if (!nativeSessionBoundary.current(generation)) return { state: 'cancelled' };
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
  } catch (error) { return pickerFailure(error); }
  finally { await cleanupNativeCaptures().catch(() => {}); capturing = false; }
}
