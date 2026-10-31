// Passive HTTP check (PLATFORM-SWEEP §1.3) for the interim privacy web release: does the website the given hosts serve
// carry the safety-checks-interim notice? GET requests only: each host's index.html, then the JavaScript assets it
// references and the asset names those reference (bounded). It reports, per host, the entry asset, how many assets it
// read, whether it reached the bundled catalog (positive control: the served privacy document id), and whether the section id and the owner's paragraph (sha256 254dba5b…) occur in the served bytes. No cookies,
// no sign-in, nothing written.
//   node interim-notice-check.mjs [host ...]     (default rorasocial.com app.rorasocial.com)
import crypto from "node:crypto";
import fs from "node:fs";

const PARAGRAPH = "To protect children and our community, every image and video uploaded to Rora is checked before it is stored against lists of known child sexual abuse material, using Arachnid Shield, a service of the Canadian Centre for Child Protection. Uploaded images are also screened for nudity using Google Cloud Vision. If an upload matches known child sexual abuse material, we block it, keep a sealed copy as the law requires, suspend the account, and report it to the National Center for Missing & Exploited Children (NCMEC). Nobody at Rora opens or views the material. These checks are already in place. An updated Privacy Policy describing them in full will follow, with advance notice.";
const EXPECTED_SHA = "254dba5bdee8eda867ecb48e1546905d02e78b2ca6794790dda6ff23f8633170";
if (crypto.createHash("sha256").update(PARAGRAPH).digest("hex") !== EXPECTED_SHA) throw new Error("paragraph constant does not match the owner text");
const MAX_ASSETS = 120;
const hosts = process.argv.slice(2).length ? process.argv.slice(2) : ["rorasocial.com", "app.rorasocial.com"];
const get = async (url) => { const r = await fetch(url, { headers: { "user-agent": "rora-sweep-passive-check/1" }, redirect: "follow" }); return { status: r.status, text: r.ok ? await r.text() : "" }; };

const out = { checkedAt: new Date().toISOString(), paragraphSha256: EXPECTED_SHA, hosts: {} };
for (const host of hosts) {
  const base = `https://${host}`;
  const page = await get(`${base}/privacy`);
  const queue = [...page.text.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  const entry = queue[0] || null;
  const seen = new Set();
  let id = false, paragraph = false, control = false;
  while (queue.length && seen.size < MAX_ASSETS) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    const asset = await get(`${base}${path}`);
    if (asset.text.includes("safety-checks-interim")) id = true;
    // Positive control: the served privacy document's id is in the same bundled catalog, so a check that can't find
    // it never read the catalog (and its "absent" would mean nothing).
    if (asset.text.includes("privacy:2026-09-05:067c5d437baa43d7")) control = true;
    if (asset.text.includes(PARAGRAPH) || asset.text.includes(JSON.stringify(PARAGRAPH).slice(1, -1))) paragraph = true;
    for (const m of asset.text.matchAll(/["'`](?:\.\/|\/assets\/|assets\/)([A-Za-z0-9_.-]+\.js)["'`]/g)) queue.push(`/assets/${m[1]}`);
  }
  out.hosts[host] = { privacyStatus: page.status, entry, assetsRead: seen.size, catalogReached: control, sectionId: id, paragraph };
}
const file = new URL(`./interim-notice-check-${out.checkedAt.replace(/[:.]/g, "-")}.json`, import.meta.url);
fs.writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out, null, 2));
