#!/usr/bin/env node
// REALISTIC ACCOUNTS FOR THE BROWSER JOURNEY — profiles, a social graph and a
// feed with something in it.
//
//   node scripts/seedJourneyFixtures.mjs --state=/abs/state.json --out=/abs/journey.json
//
// WHY THIS EXISTS. The first browser journey ran against a candidate holding
// six accounts, two posts and zero profiles, zero friendships and zero Verses.
// Several Main sections render degraded with nothing to show, so when the
// create control turned out to be `display: none` there was no way to tell a
// real defect from an artefact of an empty database — and the finding was
// written down as "could be either", which is not a finding.
//
// So the accounts are made the way the application makes them: bcrypt through
// `identityModel.saveUser`, which in sealed mode goes through `save_user_v2`
// and writes only the sealed columns. Nothing here inserts a plaintext email or
// birth date, because an account whose birthday is not sealed is not the
// account the age gate reads.
//
// The teen is 16 TODAY, computed from the run date rather than hard-coded, so
// this fixture does not quietly turn its 16-year-old into a 17-year-old over
// time and stop testing the boundary it was written for.

import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BL = path.resolve(HERE, "..");
const args = new Map(process.argv.slice(2).map((a) => { const [k, ...r] = a.replace(/^--/, "").split("="); return [k, r.join("=") || true]; }));
const need = (k) => { const v = args.get(k); if (!v) { console.error(`--${k} is required`); process.exit(1); } return String(v); };
const state = JSON.parse(readFileSync(need("state"), "utf8"));
const OUT = need("out");

// `shared/db.js` calls dotenv.config() from the cwd, and a stray .env here
// would point this at something that is not the candidate.
process.chdir(mkdtempSync(path.join(os.tmpdir(), "rora-journey-seed-")));
const { generateKeyMaterial, resetKeyringCache } = await import(path.join(BL, "shared/protectedData.js"));
Object.assign(process.env, {
  NODE_ENV: "test", LOG_LEVEL: process.env.RORA_SEED_LOG_LEVEL || "silent",
  SUPABASE_URL: state.supabaseUrl, SUPABASE_SERVICE_ROLE_KEY: state.jwt.serviceKey, SUPABASE_ANON_KEY: state.jwt.anonKey,
  RORA_DATA_KEY_ACTIVE: "k1", RORA_DATA_KEY_K1: process.env.RORA_DATA_KEY_K1 || generateKeyMaterial(),
  RORA_INDEX_KEY_ACTIVE: "k1", RORA_INDEX_KEY_K1: process.env.RORA_INDEX_KEY_K1 || generateKeyMaterial(),
  RORA_VERIFIER_KEY_ACTIVE: "k1", RORA_VERIFIER_KEY_K1: process.env.RORA_VERIFIER_KEY_K1 || generateKeyMaterial(),
  RORA_PROTECTED_FIELDS: "sealed", RORA_PROTECTED_CONVERSATIONS: "sealed",
});
delete process.env.REDIS_URL;
resetKeyringCache();

const bcrypt = (await import(path.join(BL, "node_modules/bcrypt/bcrypt.js"))).default;
const { supabase } = await import(path.join(BL, "shared/db.js"));
const identityModel = await import(path.join(BL, "roraArch/models/identityModel.js"));

const ok = (error, what) => { if (error) throw new Error(`${what}: ${error.message || error.code}`); };

/** The birthday of someone who is exactly `years` old today. */
const birthdayForAge = (years) => {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
};

/**
 * Create the account if it is not already there, through the application's own
 * identity path. Re-running is not an error: the fixture is meant to be safe to
 * apply to a candidate that already carries it.
 */
async function account({ username, name, email, age, bio }) {
  const password = `jf-${randomUUID()}`;
  const { data: existing } = await supabase.from("rora").select("id").eq("username", username).maybeSingle();
  let id = existing?.id ?? null;
  if (id) {
    // Reused, so the stored hash is not the password just generated — reset it
    // to the new one rather than handing back a credential that will not work.
    const { error } = await supabase.from("rora").update({ password: await bcrypt.hash(password, 10) }).eq("id", id);
    ok(error, `reset ${username}`);
  } else {
    const row = await identityModel.saveUser(username, await bcrypt.hash(password, 10), name, email, birthdayForAge(age));
    id = row.id;
  }
  // Verified, because an unverified account meets a different gate and this
  // fixture is for testing the AGE gate.
  ok((await supabase.from("rora").update({ email_verified: true }).eq("id", id)).error, `verify ${username}`);
  ok((await supabase.from("user_profiles").upsert({ user_id: id, bio }, { onConflict: "user_id" })).error, `profile ${username}`);
  return { id, username, email, password, age, birthDate: birthdayForAge(age) };
}

const adult = await account({
  username: "journey_adult", name: "Journey Adult", email: "journey-adult@rora.invalid", age: 30,
  bio: "Adult reader. Seeded for the Phase 7.5 browser journey.",
});
const teen = await account({
  username: "journey_teen", name: "Journey Teen", email: "journey-teen@rora.invalid", age: 16,
  bio: "16 today. Seeded for the Phase 7.5 browser journey.",
});
// A third person, so the feed is someone else's content rather than the
// viewer's own — which is the case the read-side age gate actually decides.
const author = await account({
  username: "journey_author", name: "Journey Author", email: "journey-author@rora.invalid", age: 24,
  bio: "Posts things. Seeded for the Phase 7.5 browser journey.",
});

// A social graph. `friends` is directed, so both directions are written.
for (const [a, b] of [[adult.id, author.id], [author.id, adult.id], [teen.id, author.id], [author.id, teen.id]]) {
  const { data: has } = await supabase.from("friends").select("id").eq("user_id", a).eq("friend_id", b).maybeSingle();
  if (!has) ok((await supabase.from("friends").insert({ user_id: a, friend_id: b })).error, "friends");
}

// A feed with something in it. Ordinary posts only: the journey creates its own
// sensitive post through the composer, and a fixture that pre-supplies the
// thing under test would be proving itself.
const seededPosts = [];
for (const [i, text] of [
  "Morning light on the balcony, and nothing else to report.",
  "Reading week. Three books in, two of them good.",
  "The bread finally rose. Photographic evidence withheld.",
  "Anyone else find the bus timetable genuinely hostile?",
].entries()) {
  const { data: has } = await supabase.from("rora_posts").select("id").eq("user_id", author.id).eq("text_content", text).maybeSingle();
  if (has) { seededPosts.push(has.id); continue; }
  const { data, error } = await supabase.from("rora_posts")
    .insert({ user_id: author.id, post_type: "post", visibility: "public", text_content: text, scope: "main", created_at: new Date(Date.now() - (i + 1) * 3600e3).toISOString() })
    .select("id").single();
  ok(error, "seed post");
  seededPosts.push(data.id);
}

const out = {
  seededAt: new Date().toISOString(),
  candidate: state.database,
  adult: { id: adult.id, username: adult.username, email: adult.email, password: adult.password, birthDate: adult.birthDate, age: adult.age },
  teen: { id: teen.id, username: teen.username, email: teen.email, password: teen.password, birthDate: teen.birthDate, age: teen.age },
  author: { id: author.id, username: author.username, email: author.email, password: author.password, birthDate: author.birthDate, age: author.age },
  seededPosts,
};
writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n", { mode: 0o600 });
console.log(`adult ${adult.id} · teen ${teen.id} (${teen.age}, born ${teen.birthDate}) · author ${author.id} · ${seededPosts.length} posts`);
console.log(`credentials written to ${OUT} (0600)`);
