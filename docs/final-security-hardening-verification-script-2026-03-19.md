# Final Security Hardening Verification Script

Run these checks from the repo root. This is read-only verification. Do not rerun the migration apply step.

## 1. Local code verification

```powershell
cd backend-logic
npm test
npm run check:syntax
node --check roraArch/services/callService.js
node --check roraArch/services/inboxService.js
node --check roraArch/models/verseHubModel.js
node --check roraArch/models/verseEventModel.js
cd ..
python -m py_compile embed-worker/rora_embed_worker.py
```

Pass condition:
- every command exits `0`

## 2. Backend logger sweep verification

```powershell
$hits = rg -n "console\.(log|warn|error)" backend-logic `
  -g "!backend-logic/tests/**" `
  -g "!backend-logic/**/scripts/**" `
  -g "!backend-logic/priv-portal-dist/**" `
  -g "!backend-logic/roraArch/contracts/__checks__.js"

if ($LASTEXITCODE -eq 1) { "NO_HITS" } else { $hits }
```

Pass condition:
- output is exactly `NO_HITS`

## 3. Spot-check the code paths that changed

```powershell
rg -n "express\.raw|express\.json|calls/webhook" backend-logic/server.js
rg -n "WebhookReceiver|authorization|rawBody|LIVEKIT_WEBHOOK_SECRET|LIVEKIT_API_KEY|LIVEKIT_API_SECRET" backend-logic/roraArch/services/callService.js
rg -n "GOOGLE_VISION_API_KEY|LIKELIHOOD_SCORE|check_image_safety|evaluate_safety|safety_scanned|safety_removed|safety_flagged|safety_errors|UPSERT_MODERATION_SUBJECT_STATE_SQL|DONE_WITH_NOTE_SQL" embed-worker/rora_embed_worker.py
```

Pass condition:
- `server.js` shows the raw parser mounted on `/rora/main/calls/webhook` before global `express.json`
- `callService.js` uses `WebhookReceiver` with `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`
- `callService.js` no longer gates on `LIVEKIT_WEBHOOK_SECRET`
- `rora_embed_worker.py` shows the SafeSearch helpers, counters, and moderation SQL constants

## 4. Read-only live DB RLS verification

Run this from the repo root. It reads `backend-logic/.env`, connects to `DATABASE_URL`, and verifies `rowsecurity=true` plus the exact policy set for all 22 target tables.

```powershell
@'
import path from "path";
import dotenv from "dotenv";
import pg from "pg";

dotenv.config({ path: path.join(process.cwd(), "backend-logic", ".env") });

const expected = {
  rora: ["self_select", "self_update"],
  user_profiles: ["authenticated_select", "owner_update"],
  oauth_identities: ["owner_delete", "owner_select"],
  pending_signups: [],
  email_verification_codes: [],
  dm_threads: ["dm_threads_select_member"],
  dm_members: ["dm_members_select_thread_member"],
  main_message_threads: ["main_threads_select_participant"],
  main_message_participants: ["main_participants_select_thread_member"],
  verse_search_history: ["owner_delete", "owner_insert", "owner_select"],
  rora_main_settings: ["owner_insert", "owner_select", "owner_update"],
  user_connectors: ["uc_owner_delete", "uc_owner_select"],
  inbox_events: ["owner_delete", "owner_select", "owner_update"],
  verse_activity_events: ["actor_insert", "recipient_select"],
  user_presence: ["authenticated_select", "owner_insert", "owner_update"],
  verse_user_settings: ["owner_insert", "owner_select", "owner_update"],
  verse_boards: ["owner_delete", "owner_insert", "owner_update", "public_or_owner_select"],
  verse_board_items: ["board_owner_delete", "board_owner_insert", "board_visible_select"],
  saved_content: ["owner_delete", "owner_insert", "owner_select"],
  call_sessions: ["participant_select"],
  call_participants: ["own_select"],
  verse_chat_memberships: ["member_select"],
};

const { Client } = pg;
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

await client.connect();

let failures = 0;
for (const [table, expectedPolicies] of Object.entries(expected)) {
  const tableRes = await client.query(
    "select rowsecurity from pg_tables where schemaname = 'public' and tablename = $1",
    [table],
  );
  const policyRes = await client.query(
    "select policyname from pg_policies where schemaname = 'public' and tablename = $1 order by policyname",
    [table],
  );

  const rowsecurity = tableRes.rows[0]?.rowsecurity ?? null;
  const actualPolicies = policyRes.rows.map((row) => row.policyname).sort();
  const expectedSorted = [...expectedPolicies].sort();
  const ok =
    rowsecurity === true &&
    JSON.stringify(actualPolicies) === JSON.stringify(expectedSorted);

  console.log(
    `${ok ? "PASS" : "FAIL"} ${table} rowsecurity=${rowsecurity} policies=${actualPolicies.join(",") || "<none>"}`
  );

  if (!ok) failures++;
}

await client.end();

if (failures > 0) {
  console.error(`DB_RLS_FAIL count=${failures}`);
  process.exit(1);
}

console.log("DB_RLS_OK");
'@ | node -
```

Pass condition:
- every table prints `PASS`
- final line is `DB_RLS_OK`

## 5. Optional env-state sanity check

This does not prove Railway is configured. It only shows what the local repo state exposes.

```powershell
@'
import os
from pathlib import Path
print({
  "embed_worker_env_exists": Path("embed-worker/.env").exists(),
  "google_vision_env_present": bool(os.environ.get("GOOGLE_VISION_API_KEY")),
})
'@ | python -

@'
import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.join(process.cwd(), "backend-logic", ".env") });
console.log({
  LIVEKIT_API_KEY: Boolean(process.env.LIVEKIT_API_KEY),
  LIVEKIT_API_SECRET: Boolean(process.env.LIVEKIT_API_SECRET),
  LIVEKIT_URL: Boolean(process.env.LIVEKIT_URL),
});
'@ | node -
```

Pass condition:
- treat this as informational only
- if these are false locally, verify the real values in Railway separately

## Final expected outcome

If all required sections pass, the hardening pass is in place:
- local checks are green
- backend logger sweep returns `NO_HITS`
- webhook and SafeSearch code paths are present
- live DB RLS matches the expected policy map for all 22 tables

Reference report:
- `docs/final-security-hardening-report-2026-03-19.md`
