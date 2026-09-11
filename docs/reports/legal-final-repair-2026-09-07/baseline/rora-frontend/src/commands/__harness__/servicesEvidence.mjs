// Phase 5d — browser evidence for the generic attached-services render.
// Drives the FIXTURE_ONLY harness with the repo's own Playwright/Chromium,
// asserts the DOM the block promises, and saves screenshots.
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

const OUT = process.argv[2] || resolve(process.cwd(), "evidence");
mkdirSync(OUT, { recursive: true });
const URL = "http://localhost:5173/operational-telemetry-harness.html";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1100, height: 1300 } });
const failures = [];
const check = (label, ok, detail = "") => {
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(label);
};

await page.goto(URL, { waitUntil: "networkidle" });

// ── a standing statement ────────────────────────────────────────────────────
await page.click('[data-role="show-services"]');
await page.waitForSelector('[data-role="attached-service"]');
const statementText = await page.textContent('[data-role="service-statement-text"]');
check("a statement renders its declared prose", /quarter or less of its own median/.test(statementText || ""), statementText?.slice(0, 50));
check("the statement carries its category as data", (await page.getAttribute('[data-role="service-statement"]', "data-category")) === "deviation");
const evidence = await page.$$eval('[data-role="service-statement-evidence"] [data-role="service-result"]', (els) => els.map((e) => e.getAttribute("data-result-key")));
check("its evidence rows render beneath it", evidence.length === 3, evidence.join(","));
const withdrawn = await page.$$('[data-result-key="fixture.silence"]');
check("a withdrawn (not_applicable) statement renders as SILENCE — no element at all", withdrawn.length === 0, `${withdrawn.length} elements`);
const unavailable = await page.$eval('[data-result-key="fixture.computed_through"] [data-role="telemetry-value"]', (el) => el.getAttribute("data-value-state"));
check("an unavailable value renders as unavailable, never as a number", unavailable === "unavailable", unavailable);
const serviceKeyText = await page.textContent('[data-role="command-panel-services"]');
check("no service key is printed as text", !/fixture_interpreter|fixture_reviewer/.test(serviceKeyText || ""));
check("the posture and last result come from the response", /Computed history: caught up/.test(serviceKeyText || "") && /Last result/.test(serviceKeyText || ""));
check("an available service is listed, read-only", /Fixture reviewer/.test(serviceKeyText || "") && /services API/.test(serviceKeyText || ""));
await page.screenshot({ path: resolve(OUT, "attached-services-statement.png"), fullPage: true });

// ── silence ─────────────────────────────────────────────────────────────────
await page.click('[data-role="show-services-silent"]');
await page.waitForFunction(() => document.querySelector('[data-role="operational-telemetry-harness"]')?.getAttribute("data-mode") === "services_silent");
await page.waitForSelector('[data-role="attached-service"]');
const silentStatements = await page.$$('[data-role="service-statement"]');
check("a normal Verse shows NO sentence", silentStatements.length === 0, `${silentStatements.length} statements`);
const silentText = await page.textContent('[data-role="attached-service"]');
check("…and the status rows say why", /nothing unusual/.test(silentText || "") && /Standing statements/.test(silentText || ""), silentText?.replace(/\s+/g, " ").slice(0, 140));
const silentZero = await page.$eval('[data-result-key="fixture.statements"] [data-role="telemetry-value"]', (el) => el.textContent);
check("zero standing statements renders as an exact 0, not an absence", /^0/.test((silentZero || "").trim()), silentZero);
await page.screenshot({ path: resolve(OUT, "attached-services-silent.png"), fullPage: true });

// ── the outlet store unavailable ────────────────────────────────────────────
await page.click('[data-role="show-services-unavailable"]');
await page.waitForSelector('[data-role="services-source-unavailable"]');
const unavailableText = await page.textContent('[data-role="services-source-unavailable"]');
check("an unreadable outlet store is Unavailable with its reason, not an empty list", /Unavailable/.test(unavailableText || "") && /not installed/.test(unavailableText || ""), unavailableText?.replace(/\s+/g, " "));
await page.screenshot({ path: resolve(OUT, "attached-services-unavailable.png"), fullPage: true });

await browser.close();
console.log(failures.length ? `\n${failures.length} FAILED` : "\nAll browser checks passed.");
process.exit(failures.length ? 1 : 0);
