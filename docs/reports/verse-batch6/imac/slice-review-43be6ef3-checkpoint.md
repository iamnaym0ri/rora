# Final D/E slice review — exact 43be6ef3 checkpoint

**Owner action required: enable XCTest UI Automation on the iPhone. No slice verdict yet.** The native screen displays **“Enter iPhone Passcode for ‘XCTest’ — Enable UI Automation.”** No passcode was requested in chat, entered, or bypassed. Neither prepared artifact was installed. This checkpoint preserves completed source/build/Android evidence so the same review can resume without repeating it.

22 October 2026 UTC / 21 October Central. FRESH SESSION: yes. Task `imac-review-slice`, execution `imac-mviw1khe-uwqks`; input #711 / `0d69f66e-6893-43ae-8b7f-9f29a10b371f`. This is the last scheduled slice review, interrupted by an owner-only prerequisite; it does not consume evidence as a review-pass or establish a product defect.

## Exact source and preparation [C/I]

- Client `43be6ef3c6d98ee10ac11123b3d631e0105ab8c1`, fetched from `origin/android/verse-b6`.
- Product `446e324bd4deb6f2bdfd99f6392bb4dfb05dcc49`; frontend, both native trees, backend and shared trees equal the publication.
- Native contribution `1a00eb448dc2ff5ff0695c1a3799c8689ed527c8`.
- Review composition `bd27d66e8f6f12a5691c9d098e2985d226eff8a7`, branch `ios/review-43be6-combined`, checkout `/Users/josh/Projects/rora-main-b4/.b6-builds/unit-e-43be6`. Exactly the three native files differ from the client. No shared-client or backend edit by iMac.
- All four validated input artifact hashes match. All **2,614 entries** in the supplied manifest match; the reported 2,616 total additionally counts the two manifest/verification files. Independent recalculation of all **804** Android assertions passes: 294 keyboard observations (100 Hub, 194 Showcase), dismissal and retained fields, exact returns, media, chooser and preservation. APK signing/install claims remain attributed to Android's receipt; no local APK inspection is claimed.

[Source verification](evidence/slice-review-43be6ef3/source-verification.json), [independent Android checks](evidence/slice-review-43be6ef3/android-independent.json) and [artifact receipt](evidence/slice-review-43be6ef3/artifacts.json) bind the checkpoint.

Reader runtime/layout source, Creator JSX, approved Q12 CSS and Design Studio source equal #702. The shared phone command CSS adds only the resource textarea height limit; this changed input still needs native review. The only changed file under `src/main/` adds the exact Showcase V2 contract binding to the existing registry. It changes Verse Studio admission, not Main presentation.

Source tracing also confirms the chooser's appearance helper requires `.rora-verse-runtime[data-verse-phone=true]`; absent that host, Main keeps its prior styling and worded Cancel. The shared Showcase comment export defaults `iconButtons=false`, preserving Main callers; the native Showcase wrapper opts in. Error ownership requires explicit caller flags and bounded endpoint matches. These are source findings, not blanket Main regression certification.

## Independent isolated checks [I]

**78/78 pass**, desktop WebKit at414×896 with two workers on isolated port4196,6.7minutes. Coverage:14 Hub correction cases,15 Showcase operation cases,15 Studio/legacy cases,8 secondary/role cases,21 primary/public/return/desktop-tablet cases,3 chooser cases (including unchanged Main),2 resource input cases. This proves source behavior in isolated browser fixtures, not native keyboard or iPhone quality.

The cases include all nine layout/generation Studio Apply/reload round-trips; explicit true/absent/failed fresh runtime recovery; held and ambiguous media without blind replay; statement exact-payload retry; late upload/save navigation; signed-out canonical URL/null refusal; role filtering; access-loss removal; gallery/Main return; Hub profile fields and management utility names; and the large resource input correction. [Reproducible receipt](evidence/slice-review-43be6ef3/isolated-verification.json) binds the exact command/config and [complete pass log](evidence/slice-review-43be6ef3/isolated-tests.txt).

The first reviewer run mistakenly used Playwright's default desktop viewport, so phone-only selectors failed against desktop renderers. That interrupted run is retained as `isolated-wrong-viewport.txt`; the configuration alone was corrected to414×896 before the full78-case pass. No product change was made and no product failure was hidden. Legal verification reports exactly the four inherited readiness issues, no binding mismatch, `activationAllowed=false`.

## Builds, not installations [C/I]

Both builds were separately allowed by `check_go("ios-build")`. Normal established signing and site origin `https://rorasocial.com` remain. Both Xcode builds succeeded. The ordinary build ran mandatory command isolation **17**, operation contracts **18/18**, freeze **9603/9603**, and the private-data bundle check with zero forbidden findings.

| Artifact | ZIP SHA256 | Verified contents |
| --- | --- | --- |
| Ordinary | `9c3892278319b38f880e45f20fc67f82087ab7c9b821e5e1d85f65cc1dff57ef` |152 public assets; no fixture markers; `app.rorasocial.com` WebView host|
| Isolated D/E | `bb127761b44a1f26d20c2e25d464108c031571cee6b0c3f5105f7c14132db025` |158 assets; isolated `b6-reader-fixture.local`; exact supplied 29-variant/five-media fixture data|

Certificate SHA256 is unchanged: `f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`. Strict codesign and existing entitlements match. Artifacts are in `.b6-builds/unit-e-review-artifacts/{ordinary,fixture}.{app,zip}`. These are development review artifacts, never combined-R release artifacts. Reuse them after checking their recorded hashes; do not rebuild merely to refresh a label. Fresh readiness, preservation and `check_go("ios-install")` are still required before each installation.

The fixture imports only the current source's opt-in adapter, stubs notifications, denies external transport, refuses real mutations and isolates browser storage. Its synthetic media map is exact, not a production-host substitution. Successful writes and faults belong to isolated browser tests.

## Native prerequisite and safety

Web Inspector read-only inspection reached the existing ordinary build at `capacitor://app.rorasocial.com/main/feed`, visible. CoreDevice reported `passcodeRequired=false` and `unlockedSinceBoot=true`; those do **not** prove UI automation is enabled. The first XCTest attempt failed with “Timed out while enabling automation mode.” A bounded second start reached the same OS passcode prompt. A native DVT screenshot, not DOM geometry, confirmed it. The private screenshot is retained outside Git; its SHA and exact path are in [device-blocker.json](evidence/slice-review-43be6ef3/device-blocker.json). The small part of the real Feed behind the OS prompt is not republished.

The [rora-iphone skill](/Users/josh/.codex/skills/rora-iphone/SKILL.md) explicitly says: **“If the phone is locked or shows an OS passcode/trust prompt, stop and request that one owner prerequisite.”** That instruction applies to the measured XCTest prompt. Phone work stopped immediately on seeing it. The runner and both forwards are stopped; [final automation status](evidence/slice-review-43be6ef3/automation-final-status.json) confirms this. No native tap, typing, install, uninstall, logout, account switch, storage clear or phone networking change occurred. The existing ordinary build remains installed. The OS prompt was not dismissed by the agent, so a final unobstructed Feed screen is not claimed.

No fresh account28 journal/push/draft comparison was completed this turn. The last historical receipt remains #702's account28 /26 drafts +3 failed actions; do not substitute it for the next install's fresh inspection. No owner data change is attributed to this checkpoint.

**One owner prerequisite:** on the iPhone, enter its passcode into the XCTest “Enable UI Automation” prompt. If the prompt disappeared when automation stopped, run `/Users/josh/.local/share/rora-ios-device/bin/iphone start` on the iMac to present it again, then approve it on the phone. Leave Rora idle on Feed. Do not send the passcode to an agent. Then run:

```sh
relay admin request VERSE-B6 1 iphone-observation imac "XCTest UI Automation enabled on the iPhone; Rora is idle on Feed. Resume exact 43be6ef3 D/E slice review from the saved artifacts."
```

The coordinator should resume this exact review/checkpoint. Neither a product fix request nor a new candidate is required for this device prerequisite.

## Review disposition and remaining scope

The four prior Hub acceptance findings remain **awaiting iPhone re-check**, not closed by Android-only evidence or desktop tests: I6-D-INPUT-01, I6-D-ICON-01, I6-D-UTILITY-01, I6-D-PROFILE-01. Include F6-D-STATUS-01. Carry #702's unchanged Hub/Reader passes by the exact source map.

Full Showcase physical review remains: all three homes and both configured identities; gallery/work/discussion/return; role-filtered task pages; V1/V2/unbound Studio; held/unavailable media; signed-out wall and canonical Share under owner Q4=B; exact Main return; every input and primary-action visibility under native1a00; V18 and Main-level quality. F6-E-DEVICE-01's Android chooser is intentionally a system chooser on iOS; verify the platform's actual path without claiming the Android portal is iOS UI. F6-E-RESOURCE-01 needs the repaired large note body measured on iPhone.

NR-1/C6-NATIVE-01 remains binding. No native1a00 release clearance is implied. Aesthetic/live legacy input classes and final candidate/release coverage remain separately open. No migration, deployment, production API change, owner acceptance or B6-1.26 delivery occurred.

VERSE DIRECTION: D1–D8 and D10 advanced only through C/I and the inspected Android component; no new paired P2 score. D4's Android homes show different arrangements, and source preserves configuration and roles; full two-phone scoring remains pending. D9 carries its approved principles, with no new design-kit decision this turn. MAIN UI TOUCHED: none by iMac; only prior approvals **owner Q5/Q10/Q12 21 Oct** carried in reviewed source. NEW SYSTEM: none. V18 word exceptions remain the explicit Exit Verse and the documented consequential/ambiguous choices; no new exception granted.

Implemented: Android's exact slice. Independently reviewed: source/Android evidence and the 78 isolated checks above only. Installed and observed: no new iPhone installation or product gesture. Owner accepted: no implementation acceptance. Blocked: owner-only XCTest permission, I6-E-DEVICE-01.

CONTEXT FILE: `/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md`; publication commit is bound in the relay handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/slice-review-43be6ef3-checkpoint.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-43be6ef3/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
