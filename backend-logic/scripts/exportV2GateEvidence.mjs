#!/usr/bin/env node
// Translation Layer V2 — export the LIVE state of the gate Verses as browser
// evidence, for all three recipes.
//
// Read-only. It pulls what each recipe's server-side runtime actually projects
// for each generated Verse — the resolved Design Studio presentation, the
// structural layout, the identity, and whatever containers exist — and writes it
// verbatim.
//
// What is DIFFERENT from V1's export, and why it matters: V1 wrote only the
// fields the Reader stabilization fixture happened to accept as overrides, so
// the screenshots showed the base fixture's Verse name and the base fixture's
// curator. This writes the WHOLE projection for each Verse, so the evidence spec
// can answer every request from live data and take nothing from a base fixture.
//
//   node scripts/exportV2GateEvidence.mjs 227 228 229 230 231 232 233 234 235

import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { designStudioService } from "../verseArch/designStudio/designStudioService.js";
import {
  getReaderRuntimeProjection,
  listReaderWorks,
} from "../verseArch/recipes/readerRuntimeService.js";
import { resolveReaderLayoutSelection } from "../verseArch/reader/layoutSelection.js";
import {
  getShowcaseRuntimeProjection,
  listShowcaseWorks,
  resolveShowcaseRuntimeAuthority,
} from "../verseArch/recipes/showcaseRuntimeService.js";
import { resolveShowcaseLayoutSelection } from "../verseArch/showcase/layoutSelection.js";
import { resolveChannelHubLayoutSelection } from "../verseArch/channelHub/layoutSelection.js";
import { getChannelHubWallSummary } from "../verseArch/channelHub/wall/wallSummaryService.js";
import * as verseModel from "../verseArch/verseModel.js";
import { supabase } from "../shared/db.js";

const verseIds = process.argv.slice(2).map(Number).filter(Boolean);
if (verseIds.length === 0) {
  console.error("Usage: node scripts/exportV2GateEvidence.mjs <verseId> [...]");
  process.exit(2);
}

const OUT = new URL(
  "../../rora-frontend/tests/visual/translation-v2-gate.fixture.json",
  import.meta.url,
).pathname;

const verses = [];

for (const verseId of verseIds) {
  // `includeTerminal` so an archived gate Verse can still be exported for a
  // post-hoc look. It does not make an archived Verse servable — nothing here
  // serves anything.
  const verse = await verseModel.fetchVerseById(verseId, { includeTerminal: true });
  if (!verse) {
    console.error(`verse ${verseId} not found`);
    process.exit(1);
  }
  const { data: instance } = await supabase
    .from("verse_recipe_instances")
    .select("*")
    .eq("verse_id", verseId)
    .eq("status", "active")
    .maybeSingle();

  const recipeKey = instance?.recipe_key || null;
  const ownerUserId = verse.owner_user_id;
  const presentation = await designStudioService.runtimePresentation({ verseId });

  const base = {
    verseId,
    slug: verse.slug,
    status: verse.status,
    recipeKey,
    name: verse.compiled_payload?.name || verse.slug,
    tagline: verse.builder_config?.tagline || null,
    description: verse.builder_config?.description || null,
    defaultSurface: verse.compiled_payload?.manifest?.runtime?.defaultSurface || null,
    presentationSurfaces: presentation?.surfaces || null,
    presentationKey: presentation?.presentationKey || null,
  };

  if (recipeKey === "reader") {
    const runtime = await getReaderRuntimeProjection({ verseId, userId: ownerUserId });
    const { works } = await listReaderWorks({ verseId, userId: ownerUserId });
    verses.push({
      ...base,
      layoutKey: resolveReaderLayoutSelection({ instance }),
      runtime,
      works,
      // What the doctrine claims, measured: every generated container is a
      // draft the public cannot see.
      containerCount: works.length,
      publicWorkCount: works.filter((w) => String(w.visibility || "").toLowerCase() === "public").length,
    });
    console.log(`${verse.slug.padEnd(26)} reader        ${resolveReaderLayoutSelection({ instance })}  `
      + `${works.length} drafts  ${Object.keys(presentation?.surfaces || {}).length} surfaces`);
    continue;
  }

  if (recipeKey === "showcase_wall") {
    const runtime = await getShowcaseRuntimeProjection({ verseId, userId: ownerUserId });
    const context = await resolveShowcaseRuntimeAuthority({ verseId, userId: ownerUserId });
    const { works } = await listShowcaseWorks(context, {});
    verses.push({
      ...base,
      layoutKey: resolveShowcaseLayoutSelection({ instance }),
      runtime,
      works,
      containerCount: 0,
      publicWorkCount: works.filter((w) => String(w.visibility || "").toLowerCase() === "public").length,
    });
    console.log(`${verse.slug.padEnd(26)} showcase_wall ${resolveShowcaseLayoutSelection({ instance })}  `
      + `${works.length} works  ${Object.keys(presentation?.surfaces || {}).length} surfaces`);
    continue;
  }

  if (recipeKey === "channel_hub") {
    const wall = await getChannelHubWallSummary({
      verseId, actorUserId: ownerUserId, limit: 40,
    }).catch((error) => ({ error: error?.code || String(error?.message || error) }));
    const { data: channels } = await supabase
      .from("verse_chat_channels")
      .select("id, room_id, slug, name, kind, sort_index, status, recipe_origin_kind")
      .eq("verse_id", verseId)
      .eq("status", "active")
      .order("sort_index", { ascending: true });
    verses.push({
      ...base,
      layoutKey: resolveChannelHubLayoutSelection({ instance }),
      wall,
      channels: channels || [],
      containerCount: (channels || []).length,
      // Containers yes, contents no — the number that proves it.
      // `verse_chat_messages` has no `verse_id`; it is scoped by `channel_id`,
      // so the count is taken across this Verse's own channels.
      messageCount: await (async () => {
        const ids = (channels || []).map((entry) => entry.id);
        if (ids.length === 0) return 0;
        const { count } = await supabase
          .from("verse_chat_messages")
          .select("id", { count: "exact", head: true })
          .in("channel_id", ids);
        return count ?? null;
      })().catch(() => null),
    });
    console.log(`${verse.slug.padEnd(26)} channel_hub   ${resolveChannelHubLayoutSelection({ instance })}  `
      + `${(channels || []).length} channels  ${Object.keys(presentation?.surfaces || {}).length} surfaces`);
    continue;
  }

  console.error(`verse ${verseId} has no recognised recipe instance (${recipeKey})`);
  process.exit(1);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify({ exportedAt: new Date().toISOString(), verses }, null, 2)}\n`);
console.log(`\nWrote ${OUT}`);
