// Read-only ordinary-app observations and native navigation. No real writes.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
const base = new URL('.', import.meta.url);
const phone = 'C:/Users/Joshua/rora-device-tools/android/phone.mjs';
const holder = 'android-managed VERSE-B6S2 android-mvoujt7s-vvmjw-a2';
function run(args) {
  const result = JSON.parse(execFileSync(process.execPath, [phone, ...args], { encoding: 'utf8' }));
  appendFileSync(new URL('ordinary-actions.jsonl', base), JSON.stringify({ args, ...result }) + '\n');
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result;
}
const current = run(['web', 'eval', `({origin:location.origin,path:location.pathname,fixture:!!window.__CP02_FIXTURE__,focused:document.activeElement?.tagName})`]);
if (current.value.origin !== 'https://localhost' || current.value.fixture) throw new Error('Refuse: not ordinary app');
const [kind, ...args] = process.argv.slice(2);
let result;
if (kind === 'tap') result = run(['web','tap',args.join(' '),'--as',holder]);
else if (kind === 'read') result = run(['web','eval',args.join(' ')]);
else if (kind === 'shot') result = run(['shot',new URL(`ordinary-${args[0]}.png`,base).pathname.replace(/^\//,'')]);
else if (['key','swipe'].includes(kind)) result = run([kind,...args,'--as',holder]);
else throw new Error('Unknown or non-read-only step');
process.stdout.write(JSON.stringify(result));
