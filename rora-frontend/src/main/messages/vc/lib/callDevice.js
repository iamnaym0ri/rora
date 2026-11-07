import { Capacitor } from '@capacitor/core';
import { RoraDevice } from '../../../../platform/roraDevice.js';

export const CAMERA_OFF_MESSAGE = "Camera access is off for Rora. Turn it on in your phone's Settings, then try again.";

// The installed app asks for the camera itself before a call turns it on
// (owner, 6 Nov: a video call showed nothing and never asked). A denied
// permission is said plainly instead of failing silently in the WebView.
// The website keeps the browser's own prompt.
export async function ensureCallCamera({ native = Capacitor.isNativePlatform(), load = () => import('@capacitor/camera') } = {}) {
  if (!native) return 'granted';
  try {
    const { Camera } = await load();
    const allowed = value => value === 'granted' || value === 'limited';
    let { camera } = await Camera.checkPermissions();
    if (allowed(camera)) return 'granted';
    ({ camera } = await Camera.requestPermissions({ permissions: ['camera'] }));
    return allowed(camera) ? 'granted' : 'denied';
  } catch {
    return 'unknown';
  }
}

// Android: the other person is heard on the loudspeaker while a call is
// connected (RoraDevicePlugin.setCallAudio). Elsewhere nothing changes.
export function setCallAudioActive(active, { platform = Capacitor.getPlatform(), device = RoraDevice } = {}) {
  if (platform !== 'android') return Promise.resolve(null);
  return Promise.resolve().then(() => device.setCallAudio({ active: Boolean(active) })).catch(() => null);
}

// Android: the phone rings and vibrates for an incoming call while its island
// is up (RoraDevicePlugin.setIncomingRing, by the phone's own ringer mode).
// Swiping the island away or joining silences it.
export function setIncomingRing(active, { platform = Capacitor.getPlatform(), device = RoraDevice, maxMs = 35000 } = {}) {
  if (platform !== 'android') return Promise.resolve(null);
  return Promise.resolve().then(() => device.setIncomingRing({ active: Boolean(active), maxMs })).catch(() => null);
}
