import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
const args = process.argv.slice(2);
const changes = ['tap','tapnode','swipe','key','text','launch','longpress','record'].includes(args[0]) || (args[0] === 'web' && args[1] === 'tap');
if (changes) args.push('--as','android-managed PLATFORM-SWEEP android-mvsr2vjw-h79pl');
let raw, failed = false;
try { raw = execFileSync(process.execPath,['C:/Users/Joshua/rora-device-tools/android/phone.mjs',...args],{encoding:'utf8',timeout:45000}); }
catch (error) { raw=error.stdout || JSON.stringify({error:'phone command failed without result'}); failed=true; }
let result; try { result=JSON.parse(raw); } catch { result={error:'unparseable phone result'}; failed=true; }
// Callers only inspect safe controls/counts and type tagged test text. Never pass credentials.
appendFileSync(new URL('phone-actions.jsonl',import.meta.url),JSON.stringify({at:new Date().toISOString(),args,result})+'\n');
process.stdout.write(JSON.stringify(result)+'\n');
if (failed || result.ok===false) process.exitCode=1;
