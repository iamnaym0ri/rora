// node shot.mjs <name> : raw A16 screenshot to C:/rw/tmp-scripts/oa/raw/<UTC>-<name>.png + current focus (never committed raw)
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
const ADB = 'C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe';
const S = ['-s', 'R5GL54K932P'];
mkdirSync('C:/rw/tmp-scripts/oa/raw', { recursive: true });
const t = new Date().toISOString();
const file = `C:/rw/tmp-scripts/oa/raw/${t.slice(11, 19).replaceAll(':', '')}-${process.argv[2] || 'shot'}.png`;
writeFileSync(file, execFileSync(ADB, [...S, 'exec-out', 'screencap', '-p'], { maxBuffer: 64 << 20 }));
const focus = (execFileSync(ADB, [...S, 'shell', 'dumpsys', 'window'], { encoding: 'utf8' }).split('\n').find((l) => l.includes('mCurrentFocus')) || '').trim();
console.log(JSON.stringify({ t, file, focus }));
