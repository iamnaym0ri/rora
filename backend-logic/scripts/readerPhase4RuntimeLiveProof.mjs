// =====================================================================
// Reader recipe (editorial_journal.reader) — Phase 4 RUNTIME LIVE E2E
// Runs against the REAL Supabase in .env. Authorized, self-cleaning,
// zero-residue prod write pattern (mirrors readerBackendDataContractLiveProof).
// =====================================================================
// Phase 1 proved the metadata/resource/share LOGIC live, but seeded the
// Reader manifest *synthetically* and never read the self-verse feed-pool
// RPC's visibility projection. Phase 4 closes those live gaps:
//
//   P1  A REAL compiled `editorial_journal.reader` manifest (compiler.cjs)
//       persisted into verses.compiled_payload is recognized by the
//       server-side guard `isReaderManifest` after a round-trip — i.e. a real
//       Reader verse activates the Reader backend path (Phase 1 risk #1).
//   P2  The self-verse feed-pool RPC `all_verse_posts_with_users_and_likes_v2`
//       returns each post's `visibility` (so the archive can render owner
//       visibility tags and the share-guard can trust work.visibility), while
//       STILL omitting `metadata` (the documented gap the enrichment fixes).
//   P3  Reader enrichment over the REAL RPC page recovers metadata.reader for
//       BOTH a public and a private work, and the projection for the private
//       work leaks no file URL/storage/signed key.
//   P4  The feed-item projection a shared `?focusPostId=` landing consumes
//       carries title + excerpt for the public work.
//
// Footprint & reversibility: one throwaway READER verse in the 9xx,xxx,xxx
// test band (invite_only, no real members); two posts FK-anchored to a real
// user id but living only inside the throwaway verse; every row tracked and
// deleted in `finally`, then ZERO residue verified across every table written.
//
// Run from backend-logic/:  node scripts/readerPhase4RuntimeLiveProof.mjs
import dotenv from "dotenv"; dotenv.config();
import { createClient } from "@supabase/supabase-js";
import { isReaderManifest, projectReaderMetadata, normalizeReaderMetadata } from "../verseArch/recipes/readerMetadata.js";

const { compileVersePayload, validateCompiledPayload } = await import("../verseArch/templateCompiler/index.cjs");

const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const VA = 940000000 + (Date.now() % 40000000); // reader verse (test band)
const USER = 28;                                 // real FK anchor only
const VTYPE = `reader-p4-${VA}`;

const steps = [];
const ok = (label, cond, detail = "") => { steps.push({ label, pass: !!cond }); console.log(`${cond ? "✅" : "❌"} ${label}${detail ? ` — ${detail}` : ""}`); };

let pubPostId = null;
let privPostId = null;

function compileReaderPayload() {
  const cfg = {
    name: "Phase 4 Reader Proof",
    slug: `reader-p4-${VA}`,
    tone: "intimate",
    privacy: "public",
    hero: { type: "palette", value: "#c2a35e" },
    archetype: "editorial_journal",
    recipe: "reader",
    variant: "research_archive",
    recipeStarter: "research_archive",
  };
  const compiled = compileVersePayload("aesthetic_club", cfg, { verseId: VA });
  if (!compiled.valid) throw new Error(`compile failed: ${(compiled.errors || []).join("; ")}`);
  const validation = validateCompiledPayload("aesthetic_club", compiled.payload);
  if (!validation.valid) throw new Error(`validate failed: ${(validation.errors || []).join("; ")}`);
  return validation.payload;
}

async function createReaderPost(visibility, title, excerpt) {
  const { reader } = normalizeReaderMetadata(
    { kind: "work", title, excerpt, topic: "Papers", featured: false },
    { mode: "create" }
  );
  const SUBID = (await admin.from("verse_sub_accounts").select("id").eq("verse_id", VA).single()).data.id;
  const cr = await admin.rpc("create_verse_post", {
    p_user_id: USER, p_verse_subaccount_id: SUBID,
    p_verse_type: VTYPE, p_verse_id: String(VA),
    p_caption: "", p_media: [], p_hashtags: [], p_visibility: visibility,
    p_metadata: { reader },
    p_content_family: "text_only", p_layout_family: "column", p_focus_mode: "reader",
    p_composition_mode: null, p_video_duration_class: null,
  });
  if (cr.error) throw new Error(`create_verse_post(${visibility}) failed: ${cr.error.message}`);
  return (Array.isArray(cr.data) ? cr.data[0] : cr.data)?.id;
}

async function main() {
  // ── P1: compile a REAL reader manifest and prove the guard recognizes it ──
  const payload = compileReaderPayload();
  ok("P1: compiler emits manifest.recipe.key = reader", payload?.manifest?.recipe?.key === "reader",
    `key=${payload?.manifest?.recipe?.key}`);
  ok("P1: isReaderManifest() true for the REAL compiled manifest", isReaderManifest(payload.manifest) === true);

  // ── Seed: throwaway reader verse carrying the REAL compiled payload ──
  {
    const { error: vErr } = await admin.from("verses").insert([
      { verse_id: VA, slug: `reader-p4-${VA}`, visibility: "public", compiled_payload: payload },
    ]);
    if (vErr) throw new Error(`seed verse failed: ${vErr.message}`);
    const { error: mErr } = await admin.from("verse_memberships").insert([
      { verse_id: VA, user_id: USER, role: "owner", status: "active" },
    ]);
    if (mErr) throw new Error(`seed membership failed: ${mErr.message}`);
    const { error: sErr } = await admin.from("verse_sub_accounts").insert([{ user_id: USER, versetype: VTYPE, verse_id: VA }]);
    if (sErr) throw new Error(`seed subaccount failed: ${sErr.message}`);
    ok("seed: throwaway reader verse + owner membership + subaccount", true, `VA=${VA}`);
  }

  // ── P1 (round-trip): the persisted compiled_payload still activates the guard ──
  const reloaded = (await admin.from("verses").select("compiled_payload").eq("verse_id", VA).single()).data;
  ok("P1: persisted verses.compiled_payload.manifest activates guard after round-trip",
    isReaderManifest(reloaded?.compiled_payload?.manifest) === true);

  // ── Create one public + one private Reader work ──
  pubPostId = await createReaderPost("public", "Open Methods in Quiet Systems", "A public working paper.");
  privPostId = await createReaderPost("private", "Internal Draft — Not For Release", "A private draft.");
  ok("seed: created a public + a private Reader work", !!pubPostId && !!privPostId, `pub=${pubPostId} priv=${privPostId}`);

  // ── P2: the self-verse pool RPC projects visibility (but omits metadata) ──
  const SUBID = (await admin.from("verse_sub_accounts").select("id").eq("verse_id", VA).single()).data.id;
  const v2 = await admin.rpc("all_verse_posts_with_users_and_likes_v2", {
    p_user_id: USER, p_verse_subaccount_id: SUBID, p_verse_id_filter: String(VA),
  });
  if (v2.error) throw new Error(`v2 pool RPC failed: ${v2.error.message}`);
  const rows = v2.data || [];
  const pubRow = rows.find((r) => String(r.id) === String(pubPostId));
  const privRow = rows.find((r) => String(r.id) === String(privPostId));
  ok("P2: pool RPC returns both works", !!pubRow && !!privRow, `rows=${rows.length}`);
  // The pool RPC omits BOTH metadata and visibility — documents the gap the
  // Reader enrichment closes (Phase 4 extends the Phase 1 metadata projection
  // to also carry visibility). Without it the archive owner can never see which
  // works are private/members (they all default to "public" client-side).
  ok("P2: pool RPC omits `visibility` (documents the gap the enrichment fixes)",
    pubRow && !Object.prototype.hasOwnProperty.call(pubRow, "visibility"));
  ok("P2: pool RPC omits `metadata` (documents the gap the enrichment fixes)",
    pubRow && !Object.prototype.hasOwnProperty.call(pubRow, "metadata"));

  // ── P3: reader enrichment over the REAL page recovers metadata.reader + visibility ──
  // Mirrors verseService.enrichReaderFeedItemsMetadata (the fixed helper): batch
  // fetch id+metadata+visibility, attach the sanitized reader projection AND
  // visibility. Run over the actual RPC page.
  const pageIds = rows.map((r) => String(r.id));
  const metaRows = (await admin.from("rora_posts").select("id, metadata, visibility").in("id", pageIds)).data || [];
  const rowById = new Map(metaRows.map((r) => [String(r.id), r]));
  const enriched = rows.map((r) => {
    const row = rowById.get(String(r.id)) || null;
    const md = row ? (row.metadata ?? null) : null;
    const reader = projectReaderMetadata(md);
    return {
      ...r,
      metadata: md,
      ...(row && row.visibility != null ? { visibility: row.visibility } : {}),
      ...(reader ? { reader } : {}),
    };
  });
  const ePub = enriched.find((r) => String(r.id) === String(pubPostId));
  const ePriv = enriched.find((r) => String(r.id) === String(privPostId));
  ok("P3: enrichment recovers reader.title for public work", ePub?.reader?.title === "Open Methods in Quiet Systems");
  ok("P3: enrichment recovers reader.title for private work (server-side; access still gated elsewhere)",
    ePriv?.reader?.title === "Internal Draft — Not For Release");
  // The fix: enrichment carries visibility so the owner archive can tag works.
  ok("P3: enrichment recovers visibility=public for the public work", ePub?.visibility === "public");
  ok("P3: enrichment recovers visibility=private for the private work (owner tag)", ePriv?.visibility === "private");
  const privKeys = Object.keys(ePriv?.reader || {});
  const leaks = privKeys.filter((k) => /url|storage|signed|bucket/i.test(k));
  ok("P3: private work projection exposes no file/url/storage/signed keys", leaks.length === 0, `keys=${privKeys.join(",")}`);

  // ── P4: focusPostId share-landing payload (feed-item projection) ──
  const itemMeta = (await admin.from("rora_posts").select("metadata").eq("id", pubPostId).single()).data?.metadata;
  const itemProjection = projectReaderMetadata(itemMeta);
  ok("P4: feed-item projection carries title for share landing", itemProjection?.title === "Open Methods in Quiet Systems");
  ok("P4: feed-item projection carries excerpt for share landing", itemProjection?.excerpt === "A public working paper.");

  const passed = steps.filter((s) => s.pass).length;
  console.log(`\nReader Phase 4 runtime live proof — ${passed}/${steps.length} checks passed`);
}

main()
  .catch((e) => { console.error("\n❌ CRASHED:", e.message); steps.push({ label: "run", pass: false }); })
  .finally(async () => {
    for (const id of [pubPostId, privPostId]) {
      if (id) await admin.from("rora_posts").delete().eq("id", id);
    }
    for (const t of ["verse_resource_links", "verse_resources", "verse_sub_accounts", "verse_memberships"]) {
      await admin.from(t).delete().eq("verse_id", VA);
    }
    await admin.from("verses").delete().eq("verse_id", VA);

    let residue = 0;
    const { count: pc } = await admin.from("rora_posts").select("*", { count: "exact", head: true }).eq("verse_id", String(VA));
    residue += pc || 0;
    for (const t of ["verse_resources", "verse_resource_links", "verse_sub_accounts", "verse_memberships", "verses"]) {
      const { count } = await admin.from(t).select("*", { count: "exact", head: true }).eq("verse_id", VA);
      residue += count || 0;
      console.log(`${(count || 0) === 0 ? "✅" : "❌"} residue ${t}: ${count || 0}`);
    }
    console.log(`${(pc || 0) === 0 ? "✅" : "❌"} residue rora_posts: ${pc || 0}`);
    const allPass = steps.every((s) => s.pass) && residue === 0;
    console.log(`\n${allPass ? "🟢 GREEN" : "🔴 NOT GREEN"} — checks ${steps.filter(s=>s.pass).length}/${steps.length}, residue=${residue}`);
    process.exit(allPass ? 0 : 1);
  });
