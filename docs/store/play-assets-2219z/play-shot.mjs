/**
 * Play phone screenshots from the A16 at 1080×1920, app content only, 24-bit PNG without alpha.
 *
 *   node play-shot.mjs begin                      # display 1080×2155 (1920 + status bar 100 + navigation bar 135)
 *   node play-shot.mjs shot <out.png>             # capture, crop both system bars, drop alpha
 *   node play-shot.mjs end                        # display size back to the panel's own (wm size reset)
 *
 * Why the crop instead of demo mode: Samsung One UI ignores AOSP demo mode (dry run 24 Nov 2026 on the A16, Android 17:
 * with sysui_demo_allowed=1 and sysui_tuner_demo_on=1 the clock stayed real and notification icons stayed), so a clean
 * status bar can't be staged; the shots show the app alone. Bar heights from `dumpsys window` insets on the A16:
 * statusBars [0,0][1080,100], navigationBars bottom 135.
 *
 * Env: ADB (default the SDK's adb.exe), SERIAL (default R5GL54K932P), SHARP (path to sharp).
 */
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";

const ADB = process.env.ADB || "C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe";
const SERIAL = process.env.SERIAL || "R5GL54K932P";
const STATUS = 100;
const NAV = 135;
const W = 1080;
const H = 1920;
const adb = (...args) => execFileSync(ADB, ["-s", SERIAL, ...args], { maxBuffer: 64 << 20 });

const [command, out] = process.argv.slice(2);
if (command === "begin") {
  adb("shell", "wm", "size", `${W}x${H + STATUS + NAV}`);
  console.log(adb("shell", "wm", "size").toString().trim());
} else if (command === "end") {
  adb("shell", "wm", "size", "reset");
  console.log(adb("shell", "wm", "size").toString().trim());
} else if (command === "shot" && out) {
  const sharp = createRequire(import.meta.url)(process.env.SHARP || "C:/rw/main-b4/backend-logic/node_modules/sharp");
  const raw = adb("exec-out", "screencap", "-p");
  const meta = await sharp(raw).metadata();
  if (meta.width !== W || meta.height !== H + STATUS + NAV) throw new Error(`capture is ${meta.width}x${meta.height}; run begin first`);
  await sharp(raw).extract({ left: 0, top: STATUS, width: W, height: H }).removeAlpha().png({ compressionLevel: 9 }).toFile(out);
  const done = await sharp(out).metadata();
  console.log(JSON.stringify({ out, width: done.width, height: done.height, channels: done.channels, hasAlpha: done.hasAlpha }));
} else {
  console.error("usage: node play-shot.mjs begin | shot <out.png> | end");
  process.exit(2);
}
