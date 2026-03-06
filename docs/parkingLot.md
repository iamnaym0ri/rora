Claude Commander Script — Messaging “Push Gate” Verification (Full Stack: DB → Logic → Contracts → Realtime)

Mission:
Run a full verification + risk assessment for the Messaging section (Main DMs + Look Into + VC scaffolding + Realtime bridge) to decide GO/NO-GO for pushing the new code.

Important deployment context:
- Production backend is already running on Railway and is the source of truth.
- Frontend is developed locally and deployed via Vercel on push.
- Supabase is already live in production.
- ENV keys have been set (Railway: SUPABASE_JWT_SECRET, Vercel: VITE_*), but the new code has NOT been pushed/deployed yet.
- Your job is to verify production DB/policies/publication and confirm the *planned* code changes match frontend expectations and will not introduce leaks or outages.

Outputs required:
1) A “Messaging System Snapshot” describing current production state (what exists today).
2) A “Delta Safety Check” validating that the pending changes are safe to deploy.
3) A GO/NO-GO decision with exact reasons.
4) If GO: a safe rollout order checklist (backend first, migrations first, flags last).
5) If NO-GO: list exact blockers and how to fix them.

------------------------------------------------------------
PHASE 0 — Establish what is “current production” vs “pending changes”

0.1 Confirm production targets:
- Production backend URL (Railway)
- Production Supabase project ref (tsghhaohnxlbdsrawsbc)
- Confirm you are not accidentally testing local.

0.2 Identify what code is pending (not deployed):
- Realtime token bridge endpoint: GET /rora/main/realtime/token
- RLS policy changes using app_user_id claim
- Publication changes adding tables to supabase_realtime
- Frontend realtimeAdapter changes (feature-flagged by VITE_MAIN_MESSAGES_ENABLE_REALTIME)
- Any call-service threadId TEXT + membership guard changes
- Unread RPC mark-read changes
- Attachment parity changes

Deliverable: Write a short “Pending Change Set” list (what will change after push).

------------------------------------------------------------
PHASE 1 — Frontend expectations map (must match contracts)

Read the Codex messaging module structure (local repo):
- rora-frontend/src/main/messages/hooks/useMainDmThread.js
- rora-frontend/src/main/messages/hooks/useLookIntoThread.js
- rora-frontend/src/main/messages/lib/realtimeAdapter.js
- rora-frontend/src/main/messages/lib/cursorUtils.js
- rora-frontend/src/main/messages/lib/messageNormalize.js
- rora-frontend/src/main/messages/components/MessageComposer.jsx
- rora-frontend/src/main/messages/components/CallBanner.jsx

Extract:
- endpoints called
- required request bodies
- expected message fields and attachment schema
- cursor format expectations (created_at|id tie-break)
- how realtime token is fetched and applied (setAuth)
- how failure falls back to polling

Deliverable: “Frontend Expectations Map” (short but explicit).

------------------------------------------------------------
PHASE 2 — Production DB reality check (schema + RPCs + call tables)

Verify in production Supabase (SQL editor or dashboard):
- dm_members.last_read_at TIMESTAMPTZ exists
- dm_messages.attachments JSONB exists
- main_messages.attachments JSONB exists
- call_sessions.thread_id type (should be TEXT if UUID verse thread IDs are supported)
- call_participants/call_events/call_webhook_events exist if VC foundation is claimed
- RPCs exist and are correct if claimed:
  - mark_dm_thread_read
  - mark_main_thread_read
- If the realtime-bridge plan uses app_user_id claim extraction:
  - verify helper exists if created (e.g. get_app_user_id())

Deliverable:
- PASS/FAIL per item
- If anything is missing, mark as NO-GO unless a migration is included and safe.

------------------------------------------------------------
PHASE 3 — Production RLS and policy safety (critical leak prevention)

Goal:
Prove the messaging tables cannot be read/written broadly by anon/auth roles.

Tables:
- main_message_threads
- main_message_participants
- main_messages
- dm_threads
- dm_members
- dm_messages

Steps:
3.1 Inspect RLS enablement (ON/OFF) for each table.
3.2 List policies from pg_policies for each table.
3.3 Specifically hunt for dangerous patterns:
- Any policy that grants full CRUD to public/anon/authenticated without membership checks
- Any “service_role_all_*” mistakenly attached to public roles
- Any policy that makes dm_messages readable by all authenticated users

3.4 Run runtime access tests (production-like):
- Using anon key WITHOUT a valid realtime token:
  - attempt SELECT from dm_messages/main_messages (should be blocked)
- If you have a safe way to mint a test JWT (or after deploying the bridge):
  - member token can read their thread rows
  - non-member token cannot read any rows

IMPORTANT: Since code isn’t deployed yet, you may not be able to run token-based RLS tests.
In that case:
- You must rely on policy inspection + anon-only runtime checks.
- Mark any uncertainty explicitly and set NO-GO if policies are not clearly safe.

Deliverable:
- A “RLS Safety Verdict” section: SAFE / UNSAFE / INCONCLUSIVE
- If unsafe: list exact policies to remove/replace.

------------------------------------------------------------
PHASE 4 — Realtime publication readiness (even if not enabled yet)

Verify whether these tables are in the realtime publication today:
- public.main_messages
- public.dm_messages

If not:
- note that realtime will not deliver events until publication is updated.
- confirm whether a pending migration would add them.

Deliverable:
- publication state now
- what would change after push

------------------------------------------------------------
PHASE 5 — Backend endpoint parity + correctness (current production)

Check current production endpoints that Codex uses (polling-first must work):
Main DM:
- GET /rora/main/messages/threads
- GET /rora/main/messages/threads/:threadId?limit&before&since
- POST /rora/main/messages/send (multipart)
- POST /rora/main/messages/threads/:threadId/read

Look Into:
- GET /rora/main/messages/look-into/summaries (or /look-into)
- GET /rora/main/messages/look-into/thread
- POST /rora/main/messages/look-into/send
- POST /rora/main/messages/look-into/read

Calls:
- GET /rora/main/calls/active (must be membership-guarded)
- POST /rora/main/calls/create/join/token/end/leave

Verify:
- response shapes match frontend expectations or are at least compatible with messageNormalize.js
- attachments appear as top-level attachments or inside meta.attachments (frontend tolerates both)
- cursor semantics are deterministic (created_at|id tie-break preferred)
- call threadId accepts UUID-like strings (NO Number coercion)

Deliverable:
- PASS/FAIL per endpoint group
- Any contract mismatches called out with proposed backend adjustments.

------------------------------------------------------------
PHASE 6 — Realtime token bridge readiness (pre-deploy evaluation)

Because code isn’t deployed yet, you can’t hit /realtime/token in production.
So this phase evaluates readiness to deploy it safely:

6.1 Confirm SUPABASE_JWT_SECRET is the correct legacy HS256 secret (not a key id).
6.2 Confirm current JWT signing mode is HS256 (current key is Legacy HS256).
6.3 Confirm RLS policies can consume app_user_id claim safely (or are planned to be updated).
6.4 Confirm the bridge token plan does not require enabling Supabase Auth for primary login.

Deliverable:
- “Bridge Readiness” with green/yellow/red and why.

------------------------------------------------------------
PHASE 7 — Unread correctness (clock skew) readiness

Verify whether current mark-read logic in production uses:
- app-server clock (risky)
or
- DB time / RPC (safe)

If currently risky:
- confirm the pending changes include RPC-based mark-read
- ensure they update last_read_at using NOW()/max(created_at)

Deliverable:
- current state
- post-push expected state
- risk level if you ship without fix

------------------------------------------------------------
PHASE 8 — GO / NO-GO decision + rollout order

Make a decision:

GO if:
- DB schema and policies are safe or safely migratable
- polling endpoints work and match frontend expectations
- no obvious RLS/public leak exists
- call threadId types won’t break verse UUID threads
- unread behavior is safe or fixed in pending change set
- publication can be updated safely

NO-GO if:
- any broad access policy exists for dm_messages/main_messages
- publication/policies are unknown and cannot be confirmed safely
- call endpoints allow non-member snooping (calls/active unguarded)
- threadId coercion exists and will break UUID

If GO:
Provide rollout order:
1) Apply DB migrations (schema, RPCs, RLS policies, publication)
2) Deploy backend code (bridge endpoint, call guards, attachments parity, unread RPC usage)
3) Verify /realtime/token returns valid JWT and anon access is blocked
4) Enable realtime locally first (flag=1) and run member/non-member tests
5) Only then enable VITE_MAIN_MESSAGES_ENABLE_REALTIME in production and redeploy frontend

Deliverable:
- GO/NO-GO
- exact rollout steps
- exact verification steps after each step

------------------------------------------------------------
FINAL REPORT FORMAT (required)

1) Messaging System Snapshot (current production)
2) Pending Change Set (what will change after push)
3) Frontend Expectations Map
4) DB/RPC Schema Verification (PASS/FAIL)
5) RLS Safety Verdict (SAFE/UNSAFE/INCONCLUSIVE)
6) Publication Readiness (PASS/FAIL)
7) Endpoint Parity Check (PASS/FAIL)
8) Bridge Readiness (PASS/FAIL)
9) Unread Correctness Risk (PASS/FAIL)
10) GO/NO-GO Decision + rollout order
11) Critical blockers (if NO-GO) with exact fixes required