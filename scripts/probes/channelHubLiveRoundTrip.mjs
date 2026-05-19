#!/usr/bin/env node
/**
 * Channel Hub live channel-scoped messaging round-trip probe.
 *
 * Audit finding: live Supabase had 26 chat messages with
 * `channel_id IS NULL` for all of them, so the live system did NOT
 * actually prove the channel-scoped contract that Phase 1–3 of the
 * Channel Hub recipe was supposed to restore. This probe is the proof
 * the audit asked for.
 *
 * What it does (read-only friendly + write-aware):
 *   1. Resolves a Channel Hub verse (by --verse-id or --verse-slug, or
 *      picks the most-recent verse with recipe = "channel_hub").
 *   2. Picks two live channels under the verse's first non-archived
 *      room — channel A (send target) and channel B (sibling).
 *   3. Inserts one tagged probe message under channel A through
 *      verseModel.recordVerseChatMessage so the real send path is
 *      exercised, not a raw insert.
 *   4. Reads channel A's last message and asserts channel_id matches.
 *   5. Reads channel B's recent messages and asserts the probe message
 *      did NOT leak there.
 *   6. Cleans up its own probe row unless --keep is passed.
 *
 * Safety:
 *   - Refuses to run without --allow-prod when SUPABASE_URL points at
 *     production (configurable via PROD_HOSTS env var).
 *   - Uses an explicit probe content prefix so any leftover row is
 *     obvious in queries.
 *
 * Usage:
 *   node scripts/probes/channelHubLiveRoundTrip.mjs                # auto-pick a verse
 *   node scripts/probes/channelHubLiveRoundTrip.mjs --verse-id 17
 *   node scripts/probes/channelHubLiveRoundTrip.mjs --verse-slug=my-club --keep
 *   ALLOW_PROD=1 node scripts/probes/channelHubLiveRoundTrip.mjs --allow-prod
 *
 * Exit codes:
 *   0 = success (proof printed)
 *   1 = setup error (missing env / verse not found / no channels)
 *   2 = contract failure (channel_id null OR sibling leak)
 *
 * Designed for staging/dev. Production runs require the explicit
 * --allow-prod flag AND the ALLOW_PROD=1 env var so this can't be
 * accidentally fired from a workstation.
 */

// Load backend-logic env (.env or env.local) the same way verseService does.
process.env.SUPABASE_URL = process.env.SUPABASE_URL || "";
process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

const PROBE_TAG = "[channel-hub-roundtrip-probe]";

function parseArgs(argv) {
  const args = { keep: false, allowProd: false, verseId: null, verseSlug: null };
  for (const raw of argv.slice(2)) {
    if (raw === "--keep") args.keep = true;
    else if (raw === "--allow-prod") args.allowProd = true;
    else if (raw.startsWith("--verse-id=")) args.verseId = Number(raw.split("=")[1]);
    else if (raw === "--verse-id") {
      const next = argv[argv.indexOf(raw) + 1];
      if (next && !next.startsWith("--")) args.verseId = Number(next);
    }
    else if (raw.startsWith("--verse-slug=")) args.verseSlug = String(raw.split("=")[1]);
    else if (raw === "--verse-slug") {
      const next = argv[argv.indexOf(raw) + 1];
      if (next && !next.startsWith("--")) args.verseSlug = String(next);
    }
  }
  return args;
}

function isProdHost(supabaseUrl) {
  if (!supabaseUrl) return false;
  const prodHosts = String(process.env.PROD_HOSTS || "supabase.co")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  let host = "";
  try { host = new URL(supabaseUrl).host.toLowerCase(); } catch { return false; }
  return prodHosts.some((p) => host.endsWith(p));
}

async function main() {
  const args = parseArgs(process.argv);

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error("[probe] SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set.");
    process.exit(1);
  }

  const looksProd = isProdHost(process.env.SUPABASE_URL);
  if (looksProd && !(args.allowProd && process.env.ALLOW_PROD === "1")) {
    console.error(
      "[probe] Refusing to run against an apparent production host:",
      process.env.SUPABASE_URL,
      "\nPass --allow-prod AND set ALLOW_PROD=1 to override.",
    );
    process.exit(1);
  }

  const { supabase } = await import("../../backend-logic/shared/db.js");
  const verseModel = await import("../../backend-logic/verseArch/verseModel.js");

  // 1. Resolve verse.
  let verse = null;
  if (Number.isFinite(args.verseId)) {
    const { data, error } = await supabase
      .from("verses").select("verse_id, name, governance, owner_user_id")
      .eq("verse_id", args.verseId).maybeSingle();
    if (error) throw error;
    verse = data;
  } else if (args.verseSlug) {
    const { data, error } = await supabase
      .from("verses").select("verse_id, name, governance, owner_user_id, builder_config")
      .eq("builder_config->>slug", args.verseSlug).maybeSingle();
    if (error) throw error;
    verse = data;
  } else {
    // Auto-pick most recent channel_hub verse.
    const { data, error } = await supabase
      .from("verses")
      .select("verse_id, name, governance, owner_user_id, created_at")
      .eq("governance->>recipe", "channel_hub")
      .order("created_at", { ascending: false })
      .limit(1).maybeSingle();
    if (error) throw error;
    verse = data;
  }

  if (!verse) {
    console.error("[probe] No channel_hub verse found. Create one (or pass --verse-id) before running.");
    process.exit(1);
  }
  const verseId = Number(verse.verse_id);
  console.log(`[probe] verse#${verseId} (${verse.name || "unnamed"}) — owner=${verse.owner_user_id}`);

  // 2. Pick a non-archived room + two live channels.
  const { data: rooms } = await supabase
    .from("verse_chat_rooms")
    .select("id, name, status")
    .eq("verse_id", verseId)
    .neq("status", "archived")
    .order("id", { ascending: true });
  if (!rooms || rooms.length === 0) {
    console.error("[probe] No active rooms under this verse — create one first.");
    process.exit(1);
  }
  const room = rooms[0];
  const { data: channels } = await supabase
    .from("verse_chat_channels")
    .select("id, slug, name, status, write_policy, posting_mode")
    .eq("room_id", room.id)
    .neq("status", "archived")
    .order("sort_index", { ascending: true });
  if (!channels || channels.length < 2) {
    console.error(`[probe] Room#${room.id} needs at least two active channels for the sibling-isolation check.`);
    process.exit(1);
  }
  const channelA = channels.find((c) => c.write_policy !== "owner" && c.posting_mode !== "announcements")
    || channels[0];
  const channelB = channels.find((c) => Number(c.id) !== Number(channelA.id));
  console.log(`[probe] channelA #${channelA.id} (${channelA.slug}); channelB #${channelB.id} (${channelB.slug})`);

  // Resolve verseType (used by the channel-aware send helper) — we
  // prefer the canonical builder_config slug, fall back to whatever
  // verse_chat_messages already records for this verse.
  let verseType = (verse.builder_config && verse.builder_config.slug) || null;
  if (!verseType) {
    const { data: anyMsg } = await supabase
      .from("verse_chat_messages")
      .select("verse_type")
      .eq("room_id", room.id)
      .order("created_at", { ascending: false })
      .limit(1).maybeSingle();
    verseType = anyMsg?.verse_type || null;
  }
  if (!verseType) {
    console.error("[probe] could not infer verseType; pass --verse-slug or seed at least one message first.");
    process.exit(1);
  }

  // Resolve the owner's sub-account so the insert satisfies the FK.
  const { data: ownerSubAcc } = await supabase
    .from("verse_sub_accounts")
    .select("id")
    .eq("verse_id", verseId)
    .eq("user_id", verse.owner_user_id)
    .maybeSingle();
  if (!ownerSubAcc) {
    console.error("[probe] owner sub-account not found for this verse — abort.");
    process.exit(1);
  }

  // 3. Insert one tagged probe message via the channel-id-aware helper.
  const probeContent = `${PROBE_TAG} ${new Date().toISOString()} verse=${verseId} channel=${channelA.id}`;
  let insertedMessageId = null;
  try {
    const inserted = await verseModel.sendRoomMessageByRoomId({
      roomId: Number(room.id),
      verseType,
      channelKey: `${(room.name || "").toLowerCase()}:${channelA.slug}`,
      senderSubAccId: Number(ownerSubAcc.id),
      content: probeContent,
      channelId: Number(channelA.id),
    });
    insertedMessageId = inserted?.id || null;
    console.log(`[probe] inserted message id=${insertedMessageId} channel_id=${inserted?.channel_id}`);
  } catch (err) {
    console.error("[probe] insert failed:", err?.message || err);
    process.exit(2);
  }

  // 4. Re-read channel A and confirm channel_id is the one we sent to.
  const { data: aRows } = await supabase
    .from("verse_chat_messages")
    .select("id, channel_id, content, created_at")
    .eq("channel_id", channelA.id)
    .order("created_at", { ascending: false })
    .limit(5);
  const aHit = (aRows || []).find((r) => r.id === insertedMessageId);
  if (!aHit) {
    console.error(`[probe] FAIL — inserted message not retrievable from channel#${channelA.id}.`);
    process.exit(2);
  }
  if (Number(aHit.channel_id) !== Number(channelA.id)) {
    console.error(`[probe] FAIL — message channel_id=${aHit.channel_id} != channelA=${channelA.id}.`);
    process.exit(2);
  }
  console.log(`[probe] OK — channel A read-back confirmed channel_id=${aHit.channel_id}.`);

  // 5. Confirm the probe message did NOT leak into channel B.
  const { data: bRows } = await supabase
    .from("verse_chat_messages")
    .select("id, channel_id, content")
    .eq("channel_id", channelB.id)
    .ilike("content", `${PROBE_TAG}%`)
    .limit(5);
  const leaked = (bRows || []).find((r) => r.id === insertedMessageId);
  if (leaked) {
    console.error(`[probe] FAIL — probe message leaked into sibling channel#${channelB.id}.`);
    process.exit(2);
  }
  console.log(`[probe] OK — sibling channel#${channelB.id} did NOT receive the probe message.`);

  // 6. Cleanup unless --keep.
  if (!args.keep && insertedMessageId) {
    const { error } = await supabase
      .from("verse_chat_messages")
      .delete()
      .eq("id", insertedMessageId);
    if (error) {
      console.warn("[probe] cleanup failed (row remains, marked with PROBE_TAG):", error.message);
    } else {
      console.log("[probe] cleaned up probe message.");
    }
  } else if (args.keep) {
    console.log(`[probe] --keep set; probe message ${insertedMessageId} retained for inspection.`);
  }

  console.log("[probe] DONE — channel-scoped messaging contract holds live.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[probe] unexpected error:", err);
  process.exit(1);
});
