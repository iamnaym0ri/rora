import "dotenv/config";
import { logger } from "../shared/logger.js";
import { normalizeSeedVerseType } from "../verseArch/seedAssetModel.js";
import { promoteEligibleSeedAssets } from "../verseArch/seedAssetPromotionService.js";

function parseArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (const arg of argv) {
    const match = arg.match(/^--([^=]+)=(.*)$/);
    if (match) out[match[1]] = match[2];
  }
  return out;
}

async function main() {
  const args = parseArgs();
  const verseType = normalizeSeedVerseType(args.verseType || process.env.VERSE_TYPE || "aesthetics");
  const batchSize = Math.max(1, Math.min(Number(args.batchSize || args.limit || 50) || 50, 200));
  const maxBatches = Math.max(1, Math.min(Number(args.maxBatches || 100) || 100, 1000));

  let created = 0;
  let alreadyPromoted = 0;
  let skipped = 0;
  let failed = 0;
  let scanned = 0;

  for (let batch = 1; batch <= maxBatches; batch += 1) {
    const results = await promoteEligibleSeedAssets({ verseType, limit: batchSize });
    if (!results.length) {
      logger.info(
        { context: "backfillSeedAssetPromotions.complete", verseType, batch, scanned, created, alreadyPromoted, skipped, failed },
        "Seed asset promotion backfill reached the end of the eligible queue"
      );
      break;
    }

    scanned += results.length;
    for (const result of results) {
      if (result?.created) created += 1;
      else if (result?.reason === "already_promoted") alreadyPromoted += 1;
      else if (result?.reason === "error") failed += 1;
      else skipped += 1;
    }

    logger.info(
      {
        context: "backfillSeedAssetPromotions.batch",
        verseType,
        batch,
        batchSize,
        returned: results.length,
        created,
        alreadyPromoted,
        skipped,
        failed,
      },
      "Seed asset promotion backfill batch completed"
    );

    if (results.length < batchSize) {
      break;
    }
  }

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  logger.error({ err, context: "backfillSeedAssetPromotions" }, "Seed asset promotion backfill failed");
  process.exitCode = 1;
});
