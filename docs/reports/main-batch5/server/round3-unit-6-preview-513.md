# MAIN-B5 round 3, server unit 6: android contract request #513 (built-in Verse previews)

This answers request #513 (`docs/reports/main-batch5/android/round3-anime-contract-request.md` at `f4dcb125`, sha256 `6b4e9b8b…0f8a`). It is on top of `e29dfcce`, which the iMac passed in #510.

- **Diagnosis** (read-only): [production-diagnosis-anime-preview.md](evidence/r3-unit6/production-diagnosis-anime-preview.md).
  - The slug was fine. The full-preview access contract denies a signed-in non-member of an invite-only/first-generation Verse, and the handler answered 404.
  - The same 404 also blocked every invite-only preview, and with it "Request to join" (B5-3.04.3).
- **Fix:**
  - A signed-in viewer the full preview refuses now gets a **card-only preview** (`access: "catalog"`): the Verse's existing C5-2.05 card plus their `joinState` (C5-3.04).
  - Signed-out viewers, blocked viewers, drafts, contained and inactive Verses keep `404`.
  - `versePreviewAccess` is unchanged.
  - Contract: [contracts.md, C5-3.04.2](../contracts.md#c5-3042-every-verse-can-be-previewed-android-contract-request-513-b5-3041-042-e1).
- **Judgment call:** the coordinator asked for restricted-Verse boundaries to stay unchanged, and they do in substance. The card-only preview discloses nothing beyond the card the same viewer already gets from the Library and `GET /rora/main/verses/:id/share-card`: no counts, rooms, routes, manifest or contents. Without it, no invite-only Verse could show "Request to join", which the owner's answers require (B5-3.04.2/04.3).

## Proof (fixtures; no real joins or requests)

`tests/mainBatch5R3PreviewCatalog.test.mjs` runs through the real handler, access contract, card and join-state code. 8/8:
- Anime, Tech and Car for a non-member: id, registry name and font, built-in description, `in_development`, no full-preview fields.
- A Tech member keeps the full preview, and join-request reads `member` + `inDevelopment`.
- Aesthetic: the full preview and `joinable`.
- Invite-only: the card plus `requestable`, with no routes, manifest or counts.
- First generation: the card plus `locked`.
- Signed out, blocked, or unknown: still 404.

**Two round-1 tests are updated to the round-3 contract:**
- `tests/mainBatch4PreviewAvatar.test.mjs`: an invite-only outsider now gets the card. Still no author hydration (no read), and signed out still 404.
- `tests/mainBatch4FirstGeneration.test.mjs`: a first-generation outsider gets the card, never the full preview, with no writes.

**Results:**
- Preview, join-request and first-generation suites: 6 files, all pass. [vitest-r3-unit6.txt](evidence/r3-unit6/vitest-r3-unit6.txt)
- Full backend vitest against base `353dd5bf`: **no new failing file or test** (2293/2299). [vitest-full-vs-base-r3-unit6.txt](evidence/r3-unit6/vitest-full-vs-base-r3-unit6.txt)
- `verseLifecycleReadPaths` (node contract): 13/14 on both base and branch (inherited).

## Files

- `roraArch/services/verseCatalogPreview.js` (new, Main).
- **`verseArch/verseService.js` (Verse lane, B5-3.04.2):** 8 lines in `getVersePreview`'s `denied` branch, calling the Main helper; nothing else in the file changes.
- Tests.

No migration, and no release-order change: D11, D12, then the API.
