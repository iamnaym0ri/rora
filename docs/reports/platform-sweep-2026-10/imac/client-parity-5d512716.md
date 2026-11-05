# Final 2.2.5 iPhone parity — automation prerequisite blocked

PLATFORM-SWEEP r3 / imac-parity-client / imac-mw35xt6y-upk9c.a1.
Client **5d5127165aa171777ca312deecc40ab9542c054c** (#2042), intended native
**d2c298e715dafa0a30bcee6260f50e8eefd36601**. Prior client review #2009 was
3863279de129cc8d2064596fd94fad43c4373f7f. Last server binding pass #2041,
docs 5de7c6e4055226008c0dd8ea2bda3cbf77868791, carries.

**Blocked before preservation/build/install.** A single start of the existing
WebDriverAgent runner using `xcodebuild test-without-building` failed:

> The test runner failed to initialize for UI testing. (Underlying Error: Timed out while enabling automation mode.)

The current run started at 2026-11-05T06:28:13Z and failed at 06:29:30Z.
A read-only CoreDevice lock query at 06:29:29Z reported `passcodeRequired=false`
and `unlockedSinceBoot=true`. This is an automation initialization failure,
not a claim that the phone is locked or that a particular prompt was observed.
No screenshot, foreground, account, draft/pending-work or installed-build read
could be obtained. The startup waiter was stopped after the runner failed;
WebDriverAgent and both USB forwards are stopped. No restart loop was attempted.

## Completed and limits

Fetched the exact client source and docs receipt
70ad7cde19657045387a4d834b3d95908ba23025. All **8/8** supplied SHA256s match.
Receipt differs only in eight Android docs/evidence paths. The candidate's
backend and shared trees equal reviewed aeebc5af. Android's exact-head 10/10
hosted-CI result remains supplied evidence, not a new CI query. The cumulative
83-path client delta and the receipt/composer changes were inspected for scope;
client behavior review is incomplete. No source/fixture or physical parity pass
is claimed. Prior accepted facets carry only at their original scope.

No product build, install, test suite, social action or native flow input occurred.
No check_go was requested because fresh preservation could not be established.
No product files changed; all five inherited untracked paths are retained.

## Resume

Owner: on the iPhone, check Settings > Developer > Enable UI Automation, handle
any automation authorization prompt locally, and leave Rora open and awake.
Then admin retry imac imac-mw35xt6y-upk9c. Never send the passcode in chat.
The review task has no progress handoff form, so its required verdict is blocked.

After that prerequisite: fresh foreground and preservation/installed-build read,
then finish delta source/fixture review. Recheck production R2.2.4 compatibility:
the new text-receipt adapter requires typed operation receipts, so successful
posting against the older server is not established by source-only inspection.
Preserve the historical #2009 draft. For the newly authorized post, select a
separate empty draft scope in an existing Verse after inspecting current state;
do not overwrite the retained Aesthetic Verse1/persona1 new-post scope.
Then ONE guarded ordinary build/native d2c298e7 and ONE in-place install, followed
by the scheduled targeted flows. No build/install of 5d512716 happened this turn.

The latest coordinator note authorizes a NEW text-only Only-me post while leaving
the old unknown attempt untouched. It supersedes the earlier blanket wait on any
new post; it does not authorize retry/discard of the retained attempt. 722/742,
remaining half sheets/keyboard, own send/W21, viewer Save/zoom, island, cold/warm
bare/app links, internal post swipe, C731 and accessibility remain unverified on
this candidate. Real calls remain after release. Historical account28 reconciliation,
PS466 tooling, migrations and release grants remain separately scheduled.

Last-known phone state is #2009, not a fresh claim: client3863279d/native d2c298e7,
11 journal rows including the retained unknown sweep draft; original10 preserved
then. Attempt time 2026-11-04T21:11:14.350054Z, caption
`[sweep-test] iPhone 225 cold-focus deletion 20261104`. No outcome or cleanup claim.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).
The task's fresh-preservation prerequisite could not be met with automation
unavailable. No request for routine taps or a passcode disclosure.
MAIN UI TOUCHED: none. SWEEP-SOCIAL delta: zero. No production write/deploy,
environment, account, device-setting, store or email action.

Evidence: `evidence/client-parity-5d512716/`. CONTEXT FILE:
`docs/reports/platform-sweep-2026-10/imac/context.md` at the containing docs commit.
