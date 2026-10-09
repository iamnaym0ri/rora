import { execFileSync } from 'node:child_process';
import { writeFileSync, existsSync } from 'node:fs';
const file = process.argv[2];
if (!file || existsSync(file)) throw new Error('Supply a new evidence path');
const adb = (...args) => execFileSync('C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', ['-s', 'R5GL54K932P', ...args], { encoding: 'utf8', timeout: 10000, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const out = { atUtc: new Date().toISOString() };
const raw = adb('shell', "dumpsys notification --noredact | grep -E -A 65 'NotificationRecord\\(.*pkg=com.rorasocial.app' || true");
out.records = raw.split(/\n(?=\s*NotificationRecord\()/).filter((block) => /NotificationRecord\(.*pkg=com\.rorasocial\.app/.test(block)).map((block) => ({
  key: /key=([^\s:]+)/.exec(block.split('\n')[0])?.[1] || null,
  channel: /channel=([^\s)]+)/.exec(block)?.[1] || null,
  when: /\bwhen=(\d{10,13})/.exec(block)?.[1] || null,
  roraExtras: Object.fromEntries(['e', 'a', 'n', 'quiet'].map((key) => {
    const value = new RegExp(`rora\\.${key}=([^\\n]*)`).exec(block)?.[1]?.trim();
    // Retain numbers/booleans only; never copy names, message text or other extras.
    const safe = value && /^(?:(?:String|Boolean|Integer|Long) \()?([0-9]+|true|false)\)?$/.exec(value)?.[1];
    return [key, safe || null];
  })),
  importance: /\bmImportance=(\d+)/.exec(block)?.[1] || null,
  intercept: /\bmIntercept=(true|false)/.exec(block)?.[1] || null
}));
out.topActivity = /topResumedActivity=ActivityRecord\{\S+ \S+ (\S+)/.exec(adb('shell', 'dumpsys', 'activity', 'activities'))?.[1] || null;
const t0 = Date.now(); out.deviceEpochSeconds = Number(adb('shell', 'date', '+%s')); out.clockRequestStartUtc = new Date(t0).toISOString(); out.clockResponseUtc = new Date().toISOString(); out.deviceClockResolutionMs = 1000;
out.inspectionOnly = true;
writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
process.stdout.write(JSON.stringify(out) + '\n');
