# MAIN-B4 — Verse preview creator avatar, B4-S08

**Implemented and locally verified; client rendering, independent review, deployment and installed acceptance remain open.** Implementation commit: [`55760459417c14598216eb47204d874d8af2cb49`](https://github.com/iamnaym0ri/rora/commit/55760459417c14598216eb47204d874d8af2cb49). The relay source is its documentation child. Contract: [C-5.3](../contracts.md#c-53--verse-preview-creator-picture-b4-s08).

Task `server-continue-after-source`, execution `server-mvasuasq-hzsci`, causation `60b2c654-07b3-4717-927e-ed9bceac7980` (#94), 2026-10-16. Fetched exact input `59f9d63cee96d30a45591f7d521707f9b9cb038f` and checked all six supplied artifact hashes. Started from clean `a56ccf2636122f5c5dd38c12400aed41608ff767`, preserving its iOS review and all earlier backend units.

## Diagnosis and identity

`GET /verses/preview/:slug` resolves the slug to a numeric Verse, loads its current row, applies `versePreviewAccess` and containment, then builds the permitted preview. The full preview's creator card uses `verse.owner_user_id` → `rora` Main username/name and `user_profiles.profile_picture`. `VersePreviewPage.jsx:468–491` links that username to `/profile/:username`. This establishes the existing card as the Verse **creator's Main identity**, separate from a native work/comment author. Reader/Showcase comments still use their exact Verse personas under C-5.1; there is no new Main-picture fallback for those authors.

Two concrete delivery gaps exist: `fetchVerseAuthorProfile` returned the stored picture verbatim, and the book/info renderer uses a plain `<img>`. That bypasses the R12 server resolution and the native protected-fetch component. The model also had no viewer context for picture privacy. Returning a canonical media reference must preserve the viewer's existing authority rather than turn a readable Verse into permission to read a private creator picture.

## Source changes

- `backend-logic/verseArch/verseService.js`: passes the preview's current authenticated viewer to the creator lookup. Preview admission, slug/Verse identity, invitation allowlist, containment, metadata/statistics and response cache controls are unchanged.
- `backend-logic/verseArch/verseModel.js`: the existing `fetchVerseAuthorProfile(ownerUserId)` signature remains usable; an optional second argument `{viewerUserId}` defaults to anonymous. Account ID, username and display-name fields stay stable. Nonempty string pictures pass through existing `resolveProfilePicture` only when permitted. Missing/invalid pictures remain null, and a missing profile does not manufacture an avatar.
- For other viewers, existing effective Main-profile visibility and bidirectional block checks apply. Friends-only pictures use the existing exact-pair `areFriends` query, avoiding a capped friend-list scan. Settings/relationship failure withholds the picture. The owner can see their own picture. These checks use bounded existing reads; no schema or RPC is added.
- Canonical resolution preserves the original object, already-projected references and external-origin behavior; it does not rewrite stored values or arbitrary hostnames. The retired default maps to the current local asset. The media gateway still independently enforces current byte access and revocation.
- Two affected backend hashes in `shared/legal/release.json` were refreshed. All other bindings, legal documents and manifest fields remain unchanged; `activationAllowed=false`.

The Main creator identity fields and author description keep their existing semantics. This avatar correction is not a new catalog disclosure policy or a broad review of all creator metadata. Predefined previews continue to have no individual author. A valid invitation for an otherwise restricted Verse still exposes only the existing admission card, without author, counts or picture.

## Verification

[Focused test receipt](evidence/preview-avatar-tests.txt): **45/45 pass** across 37 new model/handler/media fixtures, four existing preview-access cases and four existing invite-lookup cases. The new tests run the real creator model, `getVersePreview`, projection helpers and media gateway; database rows, session validation, Storage bytes, Verse metadata lookups and containment are isolated boundaries. They are not production session HTTP tests.

Coverage includes exact creator identity, public/friends/private aliases, current settings precedence, both block directions versus restrict, missing/malformed pictures, unavailable authority, repeated reads, default/external/canonical URLs, private/invitation/terminal/predefined preview behavior and no-store responses. A permitted synthetic PNG is fully decoded through the gateway; anonymous/other-user/revoked access fails, and missing bytes remain 404. The original avatar object is preserved. No fixture sends a social action.

[Before runtime changes](evidence/preview-avatar-before.txt): 25 failed and 12 passed, recording absent projection/authority behavior. [Earlier fixture setup failure](evidence/preview-avatar-fixture-before.txt): the test logger's collection was not initialized for an import-time warning. Initializing that test-only collection allowed the baseline run; it was not an application defect. Both receipts are retained.

Changed runtime files pass `node --check`; the final diff passes whitespace checks. [Legal receipt](evidence/preview-avatar-legal.json): 306 source bindings pass artifact integrity; exactly two backend bindings changed. `checkLegalRelease.mjs` remains intentionally not ready for the future legal release (unresolved prerequisites/selection/evidence), with **no source mismatch**. No activation bypass or production change was made.

## Read-only production evidence

[Capture script](evidence/preview-avatar-media.mjs) and [sanitized receipt](evidence/preview-avatar-media.json) use a repeatable-read **READ ONLY** transaction. The backend runtime role `service_role` reads four exact Verse rows and two creator profiles/settings. Existing SQL media authority is evaluated before any anonymous media fetch. No sessions are read or created, and no membership, profile, work or social row is written.

| Exact fixture | Deployed anonymous preview | Picture evidence |
| --- | --- | --- |
| Verse 303, `my-liblary`, owner 28 | 200; creator 28; `private, no-store` | API avatar equals the raw stored Main picture. Local canonical projection preserves object `0f525528-38e1-43f4-964e-196c8173af16`; approved gateway GET 200, JPEG 60,474 bytes, full decode 736×736 RGB. |
| Verse 219, `quiet-machines-6n89b`, owner 50 | 200; creator 50; `private, no-store` | Main profile has no configured picture. Effective visibility is friends-only. No image bytes are fabricated or fetched. |
| Verse 228, `quiet-machines-g6tmc`, owner 50 | 200; creator 50; `private, no-store` | Same genuine absence; duplicate names are kept distinct by Verse ID/slug. This preview access does not grant access to its private works. |
| Verse 218, `the-salt-line-6n89b`, owner 50 | 404; no author, avatar or stats | Invite-only preview denial preserved. No invite or membership was created to obtain coverage. |

The production API still runs S `79b56524cfd64e52d574a683a9f42fef4a7175e9`; `/health` is 200/ok. These observations establish stored identity/provenance and a permitted image decode, **not deployment of this candidate**, credentialed phone rendering or acceptance. The SQL snapshot and HTTP GETs are adjacent observations, not one cross-system atomic snapshot. No private endpoint, Storage hostname or authenticated app session was used to fetch the image bytes.

## Handoff and remaining work

Android should replace the preview author row's plain image with the existing protected-image path, preserving the Main creator link and a suitable avatar null/error/denied fallback. Keep account/Verse request scoping and the established row size/crop. The existing component supports native credentialed fetch/blob delivery and cleanup. Do not reuse the preview creator object as a native comment author. B4-05.3/.4 server projection and B4-05.6 bounded decode evidence are locally verified only; shared UI, exact-source independent review, deployment, installed observations and owner acceptance remain open.

iMac should review this exact new server-source for creator identity, viewer forwarding, fail-closed picture projection, unchanged preview restrictions, original object preservation and the two legal bindings. Earlier server-review passes do not cover this unit. The server does not edit the Android ledger or either platform's files.

Runtime trees: backend `0a35cda367195c2df4b9fd131878f5b99168ceb0`; frontend `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`; shared `e60586eaf14175d12d0a8b3f01cfa9ce32d4cf1f` (legal bindings only); infra `05c948f48cb9ef0021620d19a472168e042663d6`. Native/frontend/infra are unchanged. No migration, production environment change, deploy, build, install, dependency installation or phone action occurred. The later combined release proposal must include this backend source before operator deployment.

Remaining server units: all 50 MB attachment enforcement layers, full-collection ordering/catalog policy audit, Overview banner projection, report persistence, exact-source reviews and combined release/delivery reconciliation. This publication is consumable partial `server-source`, not `server-complete`.
