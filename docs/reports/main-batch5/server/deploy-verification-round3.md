# MAIN-B5 round 3: read-only deployment verification of R `1805fe28`

**Task:** `server-verify-deploy` (relay execution `server-mvgs1ady-4mcqz`), 2026-10-20, 14:29–14:31Z. It follows the owner's `backend-live` #538.

- **R:** `1805fe28588588fc8b744c73ba0c0ca0f8d701da` (`combined-source` #537).
- **Release receipt:** [release-application-round3.md](evidence/release-application-round3.md), commit `ada47d35` after R (docs only).

**Verdict: VERIFIED.** Every reading matches the proposal and the receipt. Nothing was deployed, applied, rolled back or written by this verification: all database reads ran in `READ ONLY` transactions, and the signed-in reads ran behind a write guard.

## Results

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | **The owner's receipt** exists on `server/main-batch5-r` after R | `ada47d35` adds only `docs/reports/main-batch5/server/evidence/release-application-round3.md`, so **R stays the deployed code commit**. Receipt: Railway `9df352ba-4d71-475d-8643-c57ab0c10e2e` (commit R, `SUCCESS` 13:57:09Z) replaced `446995f5`; Vercel `dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs` (gitSource R) replaced `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W`; D11 then D12 before B1. | the receipt |
| 2 | **`/health`** | `deployedSha=1805fe28…`, `status=ok`; supabase, sessionStore and redis healthy; **14/14 workers ok** (the receipt saw 13 listed at 13:59Z; the list is complete now) | [health.json](evidence/deploy-verify-round3/health.json) |
| 2 | **Railway** | Active: **`9df352ba` only**, `SUCCESS`, `commitHash` = R. `446995f5` (`52412cee`) is `REMOVED`, the API rollback target. `8877da0d` and `19ff295a` are `REMOVED`. | [railway-deployments.json](evidence/deploy-verify-round3/railway-deployments.json) |
| 3 | **`MAIN_B5R3_verify_readonly.sql`** (sha256 `dee54b8a…`, byte-exact from R), `REPEATABLE READ READ ONLY`, `transaction_read_only=on`, then `ROLLBACK` | **7/7 `t`**: P×3, D11, D12×3. The function owner is `postgres`; the live identity function still equals the D12 proof fixture (`35ffe805…`) | [verify-readonly-post-release-r3.txt](evidence/deploy-verify-round3/verify-readonly-post-release-r3.txt) |
| 4 | **D12 runtime identity** (each leg in a READ ONLY transaction, `ROLLBACK`) | `SET LOCAL ROLE service_role`: `accept_verse_join_request_v1(-1,'probe',-1,'{}')` returns **`{"outcome": "missing"}`** with nothing locked or written (it ran inside a read-only transaction). As `authenticated`: **`ERROR 42501: permission denied for function accept_verse_join_request_v1`** | [d12-runtime-r3.txt](evidence/deploy-verify-round3/d12-runtime-r3.txt) |
| 5 | **§5 signed-in reads**, R's own handlers from R's checkout (`backend-logic` `f294d256` = R), no session, a write guard ([probe-r3.mjs](evidence/deploy-verify-round3/probe-r3.mjs)) | See below. **160 requests, 0 refused.** The only non-GET requests were RPCs to functions the **live catalog** marks only STABLE/IMMUTABLE ([stable-functions.txt](evidence/deploy-verify-round3/stable-functions.txt), read-only): `get_profile_verse_engagement_counts`, `inbox_conversation_snapshot_v2`, `account_content_hidden_v1`, `allowed_contact_content_v1`, `lifecycle_hidden_subjects`, `authorize_owned_media`. PostgreSQL refuses writes inside them. | [s5-reads-r3.txt](evidence/deploy-verify-round3/s5-reads-r3.txt) |
| 6 | **Vercel** | `vercel inspect` on `rorasocial.com` and `app.rorasocial.com` both read **`dpl_BKe7XBwkYmdSMHTPaGoEDfFpzrjs`**. The read-only Vercel API shows `READY`, target production, project `rora`, **`gitSource {github, repoId 1120928789, ref server/main-batch5-r, sha 1805fe28…}` = R**, aliased to both hosts and `www` | [vercel-inspect-r3.txt](evidence/deploy-verify-round3/vercel-inspect-r3.txt), [vercel-deployment-r3.json](evidence/deploy-verify-round3/vercel-deployment-r3.json) |
| 6 | **§4 link checks**, profile and Verse links only, on both hosts | **24/24 pass** (see below) | [w1-after-r3.txt](evidence/deploy-verify-round3/w1-after-r3.txt) |

### §5 reads

| Read | Result |
|---|---|
| `GET /verses/preview/anime`, account 30 | `200`, `Cache-Control: private, no-store`, **`access: "catalog"`**, Verse 3 `anime` "Anime Verse" (`invite_only`, predefined), `identity` {name, description, descriptionState, fontClass, nativeFontFamily}, **`viewer.joinState: "in_development"`**, `inDevelopment: true`, not a member, no stats |
| `GET /rora/main/verses/2/join-request`, account 28 | `200` `{ request: null, joinState: "member", inDevelopment: true, firstGeneration: true }` |
| `GET /rora/main/verses/engagement?ids=303`, test account 78 | `200`, 1 item; `identity.name` "MY LIBLARY", `descriptionState: "present"` (184 characters), `nativeFontFamily` present |
| Inbox v2 projection | Test accounts 78, 64 and 50: 0, 2 and 4 items, no Verse event. Account 28: 14 items, **3 Verse events (`verse_member_joined`, `verse_post_commented`), all 3 with `verse_identity`** {verseId, name, fontClass, nativeFontFamily}. Account 30: 11 items, no Verse event. **No `idempotency` field at any depth.** |

### §4 checks (both hosts)

- **The card path:**
  - `WhatsApp/2.23.20.0` and `Discordbot/2.0` on `/s/profile/rora` get the card (`og:title` "@rora · Rora", `twitter:card`);
  - Discordbot on `/s/verse/303` gets the Verse card, whose `og:image` `https://api.rorasocial.com/api/share/preview/verse/303.jpg?v=…` answers `200 image/jpeg`.
- **The SPA path:** iPhone Safari and the TikTok in-app iPhone user agent on `/s/profile/rora` get the SPA; Discordbot on `/s/profile/rora?rora_web=1` gets the SPA (no loop).
- **The association files:** `apple-app-site-association` is `200 application/json` and contains `rora_web`. Its raw bytes equal R's committed file (sha256 `ef68f6b2…`), as do `assetlinks.json`'s (`25eec099…`).
- **The served build:** `index.html` is identical on both hosts (sha256 `2d8101fe…`), entry `assets/index-DPjhId0a.js`, as the receipt recorded. The served entry contains five strings that exist in R's client source and **not** in R3's: `join_request_accept_in_progress`, `join_request_superseded`, "This verse is in development. Coming soon.", `verse_join_accepted`, "You can share with up to 10 people at a time".

## Not done

- No deploy, environment change, SQL write, rollback, session or phone action.
- No post links were fetched (U3).
- No social write of any kind.

The phones may now install exactly R under the standing availability, with the phone-safety directive and the preservation baselines in the proposal §8.
