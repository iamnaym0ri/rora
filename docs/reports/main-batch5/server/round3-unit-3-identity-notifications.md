# MAIN-B5 round 3, server units 2 and 3: the own-description rule, notification identity, release order

A delta on server-source `525ec276`. Unit 2 is commit `6c590e2d`; unit 3 is the commit that carries this report.

| Coordinator item | Result | Evidence |
|---|---|---|
| (1) The identity audit (#485): every card source returns the Verse's own description and display name (B5-3.01.5, B5-3.03.1) | **Done.** `roraArch/contracts/verseOwnDescription.js` is the preview info's rule: showcase, then surface, from the authoritative surface. It is used by `identity`, the Joined hub (it replaces `builder_config.description`), recommended cards and the share/DM card. In production, 18 of 63 active Verses have a showcase description that differs from the surface one. The Library's `discover` (`verseArch`, untouched) returns the surface `description` plus the full `showcase`, and no other location holds a description. Clients use `identity.description`. The display name was already on every source (unit 1). | `contracts.md` C5-3.01; `evidence/r3-unit2/production-read-r3-unit2.md` |
| (2) U11 in notifications | **Done.** `projectVerseNotifications`, the one per-page step both inbox reads use, adds `verse_identity { verseId, name, fontClass, nativeFontFamily }` to every `"verse"` and `"verse_post"` event whose card the reader can see. There is no per-row query and nothing is stored, and withholding is unchanged. | `roraArch/services/inboxVerseAccess.js`; join-request API test (owner card and requester notice through the real v1 list) and the projection unit test |
| (3) The release draft | **Done.** D11 goes first; the API deploys only because the backend changed (there is no API step if assembly finds the backend equal to `52412cee`); then the website. | `release-steps-draft-round3.md` |
| (4) O1 | It stays with the owner. C1 is kept as the default, and no alternative is built. | the draft |

**Test helper:** `tests/helpers/memoryTables.mjs` now understands PostgREST negation inside `or()` (`col.not.in.(…)`, `col.not.is.null`), which the real inbox query uses to exclude blocked actors.

## Verification

- **Round-3 and inbox suites:** 108/108. [vitest-r3-unit3.txt](evidence/r3-unit3/vitest-r3-unit3.txt)
- **Full backend vitest against base `353dd5bf`:** no new failing file or test (2272/2278). [vitest-full-vs-base-r3-unit3.txt](evidence/r3-unit3/vitest-full-vs-base-r3-unit3.txt)

**Verse-lane files touched: none.**
