// Free-emails brief (owner, 12 Nov 2026), writes W3 + W4, run INSIDE the live API container (railway ssh) so the
// protected-data keys never leave Railway. Read-only unless the operator passes the typed flag
// --write=move-28-to-E4-and-30-to-E5. Addresses arrive on stdin as {"E1": "...", ...}; none is ever printed.
//   W3  every provider link on 28 or 30 whose provider address is E1, E2 or E3 is removed through
//       authOnboardingModel.deleteOAuthIdentity -> disconnect_oauth_identity_v1, the RPC Settings -> Disconnect uses.
//   W4  28 gets E4 and 30 gets E5 through identityModel.updateEmail (the sealed address and its blind index through
//       emailColumns, email_verified true), the write confirmEmailChange makes. Refused unless E4 and E5 are held by
//       nothing (no account, provider link, pending sign-up or verification code). Any open email-change code for
//       E4/E5 is expired (there were none at step 0).
//       Sessions are kept: like confirmEmailChange, each live session of 28 and 30 gets the new address in its
//       session user, re-sealed with the deployed store's own codec, compare-and-swap on the row so a concurrent
//       request's write is never overwritten (a row that changed underneath is retried).
// Re-run safe: an account already on its target address and links already gone are reported, not rewritten.
import { createRequire } from "node:module";
import { patchSessionEmails } from "./sessionEmailPatch.mjs";
const pg = createRequire("/app/backend-logic/package.json")("pg");
const BASE = "file:///app/backend-logic/";
const { emailIndexCandidates, resolveEmail, normalizeEmail } = await import(BASE + "roraArch/contracts/protectedFields.js");
const { supabase } = await import(BASE + "shared/db.js");
const identityModel = await import(BASE + "roraArch/models/identityModel.js");
const authModel = await import(BASE + "roraArch/models/authOnboardingModel.js");
const { decodeSessionRow, encodeSessionRow } = await import(BASE + "roraArch/services/protectedSessionStore.js");

const WRITE = process.argv.includes("--write=move-28-to-E4-and-30-to-E5");
const chunks = []; for await (const c of process.stdin) chunks.push(c);
const E = JSON.parse(Buffer.concat(chunks).toString("utf8"));
for (const l of ["E1", "E2", "E3", "E4", "E5"]) if (!E[l]) throw new Error("expected E1-E5");
const MOVES = [[28, "E4"], [30, "E5"]];
const ok = ({ data, error }) => { if (error) throw Object.assign(new Error(error.message), { code: error.code }); return data || []; };
const label = (address) => { const n = normalizeEmail(address); return Object.keys(E).find((l) => normalizeEmail(E[l]) === n) || "none of E1-E5"; };
const report = { mode: WRITE ? "write" : "read-only", startedAt: new Date().toISOString(), steps: [] };
const step = (name, detail) => { report.steps.push({ name, ...detail }); };

async function holders(l) {
  const tokens = emailIndexCandidates(E[l]);
  const accounts = ok(await supabase.from("rora").select("id").in("email_bidx", tokens)).map((r) => (r.id === 28 || r.id === 30 ? String(r.id) : "other"));
  const links = ok(await supabase.from("oauth_identities").select("user_id, provider").in("email_bidx", tokens)).map((r) => `${r.user_id === 28 || r.user_id === 30 ? r.user_id : "other"}:${r.provider}`);
  const pending = ok(await supabase.from("pending_signups").select("token").in("email_bidx", tokens)).length;
  const codes = ok(await supabase.from("email_verification_codes").select("id, purpose, consumed_at, expires_at").in("email_bidx", tokens))
    .filter((r) => !r.consumed_at && new Date(r.expires_at) > new Date()).map((r) => r.purpose);
  return { accounts, links, pending, openCodes: codes };
}
async function current(id) {
  const [row] = ok(await supabase.from("rora").select("id, email, email_enc, email_verified, password").eq("id", id));
  return row ? { email: label(resolveEmail({ table: "rora", row })), verified: row.email_verified, hasPassword: Boolean(row.password) } : null;
}

// Before.
for (const l of ["E1", "E2", "E3", "E4", "E5"]) step(`before ${l}`, await holders(l));
for (const [id] of MOVES) step(`before account ${id}`, await current(id));

// W3: provider links on 28/30 carrying E1-E3.
const freeTokens = ["E1", "E2", "E3"].flatMap((l) => emailIndexCandidates(E[l]));
const carrying = ok(await supabase.from("oauth_identities").select("user_id, provider").in("user_id", [28, 30]).in("email_bidx", freeTokens));
step("W3 links on 28/30 carrying E1-E3", { links: carrying.map((r) => `${r.user_id}:${r.provider}`) });
if (WRITE) for (const r of carrying) step(`W3 disconnect ${r.user_id}:${r.provider}`, { removed: await authModel.deleteOAuthIdentity(r.user_id, r.provider) });

// W4: refuse unless E4/E5 are free of every OTHER holder.
for (const [id, l] of MOVES) {
  const h = await holders(l);
  const blockers = [...h.accounts.filter((a) => a !== String(id)), ...h.links.filter((x) => !x.startsWith(`${id}:`))];
  const already = h.accounts.includes(String(id));
  step(`W4 ${l} for ${id}`, { blockers, pending: h.pending, openCodes: h.openCodes, already });
  if (blockers.length || h.pending) { step(`W4 ${l} refused`, { reason: "held" }); continue; }
  if (!WRITE || already) continue;
  for (const purpose of h.openCodes) await authModel.expireActiveVerificationCodes?.(E[l], purpose);
  const { error } = await identityModel.updateEmail(id, E[l]);
  if (error) throw Object.assign(new Error(`updateEmail ${id}: ${error.message}`), { code: error.code });
  step(`W4 ${id} now`, await current(id));
}

// Sessions of 28/30: carry the account's current address in the session user (compare-and-swap per row).
const pool = new pg.Pool({ connectionString: String(process.env.SESSION_DATABASE_URL || process.env.DATABASE_URL || "").trim(), max: 1 });
try {
  for (const [id] of MOVES) {
    const [row] = ok(await supabase.from("rora").select("id, email, email_enc").eq("id", id));
    const address = normalizeEmail(resolveEmail({ table: "rora", row }));
    const result = await patchSessionEmails({ pool, userId: id, address, write: WRITE, normalize: normalizeEmail,
      decode: (raw, sid) => decodeSessionRow(raw, sid, { legacyReads: false }), encode: (sess, sid) => encodeSessionRow(sess, sid) });
    step(`sessions ${id}`, result);
  }
} finally { await pool.end(); }

for (const l of ["E1", "E2", "E3", "E4", "E5"]) step(`after ${l}`, await holders(l));
report.finishedAt = new Date().toISOString();
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
