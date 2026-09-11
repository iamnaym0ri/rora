// Process pending self-verse media feature jobs from the CLI (ops sibling of
// the manager process endpoint). Phase 4B — Discovery Loop generic media
// features.
//
// Usage (from backend-logic/, so dotenv finds .env):
//   node scripts/processSelfVerseFeatureJobs.js               # up to 10 jobs, any verse
//   node scripts/processSelfVerseFeatureJobs.js --verse 42    # one verse only
//   node scripts/processSelfVerseFeatureJobs.js --limit 25
//
// Embedding requires EMBED_WORKER_URL; without it jobs are honestly marked
// skipped (worker_unconfigured), never faked.

import { processSelfVerseFeatureJobs } from "../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureService.js";
import * as featureModel from "../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureModel.js";
import * as embeddingAdapter from "../verseArch/selfVerseMediaFeatures/selfVerseEmbeddingAdapter.js";
import { logger } from "../shared/logger.js";

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] != null ? process.argv[i + 1] : fallback;
}

const verseId = arg("verse") != null ? Number(arg("verse")) : null;
const limit = Math.min(Math.max(1, Number(arg("limit", "10")) || 10), 25);

const deps = {
  model: featureModel,
  adapter: embeddingAdapter,
  getModerationState: async (subjectType, subjectId) => {
    const repoMod = await import("../moderationArch/moderation/repository.js");
    return repoMod.getSubjectState(subjectType, subjectId);
  },
};

const result = await processSelfVerseFeatureJobs(
  { verseId, recipeKey: null, limit, lockedBy: "cli-feature-processor" },
  deps
);
logger.info({ result, context: "processSelfVerseFeatureJobs" }, "self-verse feature job batch complete");
console.log(JSON.stringify(result));
process.exit(result.ok ? 0 : 1);
