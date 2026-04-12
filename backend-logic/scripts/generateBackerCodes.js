/**
 * Batch Backer Claim Code Generator
 *
 * Generates unique backer codes, stores only hashes in DB,
 * and exports raw codes for Kickstarter fulfillment.
 *
 * Usage:
 *   node backend-logic/scripts/generateBackerCodes.js --count=50
 *   node backend-logic/scripts/generateBackerCodes.js --count=50 --tier=kickstarter_gradient
 *   node backend-logic/scripts/generateBackerCodes.js --count=50 --format=csv
 *   node backend-logic/scripts/generateBackerCodes.js --count=50 --dry-run
 *
 * Options:
 *   --count=N         Number of codes to generate (required)
 *   --tier=TIER       Badge tier (default: kickstarter_gradient)
 *   --source=SOURCE   Grant source (default: kickstarter_code_v1)
 *   --format=FORMAT   Output format: json or csv (default: json)
 *   --output=PATH     Output file path (default: stdout)
 *   --dry-run         Preview without inserting into DB
 */

import dotenv from "dotenv";
dotenv.config();

import crypto from "crypto";
import fs from "fs";
import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";

function readFlag(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

/**
 * Generate a human-friendly unique code.
 * Format: RORA-XXXX-XXXX-XXXX (16 chars + separators)
 * Uses uppercase alphanumeric, avoids ambiguous chars (0/O, 1/I/L).
 */
function generateRawCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const segments = [];
  for (let s = 0; s < 3; s++) {
    let segment = "";
    for (let i = 0; i < 4; i++) {
      const idx = crypto.randomInt(0, alphabet.length);
      segment += alphabet[idx];
    }
    segments.push(segment);
  }
  return `RORA-${segments.join("-")}`;
}

function normalizeCode(raw) {
  return String(raw || "").trim().toUpperCase().replace(/[\s\-]/g, "");
}

function hashCode(normalizedCode) {
  return crypto.createHash("sha256").update(normalizedCode).digest("hex");
}

async function main() {
  const count = parseInt(readFlag("count"), 10);
  const tier = readFlag("tier") || "kickstarter_gradient";
  const source = readFlag("source") || "kickstarter_code_v1";
  const format = (readFlag("format") || "json").toLowerCase();
  const outputPath = readFlag("output") || "";
  const dryRun = hasFlag("dry-run");

  if (!count || count < 1 || count > 10000) {
    logger.error({ context: "generateBackerCodes" }, "Missing or invalid --count (1-10000).");
    process.exit(1);
  }

  logger.info({ context: "generateBackerCodes", count, tier, source, format, dryRun }, "Generating backer codes...");

  const codes = [];
  const seenHashes = new Set();

  for (let i = 0; i < count; i++) {
    let raw, normalized, hash;
    // Ensure uniqueness within batch
    do {
      raw = generateRawCode();
      normalized = normalizeCode(raw);
      hash = hashCode(normalized);
    } while (seenHashes.has(hash));

    seenHashes.add(hash);
    codes.push({
      raw,
      normalized,
      hash,
      prefix: normalized.slice(0, 4),
      last4: normalized.slice(-4),
    });
  }

  if (dryRun) {
    logger.info({ context: "generateBackerCodes", count: codes.length }, "Dry run — codes generated but not inserted.");
  } else {
    // Insert hashes into DB in batches of 100
    const batchSize = 100;
    let inserted = 0;
    for (let i = 0; i < codes.length; i += batchSize) {
      const batch = codes.slice(i, i + batchSize).map((c) => ({
        code_hash: c.hash,
        code_prefix: c.prefix,
        code_last4: c.last4,
        badge_tier: tier,
        grant_source: source,
        status: "active",
      }));

      const { error } = await supabase
        .from("backer_claim_codes")
        .insert(batch);

      if (error) {
        logger.error({ err: error, context: "generateBackerCodes", batchStart: i }, "Failed to insert code batch");
        process.exit(1);
      }
      inserted += batch.length;
    }
    logger.info({ context: "generateBackerCodes", inserted }, "Codes inserted into database.");
  }

  // Build output (raw codes for fulfillment — NEVER store these in DB)
  const outputRows = codes.map((c) => ({
    code: c.raw,
    prefix: c.prefix,
    last4: c.last4,
    tier,
    source,
  }));

  let output;
  if (format === "csv") {
    const header = "code,prefix,last4,tier,source";
    const rows = outputRows.map((r) => `${r.code},${r.prefix},${r.last4},${r.tier},${r.source}`);
    output = [header, ...rows].join("\n") + "\n";
  } else {
    output = JSON.stringify(outputRows, null, 2) + "\n";
  }

  if (outputPath) {
    fs.writeFileSync(outputPath, output, "utf-8");
    logger.info({ context: "generateBackerCodes", outputPath, count: codes.length }, "Raw codes exported to file.");
  } else {
    process.stdout.write(output);
  }
}

main().catch((error) => {
  logger.error({ err: error, context: "generateBackerCodes" }, "Code generation failed.");
  process.exit(1);
});
