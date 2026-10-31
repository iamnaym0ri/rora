# Interim privacy reader and CS-1 Main Look Into — client-work

PLATFORM-SWEEP r3, task `android-fix-continue`, execution `android-mvvtzpbi-4tbfg`. Exact input/base: `72a1ac97eb7457f29d4b31af7bfc6ef64a21d216`, handoff #1465. Source is this containing commit, with the separate two-file privacy commit below. This is progress, not the combined client-source candidate.

## Disposition

- **PS-LEGAL-API-042:** interim reader subset proposed **fixed-unverified**. Publication, the remaining disclosure work and the canonical finding remain open. PS-3.07 stays in_progress. Criterion: owner interim disclosure decision 31 Oct 2026, with the existing ASVS 5.0.0 L2/D8 consistency requirements. No policy text, document ID, acceptance requirement or legal activation changed here.
- **PS-SAFE-API-906:** Main Look Into staged native DM and Channel Hub refusal subsets proposed **fixed-unverified** on source and isolated fixtures. Canonical finding open; PS-3.20 stays in_progress. Criteria: ASVS **5.0.0 L2**, Google Play policies pinned **28 Oct 2026**, owner CS-1 decision **30 Oct 2026**, contract `cs1-scan-2026-10-30.1`.
- No duplicate Android findings created for these server-owned IDs. Existing independent reviews carry only for unchanged facets. No installed/live or owner-accepted claim.

## Interim web cherry-pick

**Take only `c37dee83c176ed08e030405e1a8b5117cf67bf8a` for the interim web assembly.** Its parent is the input/base above; it touches exactly `rora-frontend/src/pages/legal/CurrentPolicy.jsx` and `CurrentPolicy.test.mjs`. The subsequent containing commit also changes CS code and must not be cherry-picked for that web release.

The reader adds catalog notices whose `kind` matches and whose `appliesTo` contains the current document ID. Each becomes an ordinary section immediately after Overview, retaining its ID, title and paragraphs. Existing `LegalDocument` derives its contents controls and hash navigation from those sections. Paragraphs use ordinary React text rendering. The underlying content-addressed document is not mutated; changing the current document automatically retires an inapplicable notice. Missing notices leave the reader unchanged, and privacy-only notices do not enter Terms.

Server proposal/catalog source: `2739820c3bc30c65013f7b6be0f9c2d39742b99b`, #1463, `docs/reports/platform-sweep-2026-10/server/privacy-interim-notice-proposal.md`. The catalog's `safety-checks-interim` paragraph identity is `254dba5bdee8eda867ecb48e1546905d02e78b2ca6794790dda6ff23f8633170`. It applies to `privacy:2026-09-05:067c5d437baa43d7`. The local catalog remains unchanged and does not yet contain that notice. The server owns catalog composition and binding refresh onto the deployed web base; publication requires the owner's web release grant. This renderer alone does not publish the notice.

Four actual-component unit tests cover placement/order, safe paragraph rendering, nonmatching/absent notices, retirement and catalog immutability. Contents/anchor integration is also source-traced through `LegalDocument`; no installed or published-browser notice proof is claimed.

## Main Look Into changes

Before this delta, a typed native stage refusal remained a generic uncertain row offering retry/reselection. Channel attachment failures were wrapped by the existing transport, so the consumer missed the typed error and retained a resendable selection. Those are separate recovery boundaries:

- Native DM uses the existing durable operation journal. A strict typed 400 file refusal now invokes its existing local stop, keeping the original operation ID, exact payload and uncertainty. No relaxation of `allowFirstRefusal=false`, no new cancellation API, no assumption that earlier staged files or a prior attempt disappeared. The row shows safe refusal copy and, while uncertain, **Check delivery**. It offers no retry or rejected-media preview. Read-only reconciliation can resolve an exact later committed receipt; absence retains the journal. Local object URLs are revoked.
- Channel Hub and the legacy multipart catch recognize the strict raw refusal or the already-validated transport error. They retain the draft text/reply, remove refused selection metadata and previews, and persist the refusal using the existing account/conversation draft. Send, Enter and attachment selection cannot bypass it. **Remove refused files** releases only this local composer fence; replacing the selection uploads only newly selected bytes. It does not cancel or clear an uncertain native operation.
- Network/capacity failures, whole-request body limits, text-review results and the existing destination/session guards retain their separate handling. The native operation wrapper preserves its existing stop/check semantics, and the shared generic reliable-actions engine is unchanged.

MAIN UI TOUCHED: approved CS-1 Main Look Into refusal copy, saved-row status control and composer removal control; approved public legal reader interim sections. No unrelated Main styling or flow change.

## Evidence

Start check read context, fetched the exact input/server branches, verified the three input artifact hashes, and preserved all twelve inherited untracked entries. Inbox consumed once through #1466; no peer product tree incorporated. The exact CS-1 contract blob at `60111dd39aab49edb06d8af276060040253514cf` matches the saved fixture hash `a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa`.

- **I / fixture:** 171 new actual-component browser assertions at 1280/412 widths. Strict refusals, no retry/send, URL release, text retention, reload, explicit replacement, exact later receipt, unknown/body-limit separation, and late destination switch. Zero page runtime errors, external requests or real API requests. Synthetic accounts 999/998 and Verses 81/82, generated 8px PNG only.
- **I / regression:** 79 actual-component assertions preserve existing held-text create/edit/reload/denial/unknown/session boundaries and ordinary direct send. Zero page runtime errors, external requests or real API requests.
- **I / unit:** 60/60 Node tests across native attachment actions, Look Into return validation and held receipts, media refusal policy and CurrentPolicy. The extracted-handler test initially lacked the newly referenced empty refusal state; its fixture now supplies it, with the authorization assertions unchanged. No known failing test carried.
- **C:** ten-file ESLint and diff checks pass. Screenshots inspected. Own browser session and local Vite stopped. Serve-only fixture; no ordinary build, install or deployment.

Full machine-readable receipt and screenshots: `evidence/cs1-lookinto/`. Social ledger delta **0**; no phone action. Historical A16 preservation state carries without implying fresh availability. Skills used: **playwright**.

## Bindings, follow rule and remaining work

Eleven cumulative required hashes now reside in `legal-binding-request.json`; the prior nine are unchanged. New bound files: `CurrentPolicy.jsx` and `nativeAttachmentActions.js`. **344/349** current bindings match. The five mismatches are the two new files plus carried `settingsBlock.jsx`, `AestheticPhoneSettings.jsx` and `SettingsDangerZone.jsx`. BOUND FILES FINAL: **no** for cumulative CS work. The request identifies the isolated notice cherry-pick and its required hash separately. Apart from that explicitly authorized interim web assembly, the server folds the whole cumulative request only at final CS server-source per directive 243.

Backend/shared/admin remain identical to `1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318`; lockfile SHA remains `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`. `activationAllowed=false`, and all three Vercel deployment guards remain false.

Owner follow-rule directive / minor-mode .2 at #1463: **no client change needed** under the latest directive. Do not apply the superseded friends-copy instruction independently. The server's Main relationship representation limitation remains its reported unresolved item, not a client permission change.

Next: CS-2 call refusal/report UI and CS-5 birthday completion against the hash-verified published contracts, then CS-6 missing client behavior. Final CS server-source is still outstanding: incorporate it once, refresh bindings through the server, run the guarded ordinary build, and publish one combined R3C + CS + 719 client-source for contract/parity reviews and both-phone verification. Calls remain encrypted in transit and not recorded; DMs remain server-readable.

Limits: inactive legacy multipart fallback is source-traced, not runtime-covered here; non-staged unknown-outcome recovery and ordinary file-byte persistence are unchanged; no concurrent-instance or late-unmount guarantee is added. Notice publication, physical phone parity, final release/store evidence and independent reviews remain pending.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-interim-and-lookinto.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs1-lookinto/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
