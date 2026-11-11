// PhotoDNA switch-on grant: public, read-only checks of the live API (no credentials, no session, no write).
//   node switch-on-read.mjs health   -> deployedSha, knownContent state, the photodna matcher, holds, and each provider's
//                                       window (batch latency p50/p95, errors by reason, abstentions; never a match count)
//   node switch-on-read.mjs notice   -> whether GET /rora/main/legal/catalog serves interimNotices["photodna-hash-check"],
//                                       its text and sha256 against the release's own copy, and documents/current unchanged
// Prints JSON only. Cloudflare refuses some default user agents, so a plain one is set.
import crypto from "node:crypto";

const API = "https://api.rorasocial.com";
const SENTENCE = "Rora uses PhotoDNA technology licensed by Microsoft at no cost. When an image is uploaded, only a non-reversible hash of it, never the image, is sent to Microsoft to check it against lists of known child sexual abuse material.";
const SHA = crypto.createHash("sha256").update(SENTENCE, "utf8").digest("hex");
const get = async (path) => {
  const res = await fetch(API + path, { headers: { "User-Agent": "rora-release-read/1.0", Accept: "application/json" }, redirect: "error" });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const digest = (value) => crypto.createHash("sha256").update(JSON.stringify(value ?? null)).digest("hex").slice(0, 16);

const what = process.argv[2];
const at = new Date().toISOString();
if (what === "health") {
  const { status, body } = await get("/health");
  const kc = body?.knownContent || {};
  console.log(JSON.stringify({ at, status, ok: body?.status, deployedSha: body?.deployedSha, knownContent: {
    state: kc.state, reason: kc.reason ?? null, photodna: (kc.matchers || []).find((m) => m.provider === "photodna") || null,
    window: kc.window, holds: kc.holds, lastErrorReason: kc.lastErrorReason ?? null, providers: kc.providers ?? null } }, null, 1));
} else if (what === "notice") {
  const { status, body } = await get("/rora/main/legal/catalog");
  const n = body?.interimNotices?.["photodna-hash-check"] || null;
  console.log(JSON.stringify({ at, status, photodnaNotice: n ? "served" : "absent",
    ...(n ? { textExact: JSON.stringify(n.paragraphs) === JSON.stringify([SENTENCE]), sha256Match: n.sha256 === SHA, title: n.title, appliesTo: n.appliesTo } : {}),
    interimNoticeIds: Object.keys(body?.interimNotices || {}), documentsDigest: digest(body?.documents), current: body?.current, upcoming: body?.upcoming ? { terms: body.upcoming.terms, privacy: body.upcoming.privacy, effectiveDate: body.upcoming.effectiveDate } : null }, null, 1));
} else {
  console.error("usage: node switch-on-read.mjs health|notice");
  process.exit(2);
}
