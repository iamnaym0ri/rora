// Read-only (BEGIN TRANSACTION READ ONLY): iMac cross-check §3.2 (PS-SAFE-API-002/010).
// (1) media job status and skip-reason breakdown by subject type; (2) gate blocks on
// rora_posts by mode (observe would publish held content); (3) gate-held subjects that
// still have no media job (stranded holds after a swallowed enqueue). Counts only;
// reasons are system codes, filtered to a safe shape.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const SAFE = `CASE WHEN r ~ '^[a-z_:]{1,60}$' THEN r ELSE 'other' END`;
const out = await withReadOnly(async (q) => ({
  jobsByStatus: await q("moderation_media_jobs: status x subject_type",
    `SELECT status, subject_type, count(*)::int n FROM moderation_media_jobs GROUP BY 1,2 ORDER BY 1,2`),
  skipReasons: await q("moderation_media_jobs skipped: reason x subject_type",
    `SELECT subject_type, ${SAFE} reason, count(*)::int n FROM (
       SELECT subject_type, coalesce(result->>'reason', result->'mediaSafety'->>'reason', result->>'action', 'none') r
       FROM moderation_media_jobs WHERE status = 'skipped') s GROUP BY 1,2 ORDER BY 1,3 DESC`),
  failedJobs: await q("moderation_media_jobs failed: count",
    `SELECT count(*)::int n FROM moderation_media_jobs WHERE status = 'failed'`),
  postGateModes: await q("rora_posts gate blocks by mode",
    `SELECT coalesce(metadata->'moderationGate'->>'gateMode', 'enforce') mode,
            (metadata->'moderationGate'->'hold') = 'true'::jsonb held,
            count(*)::int n, min(created_at)::date first_at, max(created_at)::date last_at
       FROM rora_posts WHERE metadata ? 'moderationGate' GROUP BY 1,2 ORDER BY 1,2`),
  postsWithMediaSince26Sep: await q("rora_posts with media since policy v1.1.0 activation, by gate block presence",
    `SELECT (metadata ? 'moderationGate') has_gate_block, count(*)::int n FROM rora_posts
      WHERE created_at >= '2026-09-26' AND media IS NOT NULL AND media::text NOT IN ('null','{}','[]','""')
      GROUP BY 1`),
  postsSinceGate: await q("rora_posts created since the publication gate migration (23 Sep): count",
    `SELECT count(*)::int n FROM rora_posts WHERE created_at >= '2026-09-23'`),
  stateGateBlocks: await q("moderation_subject_state rows carrying a publicationGate block, by hold and mode",
    `SELECT subject_type, coalesce(metadata->'publicationGate'->>'gateMode', 'enforce') mode,
            (metadata->'publicationGate'->'hold') = 'true'::jsonb held, count(*)::int n
       FROM moderation_subject_state WHERE metadata ? 'publicationGate' GROUP BY 1,2,3 ORDER BY 1,2,3`),
  strandedHolds: await q("gate-held subjects (pending_review) with media checks but no media job",
    `SELECT s.subject_type, count(*)::int n FROM moderation_subject_state s
      WHERE s.decision_state = 'pending_review'
        AND (s.metadata->'publicationGate'->'checks'->'media'->>'required') = 'true'
        AND NOT EXISTS (SELECT 1 FROM moderation_media_jobs j
                         WHERE j.subject_type = s.subject_type AND j.subject_id = s.subject_id)
      GROUP BY 1 ORDER BY 1`),
  gateHeldWithMedia: await q("gate-held subjects (pending_review) with media checks, total",
    `SELECT s.subject_type, count(*)::int n FROM moderation_subject_state s
      WHERE s.decision_state = 'pending_review'
        AND (s.metadata->'publicationGate'->'checks'->'media'->>'required') = 'true'
      GROUP BY 1 ORDER BY 1`),
}));
fs.writeFileSync(new URL("./d2-media-gates-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.result, null, 1));
