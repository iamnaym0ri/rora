import { Capacitor } from '@capacitor/core';
import { RoraDevice } from '../../../../platform/roraDevice.js';
import { callPermissionActivity, runOwnedCallCapture } from '../../../../platform/callPermissionActivity.js';

export const CAMERA_OFF_MESSAGE = "Camera access is off for Rora. Turn it on in your phone's Settings, then try again.";
export const MICROPHONE_OFF_MESSAGE = "Microphone access is off for Rora. Turn it on in your phone's Settings, then try again.";
export const CALL_AUDIO_MESSAGE = "Call audio isn't available. Close any other call, then try again.";

// Only a device the phone reports as busy is blamed on another app; an interrupted or unknown failure says only what
// happened (owner, 9 Nov 2026: "another app is using the mic", which was inaccurate: the request had been cancelled).
const DEVICE_BUSY = ['NotReadableError', 'TrackStartError'];
const DEVICE_MISSING = ['NotFoundError', 'DevicesNotFoundError', 'OverconstrainedError'];
export function callCaptureMessage(error, { video = false, audio = true } = {}) {
  if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(error?.name)) {
    if (video && audio) return "Camera or microphone access is off for Rora. Turn both on in your phone's Settings, then try again.";
    return video ? CAMERA_OFF_MESSAGE : MICROPHONE_OFF_MESSAGE;
  }
  if (DEVICE_BUSY.includes(error?.name)) {
    return video ? "Couldn't start the camera. Close any other app using it, then try again."
      : "Couldn't start the microphone. Close any other app using it, then try again.";
  }
  if (DEVICE_MISSING.includes(error?.name)) return video ? "No camera is available on this phone." : "No microphone is available on this phone.";
  return video ? "The camera didn't start. Try again." : "The microphone didn't start. Try again.";
}

const ACCESS_OFF = [CAMERA_OFF_MESSAGE, MICROPHONE_OFF_MESSAGE,
  "Camera or microphone access is off for Rora. Turn both on in your phone's Settings, then try again."];
// The call screen offers Rora's Settings page with these (owner, 9 Nov 2026).
export const isCaptureAccessOff = message => ACCESS_OFF.includes(message);

// Native preflight asks for the microphone only, before admission, through the
// same WebView capture gate as LiveKit. It never opens the camera just to ask:
// on the A16 (9 Nov 2026) a preflight camera stopped and reopened at once gave
// LiveKit a track with no frames, so video calls showed a blank feed. Turning
// the camera on is itself the camera's permission request. Nothing is
// published here, and the temporary microphone track is always stopped.
// Browsers ask at SDK capture; they keep their browser-specific permission UI.
export async function ensureCallPermissions({ audio = true, native = Capacitor.isNativePlatform(),
  mediaDevices = globalThis.navigator?.mediaDevices } = {}) {
  if (!native || !audio) return { ok: true };
  try {
    await runCallCapture(async () => {
      const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
      // Permission is the only result: stop preflight tracks before waiting for
      // foreground, including when the user answered after cancellation.
      for (const track of stream?.getTracks() || []) { try { track.stop(); } catch { /* Release remaining tracks. */ } }
    }, { native });
    return { ok: true };
  } catch (error) {
    return { ok: false, message: callCaptureMessage(error) };
  }
}

export function runCallCapture(operation, { native = Capacitor.isNativePlatform() } = {}) {
  if (!native) return operation();
  return runOwnedCallCapture(operation, { release: publication => {
    try { publication?.track?.stop(); } catch { /* Late SDK track belongs to the ended attempt. */ }
  } });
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
  if (active && ['android', 'ios'].includes(platform) && !callPermissionActivity.isActive()) return Promise.resolve({ active: false });
  return nativeCall('setCallAudio', { active: Boolean(active) }, platform, device);
}

// iOS configures its AVAudioSession before capture so changing the category
// cannot invalidate a newly captured microphone. Android's WebView selects its
// route during capture, so the native device preference follows capture there.
export function configureCallAudio(phase, { platform = Capacitor.getPlatform(), device = RoraDevice } = {}) {
  if ((phase === 'before') !== (platform === 'ios')) return Promise.resolve(null);
  return setCallAudioActive(true, { platform, device });
}

export function setIncomingRing(active, { platform = Capacitor.getPlatform(), device = RoraDevice, maxMs = 35000 } = {}) {
  const duration = Number.isFinite(maxMs) ? Math.max(1000, Math.min(35000, maxMs)) : 35000;
  return nativeCall('setIncomingRing', { active: Boolean(active), maxMs: duration }, platform, device);
}
