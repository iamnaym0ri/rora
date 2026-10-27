// Isolated CP02 origin only; input is native, never DOM mutation.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
const base = new URL('.', import.meta.url);
const phone = 'C:/rw/main-b4/docs/reports/verse-batch6/stage2/android/cp00-parity-evidence/fixture-phone.mjs';
const holder = 'android-managed VERSE-B6S2 android-mvoujt7s-vvmjw-a2';
function run(args) {
  const result = JSON.parse(execFileSync(process.execPath, [phone, ...args], { encoding: 'utf8' }));
  appendFileSync(new URL('a16-actions.jsonl', base), JSON.stringify({ args, ...result }) + '\n');
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result;
}
const current = run(['web', 'eval', `({origin:location.origin,fixture:!!window.__CP02_FIXTURE__,heading:document.querySelector('.cp-task-heading')?.innerText,focused:document.activeElement?.getAttribute('aria-label'),requests:window.__CP02_FIXTURE__?.requests.length,blocked:window.__CP02_FIXTURE__?.blocked})`]);
if (current.value.origin !== 'https://b6-reader-fixture.local' || !current.value.fixture) throw new Error('Refuse: not isolated CP02');
const [kind, ...args] = process.argv.slice(2);
let result;
if (kind === 'tap') result = run(['web','tap',args.join(' '),'--as',holder]);
else if (kind === 'read') result = run(['web','eval',args.join(' ')]);
else if (kind === 'shot') result = run(['shot',new URL(`${args[0]}.png`,base).pathname.replace(/^\//,'')]);
else if (['text','key','swipe','tapnode'].includes(kind)) result = run([kind,...args,'--as',holder]);
else throw new Error('Unknown step');
process.stdout.write(JSON.stringify(result));
