import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");
const identity = read("backend-logic/verseArch/selfVerse/selfVerseIdentity.js");
const identityModel = read("backend-logic/roraArch/models/identityModel.js");
const verseService = read("backend-logic/verseArch/verseService.js");
const inbox = read("backend-logic/roraArch/services/inboxService.js");
const hub = read("backend-logic/roraArch/services/verseHubService.js");
const hubModel = read("backend-logic/roraArch/models/verseHubModel.js");
const cockpit = read("backend-logic/roraArch/contracts/subaccountCockpit.js");
const reader = read("backend-logic/verseArch/recipes/readerRuntimeService.js");
const audit = read("scripts/audits/selfVerseIdentityInvariantProbe.mjs");

let passed = 0;
function check(name, fn) {
  fn(); passed += 1; process.stdout.write(`  ✓ ${name}\n`);
}

check("the canonical create/reactivate path is one transactional RPC", () => {
  const start = identity.indexOf("export async function createSelfVerseIdentity");
  const end = identity.indexOf("/**", start + 20);
  const source = identity.slice(start, end);
  assert.match(source, /ensure_self_verse_identity_v1/);
  assert.doesNotMatch(source, /\.from\("verse_sub_accounts"\)|\.from\("verse_memberships"\)/);
  assert.match(identityModel, /return createSelfVerseIdentity/);
});

check("owner creation, direct join and inbox invite converge on subAccCreation", () => {
  assert.match(verseService, /subAccCreation\(user, template_key, newVerse\.verse_id, "owner"\)/);
  assert.match(verseService, /subAccCreation\(user, verse\.template_key, verse\.verse_id, "member"\)/);
  assert.match(inbox, /identityMod\.subAccCreation\(user, verse\.template_key, verseId, "member"\)/);
  assert.match(hub, /identityModel\.subAccCreation\(user, verseType, verseId, "member"\)/);
});

check("leave and Cockpit lifecycle paths use the same atomic authorities", () => {
  assert.match(hub, /deactivateSelfVerseIdentity\(userId, scopedVerseId, reason\)/);
  assert.match(hubModel, /deactivate_self_verse_identity_v1/);
  assert.match(cockpit, /deactivate_self_verse_identity_v1/);
  assert.match(cockpit, /ensure_self_verse_identity_v1/);
  assert.match(cockpit, /VERSE_OWNER_CANNOT_LEAVE/);
});

check("Reader authority fails closed and performs no read-time identity repair", () => {
  const start = reader.indexOf("export async function resolveReaderRuntimeAuthority");
  const end = reader.indexOf("function projectCuratorLinks", start);
  const source = reader.slice(start, end);
  assert.match(source, /READER_IDENTITY_UNAVAILABLE/);
  assert.doesNotMatch(source, /subAccCreation|ensure_self_verse_identity|\.insert\(|\.upsert\(/);
});

check("operator audit is dry-run by default and mutation is explicit", () => {
  assert.match(audit, /process\.argv\.includes\("--apply"\)/);
  assert.match(audit, /mode: apply \? "apply" : "dry-run"/);
  assert.match(audit, /if \(apply && identityInvariant\.mismatches\.length > 0\)/);
  assert.match(audit, /ensure_self_verse_identity_v1/);
});

process.stdout.write(`Self Verse identity lifecycle contract — ${passed}/${passed} passed\n`);
