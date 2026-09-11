#!/usr/bin/env node
// Translation Layer V1 — export the LIVE state of the gate Verses as a browser
// fixture.
//
// Read-only. It pulls what the server actually projects for each generated
// Verse — the resolved Design Studio presentation, the structural layout, the
// published works and the curator profile — and writes it in the exact shapes
// `reader-stabilization.fixture.ts` already accepts.
//
// The point is that the screenshots are not of invented content. They are the
// real Reader roots, rendering the real generated archive, under the real
// applied presentation, so "it renders and the three look different" is
// evidence rather than assertion.
//
//   node scripts/exportTranslationGateEvidence.mjs 218 219 220

import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { designStudioService } from "../verseArch/designStudio/designStudioService.js";
import {
  getReaderRuntimeProjection,
  listReaderWorks,
} from "../verseArch/recipes/readerRuntimeService.js";
import { resolveReaderLayoutSelection } from "../verseArch/reader/layoutSelection.js";
import { supabase } from "../shared/db.js";

const verseIds = process.argv.slice(2).map(Number).filter(Boolean);
if (verseIds.length === 0) {
  console.error("Usage: node scripts/exportTranslationGateEvidence.mjs <verseId> [...]");
  process.exit(2);
}

const OUT = new URL(
  "../../rora-frontend/tests/visual/translation-gate.fixture.json",
  import.meta.url,
).pathname;

const archives = [];

for (const verseId of verseIds) {
  const { data: verse } = await supabase
    .from("verses")
    .select("verse_id, slug, owner_user_id, compiled_payload")
    .eq("verse_id", verseId)
    .maybeSingle();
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

  const runtime = await getReaderRuntimeProjection({
    verseId,
    userId: verse.owner_user_id,
  });
  const { works } = await listReaderWorks({ verseId, userId: verse.owner_user_id });
  const presentation = await designStudioService.runtimePresentation({ verseId });

  archives.push({
    verseId,
    slug: verse.slug,
    name: verse.compiled_payload?.name || verse.slug,
    layoutKey: resolveReaderLayoutSelection({ instance }),
    archiveDisplayName: runtime.identity.verseTitle,
    tagline: runtime.identity.description,
    curator: {
      displayName: runtime.identity.curator.displayName,
      bio: runtime.identity.curator.bio,
    },
    presentationSurfaces: presentation?.surfaces || null,
    // Passed straight to `worksOverride`, so the fixture's own runtime shape is
    // preserved exactly — no reshaping, no invented fields.
    works,
  });

  console.log(
    `${verse.slug.padEnd(26)} ${resolveReaderLayoutSelection({ instance })}  `
    + `${works.length} works  ${Object.keys(presentation?.surfaces || {}).length} surfaces`,
  );
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify({ exportedAt: new Date().toISOString(), archives }, null, 2)}\n`);
console.log(`\nWrote ${OUT}`);
