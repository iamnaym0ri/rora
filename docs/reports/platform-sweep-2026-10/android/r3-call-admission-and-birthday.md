# Revision 3: call admission and returning-account birthday

Task android-fix-continue, execution android-mvvul7mv-b0byv, causation58a8aaa5-f571-47b3-80a1-2268d84130d5/#1467. Exact base: adba6bd8f0c59c5aee04a06530ecf75f2cd66b6a. Source is the containing commit on android/platform-sweep. This is client-work, not a candidate/release.

## States and scope

PS-AGE-API-907 / CS-2: call refusal subset implemented, proposed fixed-unverified on source/fixtures. In-call reporting remains open. PS-AGE-API-910 / CS-5, carrying902/031: existing Round2 client already implements the published prompt/completion/lock; new integration evidence proves returning sign-in. No duplicate birthday product edit. Canonical907/910 and PS-3.21/24 remain in progress. Independent review, installed/live verification and owner acceptance are not claimed.

Criteria carry the batch pins: MASVS v2.1.0, ASVS5.0.0 L2, WCAG2.2 AA where applicable, and owner Part5 CS-2/CS-5 decisions. This is implementation against those decisions, not new legal research.

## Exact inputs

Context read first; all twelve inherited untracked entries preserved. Remote client/server branches fetched; three #1467 artifact hashes matched. Combined inbox read once through1468. No board polling/subagents. Exact fixture copies and hashes are in evidence/cs2-cs5/inputs.json:

- minor-mode.2 at2739820c3bc30c65013f7b6be0f9c2d39742b99b, SHA256 b14dc077fcf3d04b013237d2a20865e2b7348ec16d3818c7aac6ca6a8a4027db. The refusal contract is403 call_not_allowed. No client follow predicate is inferred; #1463 says existing DM handling suffices.
- signup-gates.4 at05b7fa6e949a57042ceb5accfd25e8d749591b75, SHA256 a0f2714c354863cb11a975b4cde4ae5061035484f995d5dc1dd5f6d4e2f71664. Exact409 birthday_locked includes birthdayRequired:false and means completion already occurred.

Fixtures are not deployed contracts. No server-work merged; backend/shared/admin remain1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318. Fetch observed newer work, but no unpublished contract was consumed.

## Call changes

MessagesSection now terminates local admission on the exact typed403 from create, join, token acquisition or explicit reconnect. It releases tracks/room through the existing call lifetime, clears session/credentials, closes the overlay, shows "This call isn't available." and disables voice/video and Retry for that conversation context. It sends no compensating leave/end request; local stop does not claim to undo server creation.

A synchronous single-flight guard spans create -> join -> token -> connect. Every continuation checks attempt identity, account generation, conversation/Verse identity and foreground state. Delayed successes/refusals cannot continue across those boundaries. Conversation change clears the local call state, avoiding a room appearing under a different conversation. Stale active-call polls cannot restore a refused session. Provider errors retain ordinary recovery. Composer drafts remain intact.

The local refusal resets on context change or component remount; any later explicit attempt still asks the server. No automatic retry is added. Only status403 with the exact code terminates admission; unrelated403s/provider errors retain their meanings. Safe copy ignores raw policy details.

Look Into retains hidden call controls: product buttons are Main-only. Legacy Verse-scoped functions are source paths, not a new callable Verse UI. No Verse call/phone proof is claimed.

## Birthday behavior already present

Actual AuthProvider, Login, BirthdayCompletion and Contact fixtures prove password success, second-factor success, and resumed /me sessions with birthdayRequired:true show the prompt before protected content. The second-factor challenge never becomes a session. Resumed /me covers consumption of a provider-returned session, not a real OAuth/provider round trip.

The screen explains the permanent lock before Save. Input survives support navigation but stays absent from URL/localStorage/sessionStorage. One explicit save posts {birthDate} to /rora/main/auth/complete-birthday with the current privacy document header. Success removes the editor. Only the exact409 lock answer with birthdayRequired:false completes the gate; malformed conflicts keep input/content suspension. Eligibility review removes the editor, retains suspension and leaves support reachable.

Synthetic1995-01-01 only; no real minor accounts, accounts28/30, account switch, logout, deletion or native/provider consent. Lowest-age/store-signal authority stays server-owned; prior bridge evidence carries unchanged.

## Evidence and limits

I:156 call +72 birthday actual-component browser assertions, final zero runtime errors/external/realAPI requests; widths1280/412. Negative control loads exact adba6bd8 MessagesSection with current formatter/SDK double: denied session remains callable and repeats join/token. Current component stops each boundary. Tests cover delayed create/join/token and refusal across account/thread/background, stale poll after denial, single flight, mock accepted room/track cleanup, and ordinary provider failure.

The actual LiveKit hook/lifetime runs against an SDK double with no sockets, peer connections or native media. No real calls were made. This does not certify service connectivity, physical permissions or call audio/video.

I:28/28 Node tests (callAdmission, signupGates, recovery/call lifetime, accountState). I:9-file ESLint exit0. C:diff-check pass. Screenshots inspected/copied into evidence. Browser geometry is not touch/keyboard proof.

Fixture corrections before final pass: supplied expected heartbeat response and synthetic CSRF metadata; removed the incorrect assumption that Look Into exposes calls; limited delayed-create scenarios so delayed-token tests reach token. A Vite reload invalidated one pending run; final run used a fresh owned browser. Intermediate failures are not passes. Product assertions retained.

Reproduce from rora-frontend: node node_modules/vite/bin/vite.js --config tests/fixtures/platform-sweep-call-admission.vite.mjs; Playwright CLI run-code --filename with the two browser.mjs scripts. Config is serve-only/loopback-only/no proxy; modules require DEV; product imports none. Release-artifact fixture absence remains for the final guarded build.

## Bindings and delivery

Eleven cumulative required hashes unchanged;344/349match; no newly edited bound file. Five carried mismatches:settingsBlock,AestheticPhoneSettings,SettingsDangerZone,CurrentPolicy,nativeAttachmentActions. BOUND FILES FINAL:no for cumulativeCS. Request remains current; no intermediate refresh. Only c37dee83c176ed08e030405e1a8b5117cf67bf8a is the client cherry-pick for the owner-granted interim web assembly.

Frontend lock2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e unchanged. All three Vercel guards false; activationAllowed=false. No build/install/deploy/production write/environment/native edit. Owned sweepcs2/sweepcs5 browsers and Vite4246 stopped. A16 untouched; historical preservation is not a fresh read.

MAIN UI TOUCHED:approved CS2 call refusal copy, disabled call actions and local room/retry state. No birthday UI change. SWEEP-SOCIAL ledger delta:0. Skills used:Playwright.

Next: in-call reporting against published server contracts, then missing CS6 scan-on-attach/optimistic delivery clients. Incorporate finalCSserver-source once, guarded ordinarybuild exactlock, ONE cumulative R3C+CS+719 client-source for contract review/iPhone parity/both-phone evidence. Calls remain encrypted in transit and not recorded; DMs remain server-readable. No owner action needed for this progress handoff.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-call-admission-and-birthday.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs2-cs5/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
