import { Capacitor } from '@capacitor/core';
import { RoraDevice } from '../../../../platform/roraDevice.js';

export const CAMERA_OFF_MESSAGE = "Camera access is off for Rora. Turn it on in your phone's Settings, then try again.";
export const MICROPHONE_OFF_MESSAGE = "Microphone access is off for Rora. Turn it on in your phone's Settings, then try again.";
export const CALL_AUDIO_MESSAGE = "Call audio isn't available. Close any other call, then try again.";

export function callCaptureMessage(error, { video = false, audio = true } = {}) {
  if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error?.name)) {
    if (video && audio) return "Camera or microphone access is off for Rora. Turn both on in your phone's Settings, then try again.";
    return video ? CAMERA_OFF_MESSAGE : MICROPHONE_OFF_MESSAGE;
  }
  return video ? "Couldn't start the camera. Close any other app using it, then try again."
    : "Couldn't start the microphone. Close any other app using it, then try again.";
}

// Native preflight uses the same WebView capture gate as LiveKit. It asks for
// microphone before voice admission and both permissions before video admission.
// Nothing is published: every temporary track is stopped, even after departure.
// Browsers ask at SDK capture; they keep their browser-specific permission UI.
export async function ensureCallPermissions({ video = false, audio = true, native = Capacitor.isNativePlatform(),
  mediaDevices = globalThis.navigator?.mediaDevices } = {}) {
  if (!native) return { ok: true };
  let stream;
  try {
    stream = await mediaDevices.getUserMedia({ audio, video });
    return { ok: true };
  } catch (error) {
    return { ok: false, message: callCaptureMessage(error, { audio, video }) };
  } finally {
    for (const track of stream?.getTracks() || []) { try { track.stop(); } catch { /* Release the remaining tracks. */ } }
  }
}

// Capacitor proxies can expose absent native methods as throwing functions.
// Feature-detect plain objects too, and treat UNIMPLEMENTED as an older shell.
async function nativeCall(method, args, platform, device) {
  if (!['android', 'ios'].includes(platform) || typeof device?.[method] !== 'function') return null;
  try { return await device[method](args); }
  catch (error) {
    if (error?.code === 'UNIMPLEMENTED') return null;
    return method === 'setCallAudio' && args.active ? { active: false } : null;
  }
}

// Both native shells use the same signatures; older shells remain a no-op.
export function setCallAudioActive(active, { platform = Capacitor.getPlatform(), device = RoraDevice } = {}) {
  return nativeCall('setCallAudio', { active: Boolean(active) }, platform, device);
}

export function setIncomingRing(active, { platform = Capacitor.getPlatform(), device = RoraDevice, maxMs = 35000 } = {}) {
  const duration = Number.isFinite(maxMs) ? Math.max(1000, Math.min(35000, maxMs)) : 35000;
  return nativeCall('setIncomingRing', { active: Boolean(active), maxMs: duration }, platform, device);
}
