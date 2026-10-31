# Aesthetic phone held messages — Phase 3 client checkpoint

Task `android-fix-continue`, execution `android-mvuc9s13-tctoc.a1`, causation #1286 / `bfe00e3b-6ae6-4cda-a9ff-9bb18e7ce37e`. Base **262c5dd82362c7c61bdb7c043b8ccb06b60ba994**, branch `android/platform-sweep`. The source is this report's containing commit. Start check confirmed the prior source was already published and all 12 inherited untracked entries remained. All four supplied artifact hashes match the exact fetched base. Grouped updates through #1286 were read together; Release 1 is already verified and is not repeated.

**Canonical ID: PS-SAFE-API-011, P0, remains open.** Proposed state of this subset: source implemented, fixture verified. Criterion: Apple App Review Guidelines 1.2, pinned 28 Oct 2026; private sender-view boundaries assessed against ASVS 5.0.0 L2. No independent review, physical proof, release verification or owner acceptance is claimed.

## Implemented

- Aesthetic phone DM and room chat now consume a valid `202 content_held` acknowledgement. Its sender sees a separate waiting-for-review section and the fixed community-guidelines link. The optimistic row is removed; no delivered message, timestamp, read credit or recipient notification is synthesized.
- A held edit targets the **message**, not the conversation. The existing message stays unchanged. The submitted editor closes only if it still represents that edit. Cancelling the local editor does not cancel the server-held submission.
- Receipt validation binds the surface, target, Verse ID/type, DM thread or room lane, message ID for edits, UUID and submission text. A missing/foreign/malformed receipt, unknown 202, or purported hold carrying media keeps the draft. The 422 media path preserves its attachment and caption.
- Reload reads the caller's own held items. A strict context projection prevents another Verse, thread or lane from rendering here. Session/target retirement invalidates pending replies; a stale read cannot erase a newly acknowledged hold. A denied read removes cached private held text. A temporary read failure keeps prior evidence with an explicit warning.
- When a held item disappears, the existing authorized message read runs. That read, rather than a synthesized release row, determines current content. Refusal leaves the original edited message unchanged.
- `useHeldText` accepts an optional query/projection for this renderer. Existing Main DM and common-comment callers retain their current behavior. The new projection and UI inherit the Verse's existing presentation; no palette or Main layout changed.

**MAIN UI TOUCHED: none.** No Main rendering file changed. Shared-hook regression checks pass. The Aesthetic component's exported detail renderer is the actual production component, not a duplicate test implementation.

## Contract provenance and limits

Fetched **cdfc2419ab393505a918ea17f179452c9b986179** from origin, as identified in context message #1283, and pinned its `held-text-2026-10-30.3` JSON for these fixtures. Its route mapping was read to verify request/body context names. This is a **contract reference only**: no server merge, backend edit, migration application or independent server review happened here. Backend/admin/shared/embed-worker/server reports and iOS still equal the input base.

The imported backend at this client head still has `.1`. Responses missing the new context are conservatively rejected and the draft is kept. This checkpoint is **client-work**, not a deployable candidate. The separately dispatched incorporation must bring the corrected backend and adapt the already implemented common-comment/Main DM edit targets to `.3`.

Two server boundaries remain necessary for complete 011 closure:

1. **Lost responses on unkeyed routes.** This legacy renderer sends the unchanged `/verses/dm/message`, `/verses/chat/send` and PATCH bodies; it has no published reliable operation receipt. No new operation ID, text matching or automatic resend was introduced. A lost response preserves the current draft and existing error/retry behavior; that does not prove durable recovery or safe manual replay. The server must supply exact correlation/status/cancel semantics before the class can close. The prior Main/native GET/cancel and lost-edit questions remain.
2. **Read completeness.** The published GET permits a surface filter and returns at most 50 newest own items. Reading a surface then filtering by exact context includes both message-edit targets and conversation-create targets without identity conflation. Older items can be omitted when other conversations fill that window. A server context filter and pagination/completeness contract are needed before claiming exhaustive recovery. A missing item is never treated as evidence of delivery.

Other 011 client work remains: ChatBlock/tablet paths, Channel Hub reliable composer, Main Look Into/Verse DM, bios and legacy comments. This turn makes no claim about those renderers. No linguistic-completeness or live-filter claim is inferred from the canary fixtures. The server's `.3` source and iMac review have not been accepted by this client checkpoint merely because the peer handoff exists.

## Verification

Evidence codes: **I** isolated executable fixtures; **C** exact source, hash and scope checks. **P2** physical: none. **D** disposable DB: none in this client turn. **O** owner acceptance: none claimed.

| Check | Result |
| --- | --- |
| Node receipt/context tests and existing held parsers | 15 passed, 0 failed |
| Actual Aesthetic phone detail component, both DM and room | 83 browser assertions passed |
| Existing common-comment controller regression | 116 browser assertions passed |
| Existing Main Messages regression | 64 browser assertions passed |
| External / real API requests in each browser run | 0 / 0 |
| Focused ESLint, 7 source/test files | 0 errors, 0 warnings |
| Staged source/test byte verification | 8 hashes match tested source |

The Aesthetic suite covers held creation, edit, reload, release/refusal readbacks, 422/503/network failures, malformed and unknown acknowledgements, media refusal, input locking during sends, editor cancellation during a send, account/thread changes, denied reads and delayed-read ordering. Both delivery creates and held edits are exercised against the actual component and Axios boundary. The existing ordinary create still appears through the authoritative list.

Fixture corrections during development: the menu action is `menuitem Edit message`; the edit control is an input; this renderer locks both composer and edit input while sending. The tests now assert those existing behaviors instead of attempting impossible typing. The fake server now filters held reads by the account captured at submission, matching the real owner-only read contract. Final complete rerun passes. The initial missing favicon is unrelated; final fixture traffic is intercepted locally. No defect assertion was relaxed to accept private-text leakage.

Commands from `rora-frontend`:

```text
node --test src/platform/verseHeldMessages.test.mjs src/platform/heldText.test.mjs src/main/messages/lib/heldMainMessage.test.mjs
npx --offline vite --config tests/fixtures/platform-sweep-held-verse.vite.mjs
npx --offline --package @playwright/cli playwright-cli -s=sweep-held-verse run-code --filename tests/fixtures/platform-sweep-held-verse.browser.mjs
```

For regressions, the unchanged existing browser runners were copied into ignored `output/`, replacing only origins 4228/4229 with 4231, then run in the same isolated browser. The previous six inherited broader-suite failures carry without rerun; no broad historical pass is claimed. Raw results and the repeatable `verify.mjs` live beside `verification.json`. The screenshot was visually inspected at phone width; it certifies neither physical touch nor keyboard/Back/safe areas.

`check_go(android-build)` returned go=true before the serve-only fixture. No ordinary bundle/APK or install was made. The legal guard still rejects exactly Auth.jsx, Login.jsx and oauthErrorCopy.js; the cumulative `legal-binding-request.json` is byte-unchanged and stays for the candidate only. No intermediate refresh requested. `activationAllowed=false` and all three Vercel deploy guards remain false. Fixture hooks are DEV/loopback/serve-only; final ordinary artifact exclusion still needs its build proof.

SWEEP-SOCIAL ledger delta **zero**. Phone untouched; no fresh preservation claim. Findings and social ledger bytes unchanged. No production, store, environment, account, network or other-checkout action. Original 12 untracked entries retained. The owned browser and Vite4231 are stopped before handoff.

Skills used: **playwright**, `C:/Users/Joshua/.codex/skills/playwright/SKILL.md`, for isolated actual-component browser verification. No phone/design skill or subagent. Next work and carried physical/release boundaries are in `context.md` at this commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-held-verse.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-held-verse/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
