# PLATFORM-SWEEP — iMac context

## 1. RESUME HERE

Phase 1 evidence, task `imac-start`, execution `imac-mvspokid-4v8x6`.
Branch `ios/platform-sweep`, base fetched `origin/ios/verse-b6-s2` at
`1023f9a1f3dbc62a0d32963a267a15183f731a7f`. This file is part of the checkpoint
commit; the outgoing blocked handoff will bind that exact commit.
Last handoff: blocked publication pending at commit creation, causation
`40ac54b0-8baa-49e3-b0d2-e08d89b3973b` (#1047), stable dedup
`imac-mvspokid-4v8x6-phone-unlock`. No sweep source/findings completed yet.
Read the board once on retry to see whether the owed blocked handoff was sent.

**Stop condition: iPhone locked.** Xcode explicitly refused WDA launch with
“Unlock iPhone to Continue”. Owner must unlock locally, leave Rora idle at Feed,
and send `imac-input`. Do not ask for the passcode or retry until that input.

## 2. Next step

After owner unlock input, fresh preservation of account 28/session/drafts/failed
actions/pending work and installed assets. Resume PS-1.12 security/privacy;
then PS-1.14 store/archive drafts and PS-1.13 flows/accessibility/CP rows.
Report contains the audit scope and remaining checks. Phase 1 has no product fixes.

## 3. Open items and register IDs

PS-1.12, PS-1.13, PS-1.14 proposed in_progress. PS-STORE-IOS-700 open P1:
both native targets include iPad, contrary to iPhone-only launch scope.
No previous finding closed. All cross-check/fix/release/seal items await inputs.
Full Phase 1 and the final findings handoff are not done. Urgent L1 review awaits
an exact server-source; do not infer a review task from peer context.

## 4. Phone/preservation state

Expected account 28, ordinary Debug ZIP
`527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`,
client `ccee4b3f49c8df3767257d44e2a45bd81913d373`. Existing local artifact
rehashed and matches prior receipt. Fresh installed/preservation read blocked.
Native trees match between this branch base and client ccee4b3f; shared trees do
not. Never archive the old shared client as though it were the installed client.

No taps, app launch, build/install of Rora, social action, setting/network change,
or account transition. Social ledger empty. WDA attempt was authorized by
check_go(ios-build), then interrupted; iphone stop confirmed runner/forwards off,
lock free. Device itself not changed. Historical draft counts are not a fresh
preservation boundary. No private capture or session copy was created.

## 5. What not to redo

Base fetched; all three Vercel guards false. Xcode 26.3 (17C529), iOS SDK 26.2.
Local artifact hash and native-tree equivalence in evidence/start/source-and-artifact.json.
Five inherited untracked entries preserved: .b6-builds/, one B5 readiness report,
three B6 reconnect reports. No product files changed; MAIN UI TOUCHED: none.
Do not reset/clean them, open parking files, alter production, or start fixes
before fix-plan. Keep B4/B5 outer-scroll hold and activationAllowed=false.
Skills used: rora-iphone; README read. Current batch authorizations supersede
its older social restrictions. End automation each turn with iphone stop.

Owner resume command:

```sh
relay admin request PLATFORM-SWEEP 1 imac-input imac "iPhone unlocked, Rora idle at Main Feed; resume the fresh preservation read and Phase 1 audit."
```
