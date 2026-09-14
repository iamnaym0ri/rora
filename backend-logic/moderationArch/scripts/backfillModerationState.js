/**
 * Backfill Moderation State
 *
 * Sets all existing content to clean/visible in moderation_subject_state.
 * Run once to establish a baseline for existing content.
 *
 * Usage:
 *   node backend-logic/moderationArch/scripts/backfillModerationState.js
 *
 * Processes in batches to avoid overwhelming the database.
 *
 * Protected conversations: `main_messages.body`, `dm_messages.content` and
 * `verse_chat_messages.content` may be sealed — the readable column empty and
 * the text in `body_enc` / `content_enc`. This script selects ids and
 * ownership columns only and never a body, so it needs no key. If it ever
 * selects a body it must open the rows with `openMessageRows` from
 * roraArch/contracts/protectedConversations.js before scanning them.
 */
import dotenv from "dotenv";
dotenv.config();
import { supabase } from "../../shared/db.js";

const BATCH_SIZE = 500;

async function backfillTable(
  tableName,
  subjectType,
  originArch,
  {
    idCol = "id",
    userIdCol = "user_id",
    verseTypeCol = null,
    subaccountCol = null,
  } = {}
) {
  console.log(`Backfilling ${tableName} → ${subjectType}...`);
  let offset = 0;
  let total = 0;

  while (true) {
    const cols = [idCol];
    if (userIdCol) cols.push(userIdCol);
    if (verseTypeCol) cols.push(verseTypeCol);
    if (subaccountCol) cols.push(subaccountCol);

    const { data: rows, error } = await supabase
      .from(tableName)
      .select(cols.join(", "))
      .range(offset, offset + BATCH_SIZE - 1)
      .order(idCol, { ascending: true });

    if (error) {
      console.error(`  Error reading ${tableName}:`, error.message);
      break;
    }

    if (!rows || rows.length === 0) break;

    const inserts = rows.map((row) => ({
      subject_type: subjectType,
      subject_id: String(row[idCol]),
      origin_architecture:
        verseTypeCol && row[verseTypeCol] ? "verse" : originArch,
      verse_type: verseTypeCol ? row[verseTypeCol] || null : null,
      owner_user_id: userIdCol ? row[userIdCol] : null,
      owner_subaccount_id: subaccountCol ? row[subaccountCol] || null : null,
      visibility_state: "visible",
      decision_state: "clean",
    }));

    const { error: upsertErr } = await supabase
      .from("moderation_subject_state")
      .upsert(inserts, { onConflict: "subject_type,subject_id", ignoreDuplicates: true });

    if (upsertErr) {
      console.error(`  Upsert error for ${tableName}:`, upsertErr.message);
    }

    total += rows.length;
    offset += BATCH_SIZE;
    if (rows.length < BATCH_SIZE) break;
  }

  console.log(`  ${tableName}: ${total} rows backfilled.`);
}

async function run() {
  console.log("=== Moderation State Backfill ===\n");

  // Posts (both Main and Verse)
  await backfillTable("rora_posts", "post", "main", {
    verseTypeCol: "verse_type",
    subaccountCol: "verse_subaccount_id",
  });

  // Comments
  await backfillTable("rora_comments", "comment", "main", {
    subaccountCol: "verse_subaccount_id",
  });

  // Main DM Messages
  await backfillTable("main_messages", "main_dm_message", "main", {
    userIdCol: "sender_id",
  });

  // Verse DM Messages — no direct user_id, only sender_subaccount_id
  try {
    await backfillTable("dm_messages", "verse_dm_message", "verse", {
      userIdCol: null,
      subaccountCol: "sender_subaccount_id",
    });
  } catch (err) {
    console.log("  dm_messages: skipped (table may not exist)");
  }

  // Verse Chat Messages — no direct user_id, only sender_subaccount_id
  try {
    await backfillTable("verse_chat_messages", "verse_chat_message", "verse", {
      userIdCol: null,
      subaccountCol: "sender_subaccount_id",
      verseTypeCol: "verse_type",
    });
  } catch (err) {
    console.log("  verse_chat_messages: skipped (table may not exist)");
  }

  console.log("\n=== Backfill complete ===");
  process.exit(0);
}

run().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});