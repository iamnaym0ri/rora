#!/usr/bin/env node
// RECONCILE THE MEDIA FENCE WITH WHAT THE POSTS ACTUALLY SAY.
//
//   node scripts/reconcileMediaRestrictions.mjs --dry-run
//   node scripts/reconcileMediaRestrictions.mjs --limit=500
//   node scripts/reconcileMediaRestrictions.mjs --since=2026-01-01
//
// `recordPostMediaRestriction` writes the fence on the create and update paths
// and deliberately never throws, so a write that fails leaves a classified post
// with unfenced bytes. It logs and names this script; this is the repair.
//
// It is also the BACKFILL. Posts marked before Phase 7.5 have
// `metadata.contentWarning` and no fence row, because no fence existed. Their
// bytes are reachable by URL until this has run over them.
//
// BOUNDED AND RESTARTABLE, by design rather than by aspiration: it walks posts
// in id order in pages, prints the last id it finished, and takes `--after` to
// resume there. Nothing is held in memory across pages and re-running over the
// same range is a no-op, because the recorder rewrites a post's rows wholesale.
//
// IT RELABELS NOTHING. It reads each post's existing classification and makes
// the fence agree with it. A post with no mark gets no row; a post whose mark
// was removed has its rows dropped. This script never decides that something is
// mature — it only makes the byte gate consistent with a decision already made.

import { supabase } from "../shared/db.js";
import { classifyContent } from "../roraArch/contracts/contentEligibility.js";
import { recordPostMediaRestriction, objectsForPost } from "../mediaArch/mediaRestrictions.js";

const args = new Map(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, "").split("=");
  return [k, v ?? true];
}));
const dryRun = args.has("dry-run");
const pageSize = Math.min(1000, Math.max(1, Number(args.get("page")) || 200));
const limit = Number(args.get("limit")) || Infinity;
const since = args.get("since") || null;
let after = Number(args.get("after")) || 0;

let scanned = 0;
let classified = 0;
let fenced = 0;
let failed = 0;
let lastId = after;

console.log(JSON.stringify({
  action: "reconcile_media_restrictions", dryRun, pageSize,
  limit: limit === Infinity ? null : limit, since, after,
}));

try {
  for (;;) {
    if (scanned >= limit) break;
    let query = supabase
      .from("rora_posts")
      .select("id, media, metadata")
      .gt("id", lastId)
      .order("id", { ascending: true })
      .limit(Math.min(pageSize, limit - scanned));
    if (since) query = query.gte("created_at", since);

    const { data, error } = await query;
    if (error) throw error;
    if (!data?.length) break;

    for (const post of data) {
      lastId = Number(post.id);
      scanned += 1;
      const classification = classifyContent(post.metadata).effective;
      if (classification === "general") {
        // Still reconciled: a post whose mark was removed must lose its rows.
        // The recorder's delete-then-write makes that the same call.
        if (!dryRun) {
          const result = await recordPostMediaRestriction(post.id, classification, post);
          if (!result.ok) failed += 1;
        }
        continue;
      }
      classified += 1;
      const objects = objectsForPost(post);
      if (dryRun) {
        console.log(JSON.stringify({ postId: post.id, classification, objects: objects.length }));
        fenced += objects.length;
        continue;
      }
      const result = await recordPostMediaRestriction(post.id, classification, post);
      if (result.ok) fenced += result.restricted;
      else failed += 1;
    }

    console.log(JSON.stringify({ progress: { scanned, classified, fenced, failed, lastId } }));
  }

  console.log(JSON.stringify({
    done: true, dryRun, scanned, classified, fenced, failed, lastId,
    resumeWith: `--after=${lastId}`,
  }));
  // A failed write is not a successful reconcile. Exit non-zero so a scheduled
  // run cannot look clean in a log nobody reads.
  process.exitCode = failed ? 1 : 0;
} catch (error) {
  console.error(JSON.stringify({ done: false, error: String(error?.message || error), lastId, resumeWith: `--after=${lastId}` }));
  process.exitCode = 1;
}
