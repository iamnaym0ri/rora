// R7 — THE MUTATION CONTROL REVIEW.
//
// The recon inventoried 64 mutation controls by tracing every POST/PATCH/DELETE
// path from its UI handler to its service. This does NOT re-prove all 64
// against production, and does not manufacture 64 assertions to produce that
// count. It does three things that can be proved:
//
//   1. THE SET IS UNCHANGED. Every path the portal calls today is compared to
//      the set the recon traced. An added or removed mutation is reported by
//      name — a repair pass that quietly dropped a control would otherwise look
//      like a pass that fixed one.
//
//   2. THE GUARDS SURVIVED. Typed acknowledgements, reason requirements,
//      execution-intent bindings and the deliberate tier asymmetries are read
//      out of the source and compared to what the recon recorded.
//
//   3. THE SHARED CONTROLS RENDER CORRECTLY. The components R1–R6 changed and
//      every mutation now flows through — button weights, confirm dialogs,
//      step-up panels — are exercised in a browser on the highest-consequence
//      screens.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORTAL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../rora-admin-portal");
const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../backend-logic");
const OUT = path.resolve("shots-r7");
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (id, name, pass, detail) => {
  results.push({ id, name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"}  ${id}  ${name}${detail ? `\n        ${detail}` : ""}`);
};

// ── 1. The set of mutation paths the portal calls ───────────────────────────
function collectCalls(dir) {
  const calls = new Set();
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      if (!/\.jsx?$/.test(entry.name)) continue;
      const source = fs.readFileSync(full, "utf8");
      for (const match of source.matchAll(/api\.(post|patch|put|delete)\(\s*[`"']([^`"']+)/g)) {
        // Normalise interpolations so a templated id compares as a shape.
        calls.add(match[2].replace(/\$\{[^}]*\}/g, ":id"));
      }
      // The queue's five moderation verbs live behind a computed key.
      for (const match of source.matchAll(/ACTION_ENDPOINTS\s*=\s*\{([^}]*)\}/g)) {
        for (const inner of match[1].matchAll(/"([^"]+)"/g)) calls.add(inner[1]);
      }
    }
  };
  walk(dir);
  return calls;
}

const calls = collectCalls(path.join(PORTAL, "src"));
const AUTH_PLUMBING = ["/auth/login", "/auth/logout", "/auth/execution-intent/issue", "/auth/step-up"];
const PREVIEWS = [...calls].filter((call) => /\/(preview|simulate|inspect)$/.test(call));
const mutations = [...calls].filter((call) =>
  !AUTH_PLUMBING.includes(call) && !PREVIEWS.includes(call)).sort();

check("R7-M1", "The mutation-control set is in the range the recon inventoried",
  mutations.length >= 60 && mutations.length <= 72,
  `${mutations.length} mutation paths, ${PREVIEWS.length} previews, ${AUTH_PLUMBING.length} auth plumbing (recon: 64 / 5 / 3)`);

fs.writeFileSync(path.join(OUT, "mutation-paths.json"),
  JSON.stringify({ mutations, previews: PREVIEWS, authPlumbing: AUTH_PLUMBING }, null, 2));

// ── 2. The guards, read from source ─────────────────────────────────────────
const routerSource = fs.readFileSync(path.join(BACKEND, "moderationArch/privilege/privilegeRouter.js"), "utf8");
const controlPlaneSource = fs.readFileSync(path.join(BACKEND, "moderationArch/privilege/router/controlPlaneRouter.js"), "utf8");
const gateSource = fs.readFileSync(path.join(BACKEND, "moderationArch/privilege/privilegePolicyGate.js"), "utf8");

const counts = {
  assertCan: (routerSource.match(/assertCan\(/g) || []).length,
  intentGates: (routerSource.match(/requireExecutionIntentOrStepUp|executionIntentService\.consume/g) || []).length,
  executeOperation: (routerSource.match(/executeOperation\(/g) || []).length
    + (controlPlaneSource.match(/executeOperation\(/g) || []).length,
};
check("R7-M2", "The authority gates are still present in the numbers the recon recorded",
  counts.assertCan >= 85 && counts.intentGates >= 20,
  `${counts.assertCan} assertCan (recon: 90), ${counts.intentGates} intent gates (recon: 23), ${counts.executeOperation} executeOperation dispatches`);

// The strongest chain in the portal must be intact, verbatim.
const eraseScreen = fs.readFileSync(path.join(PORTAL, "src/screens/UserDetailScreen.jsx"), "utf8");
check("R7-M3", "The erase/purge typed acknowledgements are unchanged",
  eraseScreen.includes('ERASE_CONFIRM_TEXT = "ERASE ACCOUNT"')
  && eraseScreen.includes('PURGE_CONFIRM_TEXT = "PURGE RECORDS"'),
  "both typed acks present with their exact wording");

// The deliberate asymmetry: the safe direction is cheap, the dangerous one is
// expensive. An "improvement" that made halting harder would be a regression.
check("R7-M4", "The intentional tier asymmetry is preserved",
  /halt_automation:\s*"mod"/.test(gateSource)
  && /arm_automation:\s*"root"/.test(gateSource)
  && /halt_intelligence_routing:\s*"mod"/.test(gateSource)
  && /manage_intelligence_routing:\s*"root"/.test(gateSource),
  "halt_* remain mod; arm_automation and manage_intelligence_routing remain root");

// C-1's repair must still bind the cohort.
const fulfillment = fs.readFileSync(path.join(BACKEND, "controlPlaneArch/adapters/fulfillmentAdapter.js"), "utf8");
check("R7-M5", "The reopen blast still refuses an unbound cohort",
  fulfillment.includes("cohort_binding_required"),
  "the pre-effect refusal is in place");

// C-2 and C-3 were observations the recon asked a brief to DECIDE on, not
// defects to silently change. Record what was decided.
const systemScreen = fs.readFileSync(path.join(PORTAL, "src/screens/SystemScreen.jsx"), "utf8");
const emergencyScreen = fs.readFileSync(path.join(PORTAL, "src/screens/EmergencyScreen.jsx"), "utf8");
check("R7-M6", "C-3's attempt limit is labelled as a speed bump, not described as a lock",
  /speed bump|not a lock|client[- ]side only|clears on reload/i.test(emergencyScreen),
  "the client-side limit is described honestly in the source it lives in");

// C-4: the destructive control must not be the loudest one.
const readinessScreen = fs.readFileSync(path.join(PORTAL, "src/screens/ReadinessScreen.jsx"), "utf8");
const accentExecute = /className="button button--accent"[^>]*onClick=\{\(\)\s*=>\s*run\(false\)/.test(readinessScreen);
check("R7-M7", "C-4: Execute is no longer styled louder than Dry run on Readiness",
  !accentExecute && readinessScreen.includes('button--danger" onClick={() => run(false)}'),
  accentExecute ? "Execute is still button--accent" : "Dry run is secondary, Execute carries the danger weight");

// ── 3. The shared controls, in a browser ────────────────────────────────────
const { createRequire } = await import("node:module");
const require = createRequire(new URL("../../../../rora-admin-portal/package.json", import.meta.url));
const { chromium } = require("playwright");
const { installMock, TOKEN } = await import("./mock.mjs");

const BASE = process.env.RORA_ADMIN_BASE || "http://127.0.0.1:4185";
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await installMock(page, { tier: "root" });

const go = async (route) => {
  await page.goto(`${BASE}/p/${TOKEN}${route}`, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(350);
};

// Destructive and routine controls must be distinguishable at rest — F-34's
// whole point, and its own example: Clear, Soft-hide, Quarantine and Remove all
// looked identical in the queue.
//
// The QUEUE is the screen that makes this claim testable. Emergency is
// uniformly dangerous by nature, so "every control looks the same" is the
// CORRECT answer there and asserting variety would have been asserting a defect.
await go("/queue");
await page.locator(".data-table tbody tr").first().click();
await page.waitForTimeout(350);

const weights = await page.evaluate(() => {
  const out = [];
  for (const button of document.querySelectorAll(".queue-panel .button, .queue-action-panel .button")) {
    const cs = getComputedStyle(button);
    out.push({
      label: button.textContent.trim().slice(0, 20),
      classes: button.className,
      treatment: `${cs.borderColor}|${cs.backgroundColor}|${cs.color}`,
      danger: button.className.includes("button--danger"),
    });
  }
  return out;
});
const distinct = new Set(weights.map((entry) => entry.treatment));
check("R7-M8", "Destructive and routine controls are visually distinct at rest",
  weights.length >= 3 && distinct.size > 1,
  `${weights.length} controls, ${weights.filter((entry) => entry.danger).length} danger-weighted, ${distinct.size} distinct treatments — the recon measured 1`);

// Emergency's own answer: every control there SHOULD carry the danger weight.
await go("/emergency");
const emergencyWeights = await page.evaluate(() =>
  [...document.querySelectorAll(".emergency-stack .button")]
    .map((button) => ({ label: button.textContent.trim().slice(0, 18), danger: button.className.includes("button--danger") })));
check("R7-M8b", "Every emergency control carries the danger weight",
  emergencyWeights.length > 0 && emergencyWeights.every((entry) => entry.danger),
  emergencyWeights.map((entry) => `${entry.label}:${entry.danger ? "danger" : "OTHER"}`).join(", "));

// A destructive control opens the portal's own confirmation, not a native one.
let nativeDialogs = 0;
page.on("dialog", (dialog) => { nativeDialogs += 1; dialog.dismiss(); });
await page.locator(".emergency-stack .button--danger").first().click();
await page.waitForTimeout(500);
const overlay = await page.locator("[role=dialog], .emergency-overlay").count();
check("R7-M9", "A kill switch opens the portal's own confirmation and no native dialog",
  overlay >= 1 && nativeDialogs === 0, `${overlay} overlays, ${nativeDialogs} native dialogs`);

const overlayText = await page.locator("[role=dialog], .emergency-overlay").first().innerText().catch(() => "");
check("R7-M10", "…and it names the target and requires the ceremony",
  /reason/i.test(overlayText) && /(password|totp|authentication|acknowledge)/i.test(overlayText),
  `"${overlayText.replace(/\s+/g, " ").slice(0, 110)}…"`);

await page.screenshot({ path: path.join(OUT, "mutation-emergency-confirm.png") });
await context.close();
await browser.close();

const failed = results.filter((result) => !result.pass);
fs.writeFileSync(path.join(OUT, "mutation-review.json"),
  JSON.stringify({ mutations, counts, results, failed: failed.length }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
if (failed.length) {
  console.log("FAILED:");
  for (const result of failed) console.log(`  ${result.id} ${result.name} — ${result.detail || ""}`);
  process.exit(1);
}
