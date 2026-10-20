# MAIN-B5 round 3: built-in preview contract request

Task `android-continue`, execution `android-mvgeo7xg-p3acn`, 2026-10-20. This is the coordinator-requested early handoff for **B5-3.04.2**, with member handling under **B5-3.04.1 / E1**. It is bound to exact server source **`e29dfcce233c89ed31181e0d9df4b41f62de1e0b`** on `server/main-batch5`, fetched again this turn. Android application source remains `9ef9345f4`; no build, phone operation, API mutation or production change occurred in this turn.

## Observed failure

On 2026-10-20 at **08:02:15.288Z**, authenticated Android account 30 was on `/main/anime/preview`. The production API answered **404** to `GET /verses/preview/anime`; the UI showed “Verse not found” and rendered no join button.

This was observed using development client `9ef9345f4`, APK `66fa0892d53a53981f42e20e3eb6b903f5d4c4abfcad5098b384ec1bab83c329`, against the existing production API associated with the accepted round-2 R3 release. It was **not** a test of a newly deployed e29 backend. The installed client preserved account 30 and all 12 current drafts. No request or join was submitted.

The exact [read-only observation](round3-contracts-evidence/preview-live-failure.json) is published at Android `b3a378813fb94652f2c5ddf1ae86cc024adf4c17`, git-blob SHA256 `d66bbfcbbd775daebf91aa08fe8cfae64b2378b2b0976f82f46da94d2c0a1fe8`. The [prior report](round3-contracts.md) and [receipt](round3-contracts-evidence/receipt.json) carry the device sequence and preservation evidence.

## Requested server work

1. Check the canonical slugs and preview-access coverage for **Anime, Tech and Car**. Anime's 404 is directly observed; Tech and Car are requested coverage, not claimed reproductions.
2. Make their authorized preview responses load with the correct Verse ID and identity. For non-members, the join-request status contract must return `joinState: "in_development"`. For existing members, preserve member identity and expose the development flag so the client shows greyed **Enter**.
3. Both development Join and Enter must remain non-writing and produce the existing client refusal **“This verse is in development. Coming soon.”** Aesthetic remains the complete public Verse.
4. Prove slug resolution and non-member/member access with isolated fixtures. Preserve first-generation and invite-only access rules; do not solve this by relaxing unrelated content visibility. Publish a new exact `server-source` with any client contract implications.

At e29, `backend-logic/verseArch/verseService.js:getVersePreview` resolves the slug through `verseModel.fetchVerseBySlug`, whose query uses exact `slug` equality. The preview handler also has an access-denied 404. The observed response does not distinguish these causes. A read-only diff of `verseService.js` and `verseModel.js` from R3 `c61133d3` to e29 is empty, so deploying e29 cannot be assumed to repair this path.

## Client work retained for continuation

The generic phone MainSurfaceModal keyboard anchoring, preview 8px gutter swipe gate, larger-layout/all-family physical checks and star/Sent fixture motion remain as recorded in unit 3. The coordinator requests an early contract handoff; the managed-session rule requires exactly one handoff followed by the end of the turn. These independent client units therefore need the next Android continuation rather than a second publication from this execution.

The supplied group update #510 reports a bounded review pass for e29's accept-operation correction. That review does not cover this newly reported preview failure.

VERSE-LANE FILES TOUCHED: none this turn; documentation only.

VERSE-LANE CONTACT: none. Only the managed B5 worktree and server B5 ref were used. The backend preview files were read, not edited.
