// Labelled local device evidence. Raw captures stay in ignored output; publish
// only the sanitized receipt/report, never members' screen contents.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const execution = 'android-mvaq0mlq-11u5e';
const holder = `android-managed MAIN-B4 ${execution}`;
const directory = path.join(root, 'rora-frontend/output/playwright/main-batch4-device', execution);
const [step, ...args] = process.argv.slice(2);
if (!/^[a-z0-9-]+$/.test(step || '') || !args.length) throw Error('step command arguments required');
fs.mkdirSync(directory, { recursive: true });
if (args[0] === 'shot') args[1] = path.join(directory, args[1]);
let raw;
try { raw = execFileSync(process.execPath, ['C:/Users/Joshua/rora-device-tools/android/phone.mjs', ...args, '--as', holder], { encoding: 'utf8', timeout: 45000 }); }
catch (error) {
  raw = error.stdout || JSON.stringify({ ok: false, error: String(error.message) });
  process.exitCode = 1;
}
fs.writeFileSync(path.join(directory, `${step}.json`), raw);
process.stdout.write(raw);
