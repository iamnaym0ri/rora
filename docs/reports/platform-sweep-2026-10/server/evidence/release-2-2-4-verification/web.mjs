// PLATFORM-SWEEP release 2.2.4 §3.6 / S9 web check (the 2.2.2 v-check222.mjs, output folder changed) (release 2 web/v-check.mjs retargeted): passive, both hosts, an
// ordinary visitor (no sign-in, no interception). Headless Chromium renders /privacy and the /legal/upcoming v2 privacy
// reader. Pass when /privacy shows section backups-interim whose paragraphs hash (join("\n\n"), sha256) to the catalog's
// 4d97ea25…, still shows safety-checks-interim (254dba5b…), and the upcoming v2 privacy reader carries backups-interim
// right after its Overview (or, as UpcomingPolicy.jsx does when the document has no overview section, as its first
// section). Paragraphs are the section body only (.legal-prose p), not its "Section NN / NN" eyebrow.
//   node v-check22.mjs <label>
import fs from "node:fs";
import crypto from "node:crypto";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/projects/rora-main-b4/rora-frontend/package.json");
const { chromium } = require("@playwright/test");
const label = process.argv[2] || "check";
const DIR = "/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-4-verification";
const HOSTS = ["rorasocial.com", "app.rorasocial.com", "www.rorasocial.com"];
const EXPECT = { "backups-interim": "4d97ea259db0726831fdd96ddece48db0707c50a2e4d60a6996dd02d4d4d80f7", "safety-checks-interim": "254dba5bdee8eda867ecb48e1546905d02e78b2ca6794790dda6ff23f8633170" };
const sha = (ps) => crypto.createHash("sha256").update(ps.join("\n\n"), "utf8").digest("hex");
const out = { label, checkedAt: new Date().toISOString(), hosts: {} };
const browser = await chromium.launch();
for (const host of HOSTS) {
  const res = {};
  const html = await (await fetch(`https://${host}/privacy`, { headers: { "user-agent": "rora-sweep-passive-check/2.2.4" } })).text();
  res.servedHtml = { hasBackupsInterim: html.includes("backups-interim"), hasSafetyInterim: html.includes("safety-checks-interim") };
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  await page.goto(`https://${host}/privacy`, { waitUntil: "networkidle", timeout: 60000 });
  await page.locator("section#overview").first().waitFor({ timeout: 30000 }).catch(() => {});
  const read = async () => page.evaluate(() => ({
    order: [...document.querySelectorAll("section.legal-section")].map((s) => s.id),
    notices: Object.fromEntries(["backups-interim", "safety-checks-interim"].map((id) => {
      const s = document.getElementById(id);
      return [id, s ? { title: s.querySelector("h2,h3")?.textContent?.trim() ?? null, paragraphs: [...s.querySelectorAll(".legal-prose p")].map((p) => p.textContent) } : null];
    })),
  }));
  const p = await read();
  res.privacy = { sectionCount: p.order.length, afterOverview: p.order.slice(p.order.indexOf("overview") + 1, p.order.indexOf("overview") + 3) };
  for (const [id, want] of Object.entries(EXPECT)) {
    const n = p.notices[id];
    res.privacy[id] = n ? { present: true, title: n.title, paragraphs: n.paragraphs.length, sha256: sha(n.paragraphs), match: sha(n.paragraphs) === want } : { present: false, match: false };
  }
  await page.locator("section#backups-interim").first().scrollIntoViewIfNeeded().catch(() => {});
  // Text/paragraph hashes only; screenshot not needed.
  // The upcoming v2 privacy reader, reached by its own link on /legal/upcoming.
  await page.goto(`https://${host}/legal/upcoming`, { waitUntil: "networkidle", timeout: 60000 });
  const href = await page.locator('a[href*="/legal/upcoming?document=privacy"]').first().getAttribute("href").catch(() => null);
  res.upcoming = { privacyLink: href };
  if (href) {
    await page.goto(new URL(href, `https://${host}`).toString(), { waitUntil: "networkidle", timeout: 60000 });
    await page.locator("section#overview").first().waitFor({ timeout: 30000 }).catch(() => {});
    const u = await read();
    const i = u.order.indexOf("overview");
    const n = u.notices["backups-interim"];
    res.upcoming.hasOverview = i >= 0; res.upcoming.position = u.order.indexOf("backups-interim"); res.upcoming.firstSections = u.order.slice(0, 3);
    res.upcoming.nextAfterOverview = i >= 0 ? u.order[i + 1] ?? null : null;
    res.upcoming.placed = i >= 0 ? u.order[i + 1] === "backups-interim" : u.order[0] === "backups-interim";
    res.upcoming.backupsInterim = n ? { sha256: sha(n.paragraphs), match: sha(n.paragraphs) === EXPECT["backups-interim"] } : null;
    // Text/paragraph hashes only; screenshot not needed.
  }
  res.pass = res.privacy["backups-interim"].match && res.privacy["safety-checks-interim"].match && res.upcoming.placed === true && res.upcoming.backupsInterim?.match === true;
  out.hosts[host] = res;
  await page.close();
}
await browser.close();
out.pass = Object.values(out.hosts).every((h) => h.pass);
fs.writeFileSync(`${DIR}/v-${label}.json`, JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify(out, null, 1));
