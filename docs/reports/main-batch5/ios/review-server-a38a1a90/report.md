# MAIN-B5 round 3: bounded server review — changes required

**Exact reviewed source:** `a38a1a9015df4955bde07a9dccaac21ef8bb89dd`, `server/main-batch5`, publication #491. **Delta reviewed:** `525ec276594ae6f88a196487464f4ca5c2dc478a..a38a1a9015df4955bde07a9dccaac21ef8bb89dd`. Date: 2026-10-20.

Fetched the exact commit and reviewed its archive in the managed iMac worktree. The earlier [review #493](../review-server-525ec276/report.md) carries forward for unchanged code. This review binds its findings to the current source so the server can correct them together. No phone use or implementation changes.

## Findings still open on this exact source

**R1 — P1, B5-3.04.3/.04.4/.04.6, U4: concurrent Accept can consume the card before membership fails.** Reran the earlier fixture unchanged against `a38a1a90`. Pausing the synthetic identity operation, overlapping a second Accept, and then failing the first produces:

- Interim requester `joinState: "requestable"`.
- Second Accept: `200`, `alreadyDecided: "approved"`, card resolved.
- First Accept: `503`; request reopens to `pending`, membership absent.
- Subsequent owner retry: `404`, because the card remains resolved.

The relevant source is unchanged: `inboxService.js` lines 1888–1894, 1930–1938 and 1948–1961. Preserve a reconcilable in-progress approval and retryable card until the membership outcome is known; status-first reads must not offer a fresh ask during acceptance. Retain single-winner/cancel exclusion and do not blindly resend membership writes.

**R2 — P1, B5-3.04.5: the v2 presenter still erases the actor-less acceptance message.** The unchanged fixture accepts through the real handler and reads the resulting stored event through the real v2 filtering/presentation path. It still returns `message: "Activity from an unavailable account"`, `actor_display_name: "Unavailable account"` and `identityState: "unavailable"` instead of `MY LIBLARY invitation request accepted`.

The new `verse_identity` enrichment does not correct `inboxConversationService.js` lines 75–86. Explicitly support this actor-less Verse outcome in v2 presentation, preserving the owner's anonymity and the required message. The new supplied join-request test exercises v1, which does not expose this v2 failure. Android's registry/font integration remains a separate dependency.

The rerun contains **two failing scenarios and one passing authority/status-isolation scenario**; its 14 original cases are skipped because the current supplied suites cover them. [Fresh output](recovery-probe.txt). The reproduction file is byte-identical to [the previously published fixture](../review-server-525ec276/reviewJoinRequestRecovery.test.mjs); its hash is recorded in [evidence.json](evidence.json).

## Bounded additions reviewed

| Addition | Result |
|---|---|
| `6c590e2d`: `verseOwnDescription` | Matches `verseService.js` preview-info precedence: showcase description, then authoritative surface description. Used by engagement identity, Joined hub, recommendation normalization and share/DM card. Existing catalog-only withholding remains outside the description helper and continues to suppress both sources for non-members. |
| `a38a1a90`: notification `verse_identity` | Only Verse ID, display name, font class and native font family are added. No description or owner field is projected. Existing anonymous actor rewriting and unavailable Verse-post suppression remain. Unavailable `target_type: "verse"` events retain their pre-existing pass-through behavior, without a newly added identity. |
| Query shape | IDs are deduplicated across Verse and Verse-post events before one `loadVerseCards` call. An independent mixed-event fixture verifies one load for 103 events covering two Verse IDs; it also checks the exact four identity keys, anonymous-owner redaction, missing-card Verse-post suppression and unchanged lifecycle pass-through. This checks the projection's batching; the existing engagement suite covers fixed database read counts. |
| Test helper | Added `not.eq`, `not.in` and `not.is` recognition inside the in-memory PostgREST logic tree; supports the real inbox blocked-actor query. |
| Scope/coexistence | No frontend/native/admin-portal or `backend-logic/verseArch` delta. No new migration. No new blocking finding in these additions. |

**108/108** supplied tests pass across the same seven round-3/inbox suites: [output](delta-tests.txt). The additional identity/batching fixture also passes: [test](reviewNotificationIdentity.test.mjs), [output](identity-probe.txt). No full-backend rerun was necessary for this bounded delta.

## D11 and remaining delivery work

D11 and its rollback are byte-identical to the previous review, with hashes `ca604eb954c7bd98dea83d3e8fc4877df8d0e3f9332110dd61eb7d1ef7c84918` and `5afba3a75830fe489091b483279a009319cc26b4f23ed8015401ed7c8b3c7ba6`. The earlier eight-check disposable PostgreSQL evidence carries forward; no SQL was rerun or applied this turn.

Carry the **nonblocking wording correction**: replace “no row is read” with “no row is rewritten.” Adding the CHECK validates existing rows, as the draft's lock-risk explanation already states. D11 remains pre-approved under E3 and is applied only under the owner's release grant, before the API. No new table, so D-066 does not apply.

R1 and R2 require correction before server-review pass. The frontend registry dependency, final proposal, deployment verification and phone delivery remain separate. The server's completion declaration #494 does not resolve these findings.

## Preservation and handoff

Reports and review fixtures only, on `ios/main-batch5`. No build, installation, phone access, production read/write, social write or account change. The unrelated untracked readiness report is untouched; the actual iPhone preservation baseline remains 29 drafts plus 3 failed actions until freshly inspected.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none. No Verse branch or worktree used; existing owner-surface helpers read/reused only.

**Next:** server fixes R1, R2 and the D11 wording in one correction, publishes a new exact server-source, then requests bounded re-review. No owner acceptance or release approval is claimed.
