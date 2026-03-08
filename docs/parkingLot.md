CODEX COMMANDER SCRIPT — Main Composer Beta-Ready UI Activation + E2E Proof (Rebased on Claude Report)

MISSION
Take the existing Main composer wizard and make it fully functional + honest for beta:
- Enable reply permissions, allow likes/comments, mentions, video trim/cover metadata.
- Match backend contract 1:1 and prove it works with real local runs.
- Add UI gating + error UX so policy restrictions don’t feel like random failures.

HARD STOP RULE
Before you change any UI/logic, you MUST verify the backend supports the Claude report:
If any required endpoint/field/enforcement is missing, STOP immediately and output a “Backend mismatch report”.

------------------------------------------------------------
0) PREFLIGHT VERIFICATION (MANDATORY, STOP IF FAILS)

0.1 Confirm endpoints exist (local dev backend):
- POST  /rora/main/content/create
- GET   /rora/main/content/:postId
- GET   /rora/main/content/list
- POST  /rora/main/content/:postId/like
- POST  /rora/main/content/:postId/interaction
- GET   /rora/main/content/:postId/interactions
- GET   /rora/main/content/:postId/likes

0.2 Confirm create returns these fields in the response:
- contentPolicy (object)
- mentions (array of { userId, username })
- videoMeta (null or { trimStartMs, trimEndMs, coverTimeMs })
- metadata.blocks is persisted (verify by GET /content/:id afterwards)

0.3 Confirm enforcement exists by doing one local manual check (or scripted):
- Create a post with allowLikes=false → try like → MUST get 403 "Likes disabled"
- Create a post with allowComments=false → try comment → MUST get 403 "Comments disabled"
- Create a tweet with replyPermission=nobody → try reply → MUST get 403 "Replies disabled for this tweet"

If any of 0.1–0.3 fails:
- STOP
- Output a report:
  - which endpoint/field/enforcement is missing
  - what response you actually saw
  - what must be fixed backend-side

------------------------------------------------------------
1) ACTIVATE BACKEND FEATURES IN COMPOSER (REMOVE “COMING SOON”)

1.1 Flip composer feature flags to ON (now backend supports them):
In the composer contracts/config (where BACKEND_FEATURE_SUPPORT lives):
- replyPermissions = true
- allowLikesComments = true
- trimSupport = true
- coverMetadata = true

1.2 Wire new create fields into FormData:
Send these keys (optional but should be present when UI is shown):
- allowLikes: boolean
- allowComments: boolean
- replyPermission: "everyone" | "friends" | "mentioned_only" | "nobody"

Keep existing:
- postType, textContent, caption, hashtags, visibility, blocks, media[]

IMPORTANT:
- Mentions do NOT need to be sent as a field.
  Backend parses @username in text/caption/comments and resolves itself.
- blocks must continue to be sent as JSON string.

------------------------------------------------------------
2) COMPOSER UI: SETTINGS STAGE MUST BE REAL

2.1 Post settings (post + video):
- Toggle: Allow Likes (default ON)
- Toggle: Allow Comments (default ON)
- Privacy (already exists)

2.2 Tweet settings (tweet-only):
- Reply permission selector (default "everyone"):
  everyone | friends | mentioned_only | nobody
- If tweet is private/friends-only visibility, still allow replyPermission control (it’s orthogonal)

2.3 Mentions UX (tweet + caption + comments):
- Ensure mention typeahead inserts a literal @username token into the text.
- In Review stage, show a “Mentions detected” chip list (derived client-side by regex)
  NOTE: this is purely UX; backend is source of truth.

2.4 Video trim + cover (video-only):
- Keep storing in blocks.video (existing wizard behavior).
- After upload success, backend returns videoMeta.coverTimeMs etc.
- In preview/playback, apply coverTimeMs by seeking the <video> element to that time on loadedmetadata.
- Apply trim hints in playback by:
  - setting start currentTime to trimStartMs on play
  - stopping playback (pause + snap back) at trimEndMs if present
  (No transcoding, just playback behavior)

------------------------------------------------------------
3) CONTENT ACTION UI GATING (BETA POLISH)

Goal: users should not have to “discover” restrictions by getting random 403s.

3.1 Add “policy preflight” fetch on action open:
When a user attempts:
- Like
- Open comment composer
- Submit a comment/reply

Do:
- GET /rora/main/content/:postId
Read contentPolicy:
- If allowLikes=false → disable like UI and show “Likes disabled”
- If allowComments=false → disable comment composer and show “Comments disabled”
- If postType=tweet and replyPermission restricts replies:
  - apply restrictions to reply UI (show message)
  - allow author bypass (if backend allows, UI can still show as allowed for self)

3.2 Keep defensive 403 handling anyway:
If user action still hits 403:
- toast the exact backend error string
- do not optimistic-update counters

------------------------------------------------------------
4) PROFILESECTION + INTERACTIONS COMPAT (MINIMUM REQUIRED)

Profile timeline endpoint likely doesn’t include contentPolicy.
So do NOT attempt to render policy state in the timeline cards by default.

But DO enforce at interaction time:
- When opening interactions or trying to like/comment from ProfileSection,
  do the policy preflight fetch described in 3.1.

(This keeps network cost low and prevents “why did it fail?” confusion.)

------------------------------------------------------------
5) MEDIA POLICY UX (BETA CRITICAL)

Backend now enforces media policy and returns 400 with:
{ error: "Media policy: ..." }

You must:
- Surface that message inline in Review stage AND as a toast
- Keep draft state intact (already true)
- If error is per-file, highlight that file in the picker list
- If error is total size/max count, show top-level message

------------------------------------------------------------
6) LOCAL RUNTIME E2E (REQUIRED BEFORE PUSH)

Run real local dev with session auth:
- backend: npm --prefix backend-logic run dev
- frontend: npm --prefix rora-frontend run dev
- login in browser (cookie session)

Execute these flows and mark PASS/FAIL with screenshots or console logs:

6.1 Tweet reply restrictions
- Create tweet with replyPermission=nobody
- Attempt reply from a different user
- Expect 403 "Replies disabled for this tweet"
- UI should show disabled reply composer after preflight

6.2 Like + comments toggles
- Create post allowLikes=false, allowComments=true
- Like attempt should be blocked (403 and/or disabled UI)
- Comment should work

- Create post allowComments=false
- Comment attempt blocked (403 and/or disabled UI)

6.3 Mentions
- Create tweet "hi @someuser"
- Verify GET /content/:id includes mentions array
- If inbox mention event is implemented, verify mentioned user sees it (optional bonus)

6.4 Media policy rejection
- Try upload 11 files → must fail with media policy error
- Try oversize video (>75MB) → must fail with clear error

6.5 Video meta
- Create video post with coverTime set in UI
- Verify GET /content/:id returns videoMeta.coverTimeMs
- Verify preview seeks to cover time on load

------------------------------------------------------------
7) OUTPUT REPORT (REQUIRED)

Produce a single report with:
1) Preflight verification results (0.x PASS/FAIL)
2) Feature activation changes (flags flipped, fields sent)
3) UI changes (where toggles live, what is shown/hidden)
4) Action gating behavior (policy preflight + 403 handling)
5) E2E results table (tests 6.1–6.5)
6) Files changed list
7) Remaining gaps (if any) that block beta

END