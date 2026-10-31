# App Store working drafts — not submitted

Pinned to the PLATFORM-SWEEP 28 October 2026 criteria. Owner approval and the
final release remain outstanding. These notes must be updated from the verified
final app and server register before submission; they do not claim a ready listing.

## Readiness and carried findings

| Item | Current evidence | State |
|---|---|---|
| Apple 1.2 filtering / report / block / contact | In-app Settings → Support and Legal reached on the iPhone with native taps. Support exposes bug/feedback forms; Legal exposes Terms/Privacy links. No form submitted. | Server PS-SAFE-API-011 P0 at 240c52d2 supersedes R-015: text filtering gaps remain despite stricter pre-save Verse identity checks. Full report/block/contact/reply-time proof remains bounded as in final-findings.md. A Support screen alone is not complete 1.2 evidence. |
| Apple 4.8 login | Installed-app readiness GET returned Google/Discord true, Apple false; source visibility gates agree. | PS-STORE-IOS-703 P0, carries R-016 open. Owner chooses enable Apple or remove third-party login on iOS. |
| Apple 5.1.1(v) deletion | Native iPhone walk reached final empty confirmation and cancelled at default/largest standard text; account28 preserved. | End-to-end completion remains P0 PS-DEL-API-008 / SR-PURGE-COPYREVIEW-01, server 490ff2e1. Never submit deletion of28. |
| iPhone-only launch | Both target device families and local archive still include iPad. | PS-STORE-IOS-700 P1. Phase 3 change under the addendum. |
| Privacy manifest | Messages, Contacts, CustomerSupport and OtherDiagnosticData absent from the unchanged archive. | PS-PRIV-IOS-701 P1. Draft mapping in privacy-storage-audit.md; actual console labels/provider retention unresolved. |
| Toolchain/archive | Xcode 26.3, iOS26.2, successful Release archive, app/extension local validation and signature check. | App Store Connect validation outstanding. Development signing is not final distribution signing. |

The 4.8 finding is based on the absence of a privacy-preserving equivalent
login option in the evidenced configuration; no documented exception applies
to this general social app. [Apple login-service requirements](https://developer.apple.com/app-store/review/guidelines/#login-services).

## Export compliance draft for owner confirmation

Current built declaration: `ITSAppUsesNonExemptEncryption=false`. Inspected
native paths use platform TLS, and the product's call transport uses standard
WebRTC transport security; no custom encryption framework appears in the native
package graph. Proposed form answer remains **uses only exempt encryption**,
subject to the owner's confirmation of the final shipped dependency inventory.
Do not change export answers merely to bypass a validation question. The final
archive/export must repeat this inventory; server-side protection is not proof
of what is linked in the app.

## Age-rating worksheet

| Question family | Draft answer / remaining fact |
|---|---|
| User-generated content | Yes: Verse posts, works, comments and profiles. |
| Messaging/chat | Yes: direct/group messages and the app's communication features. |
| Minimum age / age assurance | Product minimum 16, self-declared birthday enforced server-side per brief. Do not claim store age signals or parental controls exist before D3 is verified. |
| Parental controls | Not demonstrated; owner console facts and D3 implementation pending. |
| In-app unrestricted web access | Source opens external links via platform handling; confirm final embedded-browser behaviour before selecting the questionnaire answer. |
| Advertising, gambling, contests, purchases | Do not infer from absence of a native SDK. Reconcile full product/monetisation inventory and owner listing facts before answering. |
| Violence, profanity, sexual material and other content-frequency questions | No-NSFW policy is not a measurement of UGC frequency. Reconcile moderation capabilities and launch content inventory; no illegal/sexual test media. |
| Resulting age rating | at seal (owner registers and completes App Store Connect questionnaire). Apply an allowed override if calculated rating is below the product's minimum age. |

Apple calculates the rating from the questionnaire; a product minimum is not
itself the resulting store rating. [Age-rating setup](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/)
and [definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/).

## Reviewer-notes draft and account plan

Rora is a community social app. Verses are built-in content experiences using
shared app code and server-authorised data. Reviewers should be given a stable,
owner-created reviewer account with access to representative existing test
Verses, generated non-person imagery, and readable example conversations that
belong to owner-controlled accounts. Agents must not create this account.

Populate final notes only after release verification:

- Login method and credentials supplied privately through App Store Connect;
  no credentials in git or relay messages.
- Navigation to Reader, Channel Hub and Showcase content; report/block paths
  and contact page; Settings account deletion entry and expected completion.
- Any required two-factor/review access arranged by the owner without disabling
  security on real accounts or granting moderation privileges.
- Supported iPhone orientation/device scope and privacy-sensitive permission
  prompts; no assertion of iPad support after the approved removal.
- Disclose any incomplete launch functionality truthfully. Do not tell reviewers
  that filtering, purge, Apple login or age signals work until evidence closes
  the relevant register items.

## PS-1.14: current owner seal prerequisite

Owner directive#184 supersedes the earlier statement that an App Store Connect
record existed. **No App Store Connect record exists by owner choice.** The
owner registers it at the seal. PS-STORE-IOS-715 is **resolved, not a defect**:
Xcode's offer to create a record was expected. Removed from the defect register
and P1 totals; history is retained in evidence/final/store-seal-prerequisite.json.
This is neither a code fix nor accepted risk nor successful App Store validation.

Validate App waits for registration and store-build-ios at the seal. Never
create a record or accept Xcode's offer. No new validation attempt this turn.
Record the final certificate/profile/result then, with no Distribute App or
upload absent explicit authorization. Console-dependent listing, agreement,
App Privacy and age-answer facts: **at seal (owner registers)**.

Current development archive remains
`/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-audit/Rora-audit-ccee4b3f.xcarchive`.
Local development signature/structure checks are distinct from distribution
signing and App Store validation. AXIsProcessTrusted became true previously;
no new Accessibility grant is needed. Prior CLI destination rejection and
Organizer creation prompt do not establish any App Store rejection.

## iPhone screenshot plan

Prepare accurate screenshots from the final reviewed build: Feed/Joined Verse
entry, Verse Library, Reader, Channel Hub, Showcase, owner-controlled conversation,
and profile/settings. Use only permitted test content and generated shapes/text;
no other members' private content or owner notification overlays in store assets.
The private audit captures are not marketing assets.

Use an accepted large iPhone screenshot size, for example 1320×2868 portrait
for the 6.9-inch set; Apple's specifications also permit listed alternative sizes.
The current iPhone11 WDA captures are 828×1792 and are evidence, not ready-made
store screenshots. Capture an actual correctly sized device/simulator render;
do not simply stretch those captures. No iPad screenshot set is planned for the
iPhone-only release. [Apple screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/).

## Latest installed scope and attribution

See `flow-audit.md` for the lifecycle walk, P2 PS-UX-IOS-704 (blank Close
icon), text-size restoration and owner-deferred VoiceOver coverage. These do
not certify complete accessibility or account erasure. Server facts above are
attributed to `490ff2e1be35de2e6a2378bb9e31acd8f14b9576`,
`docs/reports/platform-sweep-2026-10/server/findings.json`, not an iMac
production query or crosscheck verdict. ASC validation is deferred to the seal by the owner.

Latest Apple1.2 report sample: account28 natively reported30's tagged DM336
with spam once, accepted201/open, receipt7b819c68-2ede-4e19-b566-132a852236f9.
Server#1107 now proves attributed triage, soft-hide, restore and resolved_no_action
closure; receipt evidence/final/portal-closure.json. Own337 cleanup is still due.
Block remains defective (716 duplicate of Android413). No appeal was exercised.
See core-flow-audit.md and social-ledger.md.

## Historical validation/privacy attempts (superseded by owner#184)

The subsequent supported CLI method=validation attempt with destination=export
stopped at option validation (exit70, destination must be upload). No retry with
upload occurred; no App Store validation result or distribution signing choice
was produced. See privacy-storage-audit.md and evidence/privacy/validation-attempt.json.
Validate App now waits until the seal. Submitted App Privacy answers are
at seal (owner registers). Draft mappings do not assert a listing mismatch.

## Historical Organizer attempt

Execution imac-mvsv8x7q-f1hkf: AXIsProcessTrusted=true; direct Accessibility
navigation reaches Organizer. With check_go allowed, opened the same archive,
pressed Validate App and its recommended Validate method. Xcode proposed
creating com.rorasocial.app in App Store Connect despite the owner's existing
record/team fact. Cancelled before Next. No app record created, certificate or
profile selected, export or upload. This is a discovery/setup prompt, not a
Store rejection. The then-recorded PS-STORE-IOS-715 P1 is now withdrawn as
not a defect under owner#184; no app record was supposed to exist yet.
Receipt: evidence/l1-review-8a34c002/organizer-validation.json. No owner
reconciliation/retry request remains from that earlier contradictory fact.


Final Phase1 disposition (29Oct, cleanup execution imac-mvt0ugoe-mh3ol):
[final-findings.md](final-findings.md) is current. iMac crosscheck#1138 passed
server findings240c52d2; its011 is OPEN/P0. The two neutral reports are closed,
and own337 now has DELETE200/reopen cleanup proof.717's upload/draft residue
remains; no successful publishing or final L1 phone proof is claimed. Archive
and signature checks carry unchanged. Validate App/distribution signing and
console facts remain at seal(owner registers). No new build, validation,
record creation, upload or submission occurred in this final evidence turn.
