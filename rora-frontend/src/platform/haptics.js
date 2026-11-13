import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle } from "@capacitor/haptics";

// Release 2.2.18 (owner item 17: "if I get a notification while in the verse, vibrate phone once"). One short
// tap of the phone's haptics for a notice that arrives while Rora is open: the platform's own impact feedback in the
// app (Android's vibrator, iOS's Taptic Engine), the browser's vibrate where it has one. Several notices arriving
// together still tap once.
const QUIET_MS = 1500;
let lastAt = 0;

export function noticeHaptic(now = Date.now()) {
  if (now - lastAt < QUIET_MS) return false;
  lastAt = now;
  try {
    if (Capacitor.isNativePlatform()) {
      void Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
      return true;
    }
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(25);
      return true;
    }
  } catch {
    /* no haptics here: the notice still shows */
  }
  return false;
}
