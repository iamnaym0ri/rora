/**
 * Import Username Reservation Requests
 *
 * Reads a normalized CSV of Kickstarter backer username-reservation data and
 * upserts rows into `username_reservation_requests` (status=pending).
 *
 * Does NOT reserve usernames. Run `processUsernameReservations.js` afterwards.
 *
 * Expected CSV columns (header row required, exact names):
 *   backer_number,backer_name,email,reward_tier,preferred_username,
 *   backup_1,backup_2,backup_3,backup_4,backup_5
 *
 * `reward_tier` must be one of: username_standard, username_priority.
 * Backup columns may be blank. Values are trimmed; empty strings become null.
 *
 * Usage:
 *   node backend-logic/scripts/importUsernameReservationRequests.js --file=./kickstarter.csv
 *   node backend-logic/scripts/importUsernameReservationRequests.js --file=./kickstarter.csv --dry-run
 *   node backend-logic/scripts/importUsernameReservationRequests.js --file=./kickstarter.csv --source=kickstarter
 */

import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import { reservationRequestEmailColumns } from "../roraArch/contracts/reservationEmail.js";

function readFlag(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : "";
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

const VALID_TIERS = new Set(["username_standard", "username_priority"]);
const REQUIRED_COLUMNS = [
  "backer_number",
  "backer_name",
  "email",
  "reward_tier",
  "preferred_username",
];
const BACKUP_COLUMNS = ["backup_1", "backup_2", "backup_3", "backup_4", "backup_5"];

/**
 * Minimal RFC4180-ish CSV parser. Supports quoted fields with "" escapes and
 * both \n and \r\n line endings. No commas in unquoted fields required to be
 * escaped — standard CSV rules.
 */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (ch === "\r") continue;
    if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }
    field += ch;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => String(v || "").trim() !== ""));
}

function cleanStr(value) {
  const trimmed = String(value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

function toRow(headers, cells) {
  const obj = {};
  for (let i = 0; i < headers.length; i += 1) {
    obj[headers[i]] = cells[i] !== undefined ? cells[i] : "";
  }
  return obj;
}

async function main() {
  const filePath = readFlag("file");
  const source = readFlag("source") || "kickstarter";
  const dryRun = hasFlag("dry-run");

  if (!filePath) {
    logger.error({ context: "importUsernameReservationRequests" }, "Missing --file=<path>");
    process.exit(1);
  }
  if (!fs.existsSync(filePath)) {
    logger.error({ context: "importUsernameReservationRequests", filePath }, "CSV file not found");
    process.exit(1);
  }

  const raw = fs.readFileSync(filePath, "utf-8");
  const rows = parseCsv(raw);
  if (rows.length < 2) {
    logger.error({ context: "importUsernameReservationRequests" }, "CSV has no data rows");
    process.exit(1);
  }

  const headers = rows[0].map((h) => String(h || "").trim().toLowerCase());
  for (const col of REQUIRED_COLUMNS) {
    if (!headers.includes(col)) {
      logger.error(
        { context: "importUsernameReservationRequests", col, headers },
        "CSV missing required column",
      );
      process.exit(1);
    }
  }

  const parsed = [];
  const errors = [];

  for (let i = 1; i < rows.length; i += 1) {
    const rowObj = toRow(headers, rows[i]);
    const lineNum = i + 1;

    const backerNumRaw = cleanStr(rowObj.backer_number);
    const backerNumber = Number.parseInt(backerNumRaw || "", 10);
    if (!Number.isFinite(backerNumber) || backerNumber <= 0) {
      errors.push({ line: lineNum, reason: "invalid backer_number", value: backerNumRaw });
      continue;
    }

    const rewardTier = cleanStr(rowObj.reward_tier);
    if (!rewardTier || !VALID_TIERS.has(rewardTier)) {
      errors.push({ line: lineNum, reason: "invalid reward_tier", value: rewardTier });
      continue;
    }

    const email = cleanStr(rowObj.email);
    if (!email) {
      errors.push({ line: lineNum, reason: "missing email" });
      continue;
    }

    const preferredUsername = cleanStr(rowObj.preferred_username);
    if (!preferredUsername) {
      errors.push({ line: lineNum, reason: "missing preferred_username" });
      continue;
    }

    const backups = BACKUP_COLUMNS
      .map((col) => cleanStr(rowObj[col]))
      .filter((v) => Boolean(v));

    parsed.push({
      source,
      reward_tier: rewardTier,
      kickstarter_backer_number: backerNumber,
      kickstarter_backer_name: cleanStr(rowObj.backer_name),
      ...reservationRequestEmailColumns(email.toLowerCase()),
      preferred_username: preferredUsername,
      backup_usernames: backups,
      status: "pending",
    });
  }

  logger.info(
    {
      context: "importUsernameReservationRequests",
      total: rows.length - 1,
      accepted: parsed.length,
      errors: errors.length,
      dryRun,
    },
    "CSV parsed",
  );

  for (const e of errors) {
    logger.warn({ context: "importUsernameReservationRequests.row", ...e }, "Skipped row");
  }

  if (dryRun) {
    logger.info({ context: "importUsernameReservationRequests" }, "Dry run — not inserting");
    return;
  }

  if (parsed.length === 0) {
    logger.warn({ context: "importUsernameReservationRequests" }, "No valid rows to import");
    return;
  }

  // Upsert on (source, kickstarter_backer_number, reward_tier).
  const { data, error } = await supabase
    .from("username_reservation_requests")
    .upsert(parsed, { onConflict: "source,kickstarter_backer_number,reward_tier" })
    .select("id");

  if (error) {
    logger.error({ err: error, context: "importUsernameReservationRequests" }, "Upsert failed");
    process.exit(1);
  }

  logger.info(
    { context: "importUsernameReservationRequests", inserted: (data || []).length },
    "Import complete",
  );
}

main().catch((err) => {
  logger.error({ err, context: "importUsernameReservationRequests" }, "Import script failed");
  process.exit(1);
});
