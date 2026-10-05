# Persistent Main profile posts — bounded server handoff

5 October 2026. Helper assignment §10.2.1, based on `server/phase8b-main-closure` local documentation tip `08d817ca` (accepted live S-next tree equivalent to local `fd48c052`). Work is isolated at `/home/iamnaym0ri/projects/rora-profile-posts`, branch `server/main-profile-posts-20261005`. No existing dirty work was changed. No frontend changes, migration, deployment, production write, peer work order or track-level status receipt was made by this helper.

## Fixed and additive

The existing canonical Main list has an author filter, but lacks profile privacy gating and a durable owner publication-state response. Its filter-after-page behavior can leave the client without a continuation cursor. The current profile is a Verse library; the deprecated feed/Friends Corner endpoints are not an equivalent persistent owner management route.

Added authenticated `GET /rora/main/profile/:userId/posts`, with a separate 60/minute rate bucket, strict 1–40-item request bound and 400-candidate scan bound. It reuses existing Main list/audience logic, current profile privacy, contact and lifecycle authority, canonical moderation state reads, age/classification helpers and canonical media projection. The model's existing cursor parser is exported unchanged for validation. Existing detail/share/delete contracts remain available; no duplicate delete authority was introduced.

Author-visible clean posts retain their normal Main card body/media. Held, removed or classification/age-withheld author rows instead provide clean management notices and current `publication`/`review` state without body/media. Other viewers receive eligible rows only. Profile restriction is explicit; unavailable identities answer 404. Required authority read failures answer 500 and can be retried. Equal-time pagination continues deterministically through filtered runs, including bounded empty pages.

Exact client contract: `docs/mobile/main-profile-posts-contract-2026-10-05.md`, revision r1. It specifies every addition, request, status, ownership rule, cursor edge case and reused action.

## Verification

- Real Main router + current-schema isolated PostgREST: nine tests pass. Actual create 201 → new synthetic session → profile discovery 200 → existing owner delete 200 is included. The configured production policy holds that benign create in the fixture environment; the profile truthfully returns the same current review state and no body/media. Clean persisted fixtures prove ordinary author text/media and eligible second-viewer discovery.
- Matrix covers mutual friendship versus one-way, private posts, profile private/friends/public, bidirectional block versus restrict, minor and unknown age, pending review/clear/removed/prohibited, account eligibility hold/deactivation/deletion/ban, required lookup outages, canonical held/private byte denial and microsecond-equal ordering.
- A 405-row prohibited run proves the 400-candidate bound returns a usable empty-page continuation, followed by the eligible older row without duplicates.
- Neighbor regressions: `mainPostAudience.test.mjs` and `postTimestamp.test.mjs`, eight tests pass. Syntax and whitespace checks pass.

The first fixture iterations caught test setup assumptions: enforced classifications must be written under the existing moderator writer context, PostgreSQL dates need the same textual representation PostgREST supplies, and projection needs the declared synthetic trusted storage origin. Tests were corrected to exercise actual canonical enforcement, not to substitute policy mocks. Sign-in is a fixture double; all route/DB/content authority remains real. External egress is blocked by the existing proof helper.

Exact tested implementation: `a14fd6e7befde28aa7474852c0efa8d2d69685ed`. The clean committed-source run at 20:24:08 UTC reports nine passing stack cases and zero tracked uncommitted files in `docs/reports/phase8b-main-profile-posts-server-2026-10-05-evidence/receipt.json`. Synthetic clone/postgrest resources are removed by test teardown. Production data and storage were never touched.

## Remaining boundaries

Ready for lead review/integration as an additive Main backend dependency. Lead publishes the exact code pin, review result and deployment in the single server status receipt. This helper does not claim live rollout or device acceptance. The shared UI still needs to consume the documented profile endpoint, honor unavailable notices and bounded empty pages, and exercise restart, visible detail/share and confirmed deletion on phones.

No migration or environment change is required. This additive route does not alter old client requests. A rollback can remove the scoped code without data rollback. No Main editing feature was created.

The lead is independently making Main deletion transactional. This helper did not change `deleteOwnedMainContent`; its tests call the existing delete API. After integration, rerun the profile proof with the lead's deletion migration applied in the isolated clone (or a refreshed current-schema template), as well as the lead's own transaction proof. The helper's local clean-source receipt predates that separate deletion implementation.
