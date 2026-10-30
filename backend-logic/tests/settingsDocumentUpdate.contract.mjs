/**
 * Settings document writes (no DB).
 *
 * `rora_main_settings.settings` is one jsonb document that many services edit
 * a part of. They used to read it, change their part and write the whole
 * document back blind, so a save landing in between was silently undone (a
 * finished tutorial reset, a switched-off email digest switched back on).
 * Every writer now goes through `settingsModel.updateSettingsDocument`
 * (contracts/settingsDocumentUpdate.js): optimistic, re-applied on conflict.
 *
 * Run: node tests/settingsDocumentUpdate.contract.mjs   (npm run test:settings-writes)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { createSettingsDocumentUpdater } from "../roraArch/contracts/settingsDocumentUpdate.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");

const results = [];
function check(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (error) {
    results.push({ name, ok: false, message: error.message });
  }
}

function fakeSettingsStore(initial = {}) {
  const store = { doc: JSON.parse(JSON.stringify(initial)), version: 1, saves: 0 };
  return {
    store,
    read: async () => ({ settings: JSON.parse(JSON.stringify(store.doc)), updatedAt: `v${store.version}` }),
    save: async (_userId, settings, expected) => {
      if (expected !== `v${store.version}`) {
        throw Object.assign(new Error("settings_changed_reload"), { code: "40001" });
      }
      store.doc = JSON.parse(JSON.stringify(settings));
      store.version += 1;
      store.saves += 1;
      return { settings: store.doc, updatedAt: `v${store.version}` };
    },
  };
}

const asyncResults = [];
function checkAsync(name, fn) {
  asyncResults.push(fn().then(
    () => results.push({ name, ok: true }),
    (error) => results.push({ name, ok: false, message: error.message }),
  ));
}

checkAsync("a save that lands between another writer's read and write survives it", async () => {
  const fake = fakeSettingsStore({ notifications: { emailDigest: { enabled: true } } });
  const update = createSettingsDocumentUpdater(fake);
  // The digest runner has read the document and is busy sending an email…
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let digestPasses = 0;
  const digest = update(1, async (current) => {
    digestPasses += 1;
    if (digestPasses === 1) await gate;
    return { ...current, notifications: { ...current.notifications, emailDigest: { ...current.notifications.emailDigest, lastSentAt: "T" } } };
  });
  // …while the person finishes the tour in another request.
  await update(1, (current) => ({ ...current, onboarding: { tutorial: { status: "completed" } } }));
  release();
  await digest;
  assert.equal(fake.store.doc.onboarding?.tutorial?.status, "completed", "the finished tour was written over");
  assert.equal(fake.store.doc.notifications.emailDigest.lastSentAt, "T", "the digest marker was lost");
  assert.equal(digestPasses, 2, "the stale write must be refused and re-applied to the fresh document");
});

checkAsync("a mutation that changes nothing writes nothing", async () => {
  const fake = fakeSettingsStore({ a: 1 });
  const update = createSettingsDocumentUpdater(fake);
  await update(1, () => null);
  assert.equal(fake.store.saves, 0);
});

checkAsync("a conflict that never clears gives up with the conflict, other errors are not retried", async () => {
  let reads = 0;
  const always = createSettingsDocumentUpdater({
    read: async () => { reads += 1; return { settings: {}, updatedAt: "x" }; },
    save: async () => { throw Object.assign(new Error("stale"), { code: "40001" }); },
  });
  await assert.rejects(always(1, (d) => ({ ...d, b: 1 })), (error) => error.code === "40001");
  assert.equal(reads, 3, "three attempts, then the conflict surfaces");
  let tries = 0;
  const broken = createSettingsDocumentUpdater({
    read: async () => { tries += 1; return { settings: {}, updatedAt: "x" }; },
    save: async () => { throw Object.assign(new Error("boom"), { code: "XX000" }); },
  });
  await assert.rejects(broken(1, (d) => ({ ...d, b: 1 })), /boom/);
  assert.equal(tries, 1);
});

check("no settings writer overwrites the document blind", () => {
  // `upsertSettingsRow` writes whatever it is given over whatever is stored.
  // Only the signup bootstrap may use it: it creates the row before anything
  // else can write to it. Every other edit goes through updateSettingsDocument.
  const allowed = new Set([
    "backend-logic/roraArch/models/settingsModel.js",
    "backend-logic/roraArch/services/authOnboardingService.js",
  ]);
  // Every *Arch directory (pushArch was missed until #1387 R1) and shared.
  const roots = [...fs.readdirSync(path.join(ROOT, "backend-logic"), { withFileTypes: true }).filter((e) => e.isDirectory() && /Arch$/.test(e.name)).map((e) => e.name), "shared"];
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules") walk(full);
      } else if (/\.(c|m)?js$/.test(entry.name)) {
        const relative = path.relative(ROOT, full);
        if (!allowed.has(relative) && fs.readFileSync(full, "utf8").includes("upsertSettingsRow(")) offenders.push(relative);
      }
    }
  };
  for (const root of roots) {
    const dir = path.join(ROOT, "backend-logic", root);
    if (fs.existsSync(dir)) walk(dir);
  }
  assert.deepEqual(offenders, [], `blind whole-document settings writes: ${offenders.join(", ")}`);
});

check("the digest marker moves on the fresh document, never on the stale read", () => {
  const digest = read("backend-logic/roraArch/services/notificationDigestService.js");
  assert.ok(digest.includes("settingsModel.updateSettingsDocument("), "the digest must use the conflict-safe update");
  assert.ok(/emailDigest: \{\s*\.\.\.currentDigest,/.test(digest), "the marker must be set on the digest as it stands now");
  // Carried over from settingsContract's "an empty period does not advance
  // the digest marker", which looks for the old write's name.
  const start = digest.indexOf("if (total === 0)");
  const body = digest.slice(start, start + 400);
  assert.ok(start > 0 && !body.includes("updateSettingsDocument") && !body.includes("upsertSettingsRow"),
    "an empty digest period pushes the next one a window away");
});


const WRITERS = [
  "backend-logic/roraArch/services/verseHubService.js",
  "backend-logic/roraArch/services/recommendationService.js",
  "backend-logic/roraArch/services/identityService.js",
  "backend-logic/roraArch/services/accountSecurityService.js",
  "backend-logic/roraArch/services/notificationDigestService.js",
  "backend-logic/roraArch/services/settingsService.js",
];

check("every partial settings writer uses the conflict-safe update", () => {
  for (const file of WRITERS) {
    assert.ok(read(file).includes("settingsModel.updateSettingsDocument("), `${file} writes the settings document another way`);
  }
});

check("the recommender no longer writes a document built from a failed read", () => {
  const service = read("backend-logic/roraArch/services/recommendationService.js");
  const start = service.indexOf("export async function recordVerseSignal");
  const body = service.slice(start, service.indexOf("\n}\n", start));
  assert.ok(!body.includes("loadUserSettings("), "recordVerseSignal must not start from loadUserSettings' empty fallback");
});

// ─────────────────────────────────────────────────────────────────────

await Promise.all(asyncResults);

let failed = 0;
for (const result of results) {
  if (result.ok) {
    console.log(`  PASS  ${result.name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${result.name}\n        ${result.message}`);
  }
}
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed > 0 ? 1 : 0);
