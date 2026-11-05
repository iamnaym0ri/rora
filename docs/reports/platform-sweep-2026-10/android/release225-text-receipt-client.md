# Release 2.2.5 text-post receipt consumer

Execution: android-mw33o9k1-5nqnv / android-incorporate-server. Input #2026, c9659562-36b2-46cc-971b-8f93eb1cf685. Source is the containing client-work commit; review base 99c751c4a103304497535f0375abab347ddc1188. This is a binding-fold request, not the final all-green client-source or a release.

## Result and remaining gate

PS-FUNC-WEB-461 / PS-FUNC-IOS-722 is implemented and verified with source/fixture tests: a text-only Aesthetic create freezes its UUID and exact body durably before the first transport. Lost responses, repeated submissions, remounts and document restarts query the original operation; none issues another Create. A matching current-authority receipt returns the same canonical post. Unknown, denied, expired or malformed answers preserve the submission fence and draft.

PS-UX-WEB-462 / PS-UX-IOS-742 is implemented on source: post upload percentages remain removed; confirmed recovery inserts the normal author post, including held-author projections, without scan or review UI. Uncertainty remains in place. Neither finding is physically/live verified by this turn; their register status is fixed-unverified. The historical account28 timeout remains unresolved separately below.

The intact ordinary build passed 17 isolation files, 18 operation checks and 9,813 freeze checks, then failed at the legal guard on exactly four changed client hashes. The other 353 of 357 bindings match. No guard or legal manifest was edited. `legal-binding-request.json` contains 25 cumulative entries (the previous 24 plus already-bound authoredPosts.js), with exactly four required changes. **BOUND FILES FINAL: yes** for this consumer. Server: fold those four hashes, leaving activationAllowed false. After the fold, Android must run the ordinary build and publish a final client-source without [skip ci], with every required hosted job green. This intermediate push uses [skip ci]; no red candidate is presented as complete.

## Exact incorporation and contract

Fetched server c6294d6fa6cbcc7a521a6ee39af845fe4b9f746e and documentation 8416e5e4a605a3e186ff5fb9d7659f31a63fa1f8 from the remote. Six supplied artifacts match their exact SHA-256 values (`evidence/release225-text-receipt-client/inputs.json`). Merged c6294d6fa once at eeebaabe775e0a7ab583efb7eb4f34f003daee19. The existing call lifecycle/history, confirmed-end conversation return, uncertain-exit journal and reviewed 743/744 corrections carry unchanged. This turn adds no backend, native or shared-contract implementation.

Consumed `verse-text-post-2026-11-05.1`: POST /verses/aesthetic/posts/create with Idempotency-Key; GET /verses/aesthetic/posts/operations/:operationId with the frozen Verse target. The helper validates version, UUID, canReplay=false, canonical target, persona and the available post owner/target fields. Only correlated committed/committed_unavailable receipts complete publication. A committed-unavailable answer returns the original ID without inventing a post or removal reason. Cached receipts do not substitute for fresh authority after restart.

The server source includes migration40 and disposable-Postgres evidence. Android neither authored nor applied migrations. It is not deployed. The previous 743/744 iMac pass (#2023) carries; #2028 was only a review-start for c629 when the inbox was read, and no new verdict is inferred. Server-only CI exceptions do not satisfy combined-client CI.

## Implementation

- `platform/textPostReceipt.js`: typed response validation and bounded read-only reconciliation, including alias/predefined-target handling.
- `platform/composerStages.js`: one persisted operation/body, bounded first POST, coalesced bounded GETs, account/generation/current-row fences and no POST retry. Status never becomes proof of absence.
- `platform/useComposerStages.js`: correlate completion to its original draft snapshot; preserve newer edits; retire only the acknowledged operation; reject callbacks after departure. A confirmed refusal can release its local action only through explicit Edit draft after a fresh refusal check. Expired/unknown operations retain their fence and cannot use the separate-post exit.
- `platform/ComposerRecoveryExit.jsx`: the refusal-only Edit draft action. No replacement action for unknown text submissions; existing media recovery remains intact.
- `verses/authoredPosts.js`: cache the canonical normal author projection in the existing account/Verse/persona scope and bounded lifetime; no fabricated record for unavailable content.
- AestheticPhoneComposer, generic postCuration, AtlasComposer and DiscoveryLoopComposer: Check again delivers the canonical original post ID to existing completion callbacks.

MAIN UI TOUCHED: none in this delta. The approved W-18 Main call UI/adapters carry. Reader, typed Showcase and media-post contracts remain unchanged. New helper and fixture hashes are review evidence, not a request for additional server behavior.

## Verification and limits

SOURCE/FIXTURE, no live traffic:

- 150/150 focused Node tests, including 21 actual engine/hook text-receipt tests against the exact server response fixtures, existing stage transport, authored-post cache and call tests. Covers first-transport durability, same-key recovery, one POST only, wrong identity/target/account/persona, refusal/expiry, timeout/late responses, persisted restart, newer drafts, unavailable content and failed durable retirement.
- 98/98 adjacent callback/recovery/author-projection tests. Includes real Aesthetic create/edit callbacks, media recovery, discard cleanup and invisible author presentation.
- 16/16 isolated Chromium checks using actual React hook and recovery component: remount/reload with persisted identity; status-only recovery; newer edits preserved; canonical own post; explicit refusal edit; no invented unavailable post; unmount/account departure rejecting late results. Zero page errors and external requests during checks. Initial fixture favicon 404 is unrelated to product behavior. The serve-only fixture has mocked HTTP, no proxy, no account credentials and no real calls/capture.
- ESLint on touched product and fixture modules: zero errors/warnings. Whitespace check passes.
- Intact `npm run build`: exit1 on precisely the four binding mismatches, after all prebuild checks pass. No distributable artifact or postbuild claim. Evidence: ordinary-build.txt and bindings.json.

The canonical browser checks used synthetic account7/persona10/post1 from the server fixture. They do not prove the historical account28 result or physical iPhone parity. Both phones were untouched. No production calls, writes, deploy, environment change, migration apply, upload or email occurred. All three Vercel deployment guards and activationAllowed remain false. Lockfiles/workflows are unchanged.

PS-SEC-WEB-466 remains OPEN/P2: previously triaged npm snapshot 3 high / 9 moderate package entries, all dev-only; production audit zero. Lock SHA-256 remains 2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e. Compatible tooling remediation belongs to the coordinator's separate follow-up; no new audit or upgrade is claimed.

## Preserved evidence and next steps

Account28/persona1/Verse1, Only-me Aesthetic caption `[sweep-test] iPhone 225 cold-focus deletion 20261104`, attempted at 2026-11-04T21:11:14.350054Z, remains UNKNOWN. This predates the receipt implementation and cannot be retroactively attested by it. Preserve ten original journal rows plus the new draft; working/durable hash d2c7f638f99300b73c7282a6cb893674529c5bb0feafafeabf74caa645e1dacd. Server read-only reconciliation must precede any create, retry or cleanup. No duplicate was attempted here.

A16 preservation is carried, not freshly re-proven: installed owner preview APK e438cbbbb15c808f6f02ee26cf8632bebcf12ac7ab28e7c11fb5193727f225bb; account30/mr.jj, six drafts, zero actions/mutations; journal hash 750f941120e831f3eef3e3bbf88afc97c0aa65faeaad4d20052ed5859ea3a63a. No install, flow pass, lock acquisition or phone interaction this turn. All eighteen inherited untracked entries are preserved.

Only server work requested now: the four-hash fold from `legal-binding-request.json`, published as a guarded intermediate [skip ci] source. Then Android incorporates that fold, runs intact ordinary build and full exact-head CI, and publishes one final client-source; targeted iMac parity follows the reviewed correction. No repeat request for call lifecycle or text-receipt functionality. No production action is granted by this handoff.

Skills used: Playwright (`C:/Users/Joshua/.codex/skills/playwright/SKILL.md`), CLI with an isolated named browser. Browser and fixture server were closed after verification. No subagents. SWEEP-SOCIAL actions: zero. Evidence directory: `docs/reports/platform-sweep-2026-10/android/evidence/release225-text-receipt-client/`. Context: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.
