# Client parity retry a3 — signed and installed; consent pending

PLATFORM-SWEEP r3, `imac-parity-client`, execution `imac-mvvmng77-ifif9`.
Client `3eef61b3212a2a24bbebf739abd1d13b20a643ce`, input #1413,
causation `d92ced49-a535-4e8e-99e9-c582d899b751`. Native composition
`2d7e8fe071bdf5f6afd8c60d158a1d6030a81107`.

**Blocked: the owner must answer Apple's native age-range consent prompt.**
Signing and the in-place development installation are complete. This is not a
client-parity pass, release receipt, store validation, or owner acceptance.
The next retry must inspect this installed composition and continue; it must
not repeat this installation merely because the task was blocked.

## Start check and exact scope

Read context.md, the r3 directives, the iPhone skill and README, the injection
template, and board messages through #1425 together. Prior attempt a1 published
blocked #1418 and docs d43087157; a2 had no side effects. Local and remote
ios/platform-sweep both started at d43087157. The five inherited untracked
entries remained. Fetched origin/android/platform-sweep; its later a7e56ba1
work was not incorporated. The three #1413 artifact hashes still match.

The earlier 83/83 fixtures, ordinary mobile build, 349 legal bindings and
source review carry unchanged. Delta base remains 7f1d6b11; earlier physical
gaps remain unverified. The review snapshot stayed inside the managed worktree
at `.b6-builds/platform-sweep-client-parity-3eef61b3/`. No peer product source
was edited or merged. The server #1405 / PS-SAFE-API-012 blockers still apply.

## Signed build and installation evidence

**C — build, source and signature.** The owner directive #129 states that
Sign in with Apple and Declared Age Range were enabled for com.rorasocial.app
and authorizes refreshing its development profile through the existing Xcode
account. check_go(ios-build) returned GO with the fresh retry state supplied.
Retried only the signed Debug build, with the same settings recorded in the
original commands.md and `-allowProvisioningUpdates`. Xcode 26.3 (17C529),
iOS SDK 26.2, exited 0. No capability was removed or signing bypassed.

The refreshed iOS Team Provisioning Profile for com.rorasocial.app contains
`com.apple.developer.applesignin = [Default]` and
`com.apple.developer.declared-age-range = true`. Both are also in the signed
app's entitlements. `codesign --verify --deep --strict` passed. All 42 tracked
native files still match 2d7e8fe07. All 152 ordinary mobile files match the
signed bundle; its only two extra public files are the generated Cordova
bridge files. iPhone-only family [1], app identity 1.0.0(1), preserved WebView
host app.rorasocial.com, and the notification extension remain intact.

- Signed app executable SHA-256:
  `0e3ba5412ffbc3ffd68f7f482c6ab97a3471ef648801f28d572cc1804c7cd65c`.
- Signed Debug dylib SHA-256:
  `e4b24d794294faa0c0d47905c42e836f7866e63e6f93340c1770a901af69f0eb`.

**P2 — installed device, with separate Inspector evidence.** Fresh devicectl
reported unlocked. Before installation, native capture showed Main Feed with
no editor or dialog. Account28 authenticated successfully; all five recovery
rows matched the prior receipt. check_go(ios-install) returned GO with that
state. Exactly one in-place devicectl installation succeeded at
2026-10-31T01:33:28Z. Rora was activated through WDA.

Installed WKWebView reads independently confirm index.html SHA
`7df4a62237f9450c1993ca5bb0ef57f7e82c67822a7ba44c443d26b1f67bd335`
and assets/index-C-NAvdg4.js SHA
`e0c8b5b8e94ca15cb39a186043365cdecb0828e7467b9901e1de19ce975a9da5`.
These are local asset reads, not touch proof or a claim that every installed
asset was reread. The earlier optional bulk read of the old installed bundle
timed out; the old entry and index hash were identified independently. That
timeout did not trigger another install or any app-data change.

## Native consent and preservation

On launch, Apple's native alert says “Rora” would like to know the age range,
shows Adult, and offers **Share Age Range** and **Don't Share**. The app behind
it restored the owner's profile route. This establishes that the signed native
bridge reached the OS consent UI; it does not establish a returned signal or
server enforcement. The alert is captured in the isolated native accessibility
subtree. Raw screenshots stay in the local scratch directory because their
background contains profile content.

No choice was selected, no tap or swipe was made, and no age was submitted by
the reviewer. This is a real owner's privacy-consent choice. The task's Part 4
testing rule says “Age and country gates: mock or sandbox signals only”; this
prompt is not a sandbox signal. The owner must resolve it on-device before the
physical review continues. No passcode or age value is requested in a message.

Before, after-install and final preservation reads show account28, two drafts,
three old failed actions, zero mutations, and all five rows byte-identical by
hash. Working and durable journals both remain
`a29f619e919663ba6da52fccd528d20407bd87722d1845cc7911efed90f3210b`.
All four push-record hashes are unchanged. The Showcase test draft, empty DM
draft and failed shares2937/1849/1943 were preserved. SWEEP-SOCIAL ledger delta
zero; nothing was sent, removed, retried or discarded.

WDA and both USB forwards were stopped; final status reports no runner or
forward. The age consent was left untouched, so returning to Feed was not
possible without making that choice. No VoiceOver, text-size, network, account
or other device setting was changed.

## Disposition and continuation

| Item | Evidence added; remaining limitation |
| --- | --- |
| PS-3.11 | Signed development composition installed and preserved; remains in_progress, not a combined release install. |
| PS-AGE-API-031 / 910, PS-3.08 / .14 | Signed bridge presents OS consent; response, mock boundary cases and server behavior remain unverified. |
| PS-STORE-IOS-703, PS-3.09 / .16 | Development signing capability is available and installed; provider login and deletion revocation proof remain open. O-15 is not fully closed by a capability toggle. |
| PS-AGE-API-904 / PS-SAFE-API-014 | Source/fixture evidence carries; parent/minor physical flows remain unverified. |
| PS-UX-IOS-704 / PS-FUNC-IOS-717 | Physical follow-up and authorized draft cleanup remain open; no data was changed. |

No canonical finding changes status. Existing independently accepted facets
carry; no new shared-client defect was established. The review still owes
keyboard, safe areas, edge Back, VoiceOver and largest standard text checks on
the touched screens. Parent, update, age and country refusal states require
isolated fixtures. The installed live backend still does not certify those
Round 2 source contracts. No production deploy, environment change, SQL,
migration, store record, distribution or upload occurred. Legal activation
remains false. MAIN UI TOUCHED: none by iMac; the Android candidate contains
the previously authorized Main changes.

**Owner action:** on the iPhone, choose your preferred **Share Age Range** or
**Don't Share** in Apple's prompt. Leave Rora at Main Feed at a safe stopping
point, then run `admin retry imac imac-mvvmng77-ifif9`. Do not send a passcode
or age value. On retry, read this receipt first, inspect the installed entry,
take fresh preservation, and continue the missing physical checks without
reinstalling this unchanged composition.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md) for
native screenshots/accessibility, foregrounding and automation cleanup. The
stop is the actual owner's consent choice under the task's test fence, not a
renewed build-signing or passcode prerequisite.

CONTEXT FILE: context.md at this report's containing documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/client-parity-3eef61b3-retry-a3.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/client-parity-3eef61b3/retry-a3/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
