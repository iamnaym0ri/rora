// Free-emails brief (owner, 12 Nov 2026), step 0: READ-ONLY lookup of E1-E5 through the blind index, run INSIDE the
// live API container (railway ssh), so the protected-data keys never leave Railway. The addresses arrive on stdin as
// {"E1": "...", ...} and are never printed. Accounts other than 28 and 30 are printed only as an opaque tag
// (sha256 of a fixed salt and the id, 12 hex), which the operator matches on the data host with the same expression.
// No write: only SELECTs through the service client.
//   cat step0-lookup.mjs | rssh 'mkdir -p /tmp/fe && cat > /tmp/fe/step0.mjs'
//   rssh 'cd /app/backend-logic && node /tmp/fe/step0.mjs' < emails.json
import { createHash } from "node:crypto";
const BASE = "file:///app/backend-logic/";
const { emailIndexCandidates, resolveEmail, normalizeEmail } = await import(BASE + "roraArch/contracts/protectedFields.js");
const { supabase } = await import(BASE + "shared/db.js");

const chunks = []; for await (const c of process.stdin) chunks.push(c);
const input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
const labels = Object.keys(input).filter((k) => /^E[1-5]$/.test(k)).sort();
if (labels.length !== 5) throw new Error("expected E1-E5");

export const TAG_SALT = "rora-free-emails-2026-11-13|";
const tag = (id) => createHash("sha256").update(TAG_SALT + String(id)).digest("hex").slice(0, 12);
const who = (id) => (id === null || id === undefined ? null : [28, 30].includes(Number(id)) ? String(Number(id)) : `other:${tag(id)}`);
const ok = ({ data, error }) => { if (error) throw Object.assign(new Error(error.message), { code: error.code }); return data || []; };

const out = { ranAt: new Date().toISOString(), deployedSha: process.env.RAILWAY_GIT_COMMIT_SHA || null, mode: process.env.RORA_PROTECTED_FIELDS || null, labels: {} };
for (const label of labels) {
  const tokens = emailIndexCandidates(input[label]);
  const r = {};
  r.account = ok(await supabase.from("rora").select("id, email_verified, created_at").in("email_bidx", tokens))
    .map((row) => ({ account: who(row.id), emailVerified: row.email_verified, created: String(row.created_at).slice(0, 10) }));
  r.providerIdentity = ok(await supabase.from("oauth_identities").select("user_id, provider, created_at").in("email_bidx", tokens))
    .map((row) => ({ account: who(row.user_id), provider: row.provider, linked: String(row.created_at).slice(0, 10) }));
  r.pendingSignup = ok(await supabase.from("pending_signups").select("flow, provider, expires_at").in("email_bidx", tokens))
    .map((row) => ({ flow: row.flow, provider: row.provider, expires: row.expires_at }));
  r.verificationCode = ok(await supabase.from("email_verification_codes").select("purpose, expires_at, consumed_at").in("email_bidx", tokens))
    .map((row) => ({ purpose: row.purpose, expires: row.expires_at, consumed: !!row.consumed_at }));
  r.usernameReservation = ok(await supabase.from("username_reservations").select("status, claimed_by_user_id, reservation_type").in("reserved_for_email_bidx", tokens))
    .map((row) => ({ status: row.status, type: row.reservation_type, claimedBy: who(row.claimed_by_user_id) }));
  r.reservationRequest = ok(await supabase.from("username_reservation_requests").select("id").in("kickstarter_email_bidx", tokens)).length;
  r.waitlist = ok(await supabase.from("waitlist_signups").select("created_at, source").in("email_bidx", tokens))
    .map((row) => ({ created: String(row.created_at).slice(0, 10), source: row.source }));
  out.labels[label] = r;
}
// The current address of 28 and 30, as a label (or "none of E1-E5"), opened in memory only.
const wanted = new Map(labels.map((l) => [normalizeEmail(input[l]), l]));
for (const id of [28, 30]) {
  const [row] = ok(await supabase.from("rora").select("id, email, email_enc").eq("id", id));
  const address = row ? resolveEmail({ table: "rora", row }) : null;
  out[`account${id}CurrentEmail`] = address ? (wanted.get(normalizeEmail(address)) || "none of E1-E5") : "none";
}
process.stdout.write(JSON.stringify(out, null, 2) + "\n");
