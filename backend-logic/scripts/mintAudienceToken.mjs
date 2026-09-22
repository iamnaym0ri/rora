/**
 * Mint, grant and revoke an audience service token (Track A / A2c, R7).
 * OPERATOR-RUN.
 *
 * There is deliberately NO HTTP route that mints a token. Minting is a rare,
 * deliberate act with no reason to be reachable from the network, and an
 * endpoint that can create credentials is a target whether or not it is
 * guarded.
 *
 *   node scripts/mintAudienceToken.mjs --mint --label "audience project" \
 *        --scopes metrics:read,feedback:read --days 90 --verses 101,102
 *
 *   node scripts/mintAudienceToken.mjs --list
 *   node scripts/mintAudienceToken.mjs --grant   --token-id 3 --verses 105
 *   node scripts/mintAudienceToken.mjs --ungrant --token-id 3 --verses 105
 *   node scripts/mintAudienceToken.mjs --revoke  --token-id 3
 *
 * THE RAW TOKEN IS PRINTED ONCE AND NEVER STORED. Only its hash and last six
 * characters are kept, so it cannot be recovered — a lost token is revoked and
 * replaced, which is cheaper than a store that could leak.
 *
 * Each grant records the Verse's owner AT THAT MOMENT. If the Verse later
 * changes hands the grant stops working, and the operator must grant it again
 * knowingly. That is the whole of "grants end on ownership transfer".
 */
import { supabase } from "../shared/db.js";
import {
  ALL_AUDIENCE_SCOPES, audienceTokenHash, audienceTokenTail, generateAudienceToken, normalizeScopes,
} from "../verseArch/audience/audienceTokenContract.js";

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const value = (flag, fallback = null) => {
  const at = args.indexOf(flag);
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback;
};
const list = (flag) => String(value(flag, "") || "").split(",").map((s) => s.trim()).filter(Boolean);

function fail(message) {
  console.error(message);
  process.exit(1);
}

async function verseOwners(verseIds) {
  const { data, error } = await supabase
    .from("verses").select("verse_id, slug, owner_user_id, status").in("verse_id", verseIds);
  if (error) throw error;
  return data || [];
}

async function mint() {
  const label = value("--label");
  if (!label) fail("--label is required: name the holder, so a token can be recognised later.");
  const scopes = normalizeScopes(list("--scopes").length ? list("--scopes") : ALL_AUDIENCE_SCOPES);
  if (!scopes.length) fail(`--scopes must name at least one of: ${ALL_AUDIENCE_SCOPES.join(", ")}`);
  const days = Number(value("--days", "90"));
  if (!Number.isInteger(days) || days <= 0 || days > 365) fail("--days must be 1..365");
  const verseIds = list("--verses").map(Number).filter((n) => Number.isInteger(n) && n > 0);

  const token = generateAudienceToken();
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("audience_service_tokens")
    .insert({
      label,
      token_hash: audienceTokenHash(token),
      token_tail: audienceTokenTail(token),
      scopes,
      expires_at: expiresAt,
      created_by_user_id: Number(value("--operator-id")) || null,
    })
    .select("id, label, token_tail, scopes, expires_at")
    .single();
  if (error) throw error;

  if (verseIds.length) await grantVerses(data.id, verseIds);

  console.log("\n  Token minted. This is the only time it is shown.\n");
  console.log(`    ${token}\n`);
  console.log(`  id ${data.id} · ${data.label} · …${data.token_tail}`);
  console.log(`  scopes: ${data.scopes.join(", ")}`);
  console.log(`  expires: ${data.expires_at}`);
  console.log(`  granted Verses: ${verseIds.length ? verseIds.join(", ") : "none yet — use --grant"}`);
  console.log("\n  Send it over a channel you would send a password over. Rora cannot show it again.\n");
}

async function grantVerses(tokenId, verseIds) {
  const verses = await verseOwners(verseIds);
  const found = new Set(verses.map((v) => Number(v.verse_id)));
  const missing = verseIds.filter((id) => !found.has(id));
  if (missing.length) fail(`no such Verse: ${missing.join(", ")}`);

  const rows = verses.map((verse) => ({
    token_id: tokenId,
    verse_id: verse.verse_id,
    granted_owner_user_id: verse.owner_user_id,
    granted_by_user_id: Number(value("--operator-id")) || null,
    revoked_at: null,
  }));
  const { error } = await supabase
    .from("audience_token_verse_grants")
    .upsert(rows, { onConflict: "token_id,verse_id" });
  if (error) throw error;
  for (const verse of verses) {
    console.log(`  granted verse ${verse.verse_id} (${verse.slug}) — owner ${verse.owner_user_id} at grant time`);
  }
}

async function ungrantVerses(tokenId, verseIds) {
  const { error } = await supabase
    .from("audience_token_verse_grants")
    .update({ revoked_at: new Date().toISOString() })
    .eq("token_id", tokenId)
    .in("verse_id", verseIds);
  if (error) throw error;
  console.log(`  revoked grant(s) for verse ${verseIds.join(", ")} on token ${tokenId}`);
}

async function revokeToken(tokenId) {
  const { data, error } = await supabase
    .from("audience_service_tokens")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", tokenId)
    .select("id, label, token_tail")
    .maybeSingle();
  if (error) throw error;
  if (!data) fail(`no token with id ${tokenId}`);
  console.log(`  revoked token ${data.id} (${data.label} …${data.token_tail}). It stops working on the next request.`);
}

async function listTokens() {
  const { data, error } = await supabase
    .from("audience_service_tokens")
    .select("id, label, token_tail, scopes, expires_at, revoked_at, last_used_at")
    .order("id", { ascending: true });
  if (error) throw error;
  if (!data?.length) return console.log("  no audience tokens");
  for (const row of data) {
    const state = row.revoked_at ? "revoked"
      : new Date(row.expires_at) < new Date() ? "expired" : "live";
    const { data: grants } = await supabase
      .from("audience_token_verse_grants")
      .select("verse_id").eq("token_id", row.id).is("revoked_at", null);
    console.log(`  ${row.id}  …${row.token_tail}  ${state.padEnd(8)}  ${row.scopes.join(",").padEnd(28)}`
      + `  verses: ${(grants || []).map((g) => g.verse_id).join(",") || "none"}  ${row.label}`);
  }
}

try {
  if (has("--mint")) await mint();
  else if (has("--list")) await listTokens();
  else if (has("--grant")) await grantVerses(Number(value("--token-id")), list("--verses").map(Number));
  else if (has("--ungrant")) await ungrantVerses(Number(value("--token-id")), list("--verses").map(Number));
  else if (has("--revoke")) await revokeToken(Number(value("--token-id")));
  else fail("nothing to do: pass --mint, --list, --grant, --ungrant or --revoke (see the header)");
  process.exit(0);
} catch (error) {
  console.error(`failed: ${error.message}`);
  process.exit(1);
}
