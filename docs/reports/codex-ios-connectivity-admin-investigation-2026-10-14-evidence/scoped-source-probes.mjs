// Isolated exact-source probes. No server imports, credentials or network calls.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const root = process.argv[2];
const { classifyAuthFailure, clearsAccountScope } = await import(pathToFileURL(`${root}/rora-frontend/src/main/contracts/accountState.js`));
const { classifyServiceError } = await import(pathToFileURL(`${root}/rora-frontend/src/api/serviceError.js`));
const input = {response:{status:503,data:{code:'database_unavailable',dependency:'supabase_database'}},config:{method:'get'}};
const auth = classifyAuthFailure(input);
assert.equal(auth.status, 'backend_unavailable');
assert.equal(clearsAccountScope(auth.status), false);
assert.equal(classifyServiceError(input, {online:true}).code, 'database_unavailable');
const screen = fs.readFileSync(`${root}/rora-frontend/src/components/AccountStateScreen.jsx`, 'utf8');
const copyFunction = screen.slice(screen.indexOf('function connectionCopy('),screen.indexOf('\nexport default function'));
const getCopy = vm.runInNewContext(`${copyFunction}; connectionCopy`, {WifiOff:'WifiOff',ServerCrash:'ServerCrash',Unplug:'Unplug'});
const onlineCopy = getCopy(true, auth.code);
const offlineCopy = getCopy(false, auth.code);
assert.equal(onlineCopy.title, 'Can’t connect to Rora');
assert.equal(offlineCopy.title, 'No internet connection');

const router = fs.readFileSync(`${root}/backend-logic/moderationArch/privilege/privilegeRouter.js`, 'utf8');
const marker = 'router.post("/auth/login", csrfCheck, async (req, res) => {';
assert.ok(router.includes(marker));
const source = router.split(marker)[1].split('\n});')[0];
const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
const route = new AsyncFunction('req','res','authService','auditService','PRIV_AUDIT_ACTIONS','PRIV_AUDIT_TARGETS',source);
const adminCases = [];
for (const injected of [{name:'dependency exception without HTTP status',error:new Error('isolated dependency unavailable')},{name:'explicit dependency 503',error:Object.assign(new Error('isolated unavailable'),{status:503})},{name:'explicit invalid credentials 401',error:Object.assign(new Error('isolated rejected'),{status:401})}]) {
  const actual = {};
  const res={status(status){actual.status=status;return this},json(body){actual.body=body;return this}};
  await route({body:{username:'isolated-fixture',password:'never-sent-fixture',totpCode:'000000'},ip:'127.0.0.1',get(){return 'isolated-test'}},res,{async authenticate(){throw injected.error}}, {},{},{});
  assert.equal(actual.status,injected.error.status||401);
  assert.equal(actual.body.error,'Invalid credentials');
  adminCases.push({name:injected.name,...actual});
}
process.stdout.write(JSON.stringify({atUtc:new Date().toISOString(),source:root,scope:'isolated source behavior; not production admin diagnosis',auth,clearsAccountScope:clearsAccountScope(auth.status),onlineCopy,offlineCopy,adminCases},null,2)+'\n');
