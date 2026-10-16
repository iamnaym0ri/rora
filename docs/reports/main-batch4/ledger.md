# MAIN-B4 — live requirement ledger

**Checkpoint U8 / input I5:** [Comments viewport and caret investigation](android/unit-8-comments-viewport.md), implementation [`94ba449555667462aafe647b8d94051f0650dcb5`](https://github.com/iamnaym0ri/rora/commit/94ba449555667462aafe647b8d94051f0650dcb5), [integrity](android/unit-8-integrity.json). `I5` is exact fetched iOS `c7f8c0083a92f913e429f1255f753ab01fb68b4d`, #126 / `0db30e1c-4763-44a8-b34a-4b713471abb0`; four artifacts and four published captures match. Native R12 empty half-mode caret is reproduced twice, full/typed comparisons inside. Cause remains unproven. U8 separates full modal coverage from panel sizing, removes passive height animation and Main-wide touch suppression, preserves outer inert ownership. Both desktop browsers and 23 focused tests pass. Native correction, independent review and owner acceptance remain open. Continuation #128 source and two artifacts also fetched/verified; four in-progress files preserved across dispatches.

**Checkpoint S5:** [Attachment contract consumption](android/server-5-attachment-contract.md), [receipt](android/server-5-consumption.json). Exact fetched server `2739c3428e54a94cfb33c2b6cf9633c10a312d5f`, #120 / `31214e71-d61f-41aa-9b6a-3270edcc8d0a`; all seven hashes match. C-8.1 defines inclusive50,000,000 bytes, preserved counts3/1, selected aggregates150,000,000/50,000,000 and future per-file staging. No runtime change needed: existing12MiB/10MiB rules match the current contract.16 tests and metadata/receipt boundaries pass. C-8.2 routes plus backend/schema/configuration receipts remain required before enabling larger uploads; no deployed/installed or owner-accepted50MB claim.

**Checkpoint U7 / input I4:** [Native avatar delivery and identity](android/unit-7-native-avatars.md), implementation [`d85c52005a84b50c61a1dd1015fe6485236eadc7`](https://github.com/iamnaym0ri/rora/commit/d85c52005a84b50c61a1dd1015fe6485236eadc7), [integrity](android/unit-7-integrity.json). `I4` is fetched iOS `b52f373197f1717c21525c644f62a67ce4f393b8`, #116 / `c257da51-c980-433a-befb-9ec369b15386`; all four hashes match. Native R12 creator28/persona315 failures and My Library comparison are baseline evidence only. U7 protects Look Into images, adds native discussion decode fallbacks and removes Main-avatar substitution for missing native persona pictures. Four journeys per browser and32 tests pass. S4 already covers the preview change. Corrected phone/other-person/friend31 decode, independent client review and owner acceptance remain open.

**Owner:** Android. Seeded from `3ec3a784751ceb72739cfed574edf12a6d53dfbd:docs/batch4/ledger.md` in the read-only relay context; stable IDs retained. Appendix A remains authoritative.

**Checkpoint S4:** [Preview creator avatar adaptation](android/server-4-adaptation.md), implementation [`78e9ac7304a260f1adc7dd9599d92a56b07d5409`](https://github.com/iamnaym0ri/rora/commit/78e9ac7304a260f1adc7dd9599d92a56b07d5409), [consumption receipt](android/server-4-consumption.json). `S4` is exact fetched server `99b30458b3574cf52412f2976a231bba22259b4c`, #105 / `8803e11a-b39a-4572-9198-b462d3fdb3d7`; all five hashes match. C-5.3 keeps creator Main-profile identity and navigation. Preview uses protected delivery with null/denied/decode fallbacks, unchanged circular size/crop and request scoping. Both browser journeys and14 tests pass. Server permitted creator28 decode carried separately; installed responses/rendering, independent complete-client review and owner acceptance remain open. Server backend/two backend legal bindings must be preserved in final assembly.

**Checkpoint U6 / input I3:** [Attachment preview source](android/unit-6-attachments.md), implementation [`565e3c44cea1d14c4fcf101c06cf5a4b9fef6258`](https://github.com/iamnaym0ri/rora/commit/565e3c44cea1d14c4fcf101c06cf5a4b9fef6258), [integrity](android/unit-6-integrity.json). `I3` is fetched iOS `0f5dcf68bdade33fd6af723b69c52f285e0a6342`, #96 / `f99fb2ab-0a6b-4736-b45f-cd59dfa2e437`; all four hashes match. Native R12 two-selection/cancellation does not prove imported previews. U6 renders compact local media and keeps original document names. Chromium video playback passes; Windows WebKit rejects the same blob in a plain video element, so valid WebKit/iPhone playback remains unverified. Existing limits/counts retained pending server C-8.x; no installed correction, independent candidate review or owner acceptance.

**Checkpoint S3:** [Share avatar contract/decode adaptation](android/server-3-adaptation.md), implementation [`00776850c5e3504b477a48b20097ec46349889bc`](https://github.com/iamnaym0ri/rora/commit/00776850c5e3504b477a48b20097ec46349889bc), [consumption receipt](android/server-3-consumption.json). `S3` is exact fetched server `59f9d63cee96d30a45591f7d521707f9b9cb038f`, #94 / `60b2c654-07b3-4717-927e-ed9bceac7980`; all six hashes match. C-5.2 Main-profile projection fits the existing read/merge. Shared Share avatars now fall back after blob/external decode failure. Local browser/source evidence only: three permitted anonymous server decodes carried; profile31 authenticated phone decode and deployed recipient responses remain open. Server backend is preserved for final assembly; no complete-client review, installed correction or owner acceptance.

**Checkpoint S2:** [Native reply/Feed adaptation](android/server-2-adaptation.md), implementation [`ee90daa363ddb7b77b563601fd09562301c3af49`](https://github.com/iamnaym0ri/rora/commit/ee90daa363ddb7b77b563601fd09562301c3af49), [consumption receipt](android/server-2-consumption.json). `S2` is exact fetched server `e321625bf7ec415829898bb4fd8d0d19c03be805`, #82 / `3c16fc05-4761-406d-8ca0-c8e0f7fcab04`; all five hashes match. C-3.2 native per-root reply controls and C-4.3 empty Feed continuation are locally verified in both browsers. Server Feed authority/Reader avatar corrections are carried as source evidence, not deployment/phone proof. Native and root cursors remain separate; publication/Main completeness remains open. Client backend lineage remains untouched for final server assembly. No independent complete-client review, installed correction or owner acceptance.

**Checkpoint U5 / input I2:** [Share/Search source correction](android/unit-5-share-search.md), implementation [`86c18706ddadd9a8cee8e61edd64e567b29a7356`](https://github.com/iamnaym0ri/rora/commit/86c18706ddadd9a8cee8e61edd64e567b29a7356), [integrity](android/unit-5-integrity.json). `I2` is fetched iOS source `71fab4996b7b72099f44236a1b3a41dec483ed09`, #78 / `eb0b0d10-8e20-4e70-aa75-f547ac6b5e86`; three artifact hashes match. Native R12 seam/oval/null-avatar evidence is distinct from U5 browser fixes. Header is outside the scroller and stays opaque in transitions; friend images reuse protected loading with circular crop; Search has a32px circle independent of its76×50 hit region. Both browser engines pass affected fixtures; permitted production avatar projection/decode and installed phone regression remain open. No independent client review or owner acceptance.

**Checkpoint U4 / input I1:** [Create viewport correction and evidence limits](android/unit-4-create.md), implementation [`66beaf5fefb873674a1ec831e7ead27daa8d730b`](https://github.com/iamnaym0ri/rora/commit/66beaf5fefb873674a1ec831e7ead27daa8d730b), [integrity receipt](android/unit-4-integrity.json). `I1` is exact fetched iOS source `2e6d1d4646036e1a7e240c33176f8623a385a93c`, #68 / `c8dda817-8ae5-4acf-a79c-c9b3fb00d424`, with all three supplied hashes verified and inherited native comments findings read. `U4` is shared Create keyboard/coverage/reveal, fixed Main body, empty-preview scroll and focus cleanup, verified only in isolated browsers. I1 native observations are installed **R12 failures/baseline evidence**, never U4 proof. Server #75 / `cfefcb0a-e2c8-4ea7-ac28-49230b516d37` flags B4-IOS-R1: state-dependent header paint loss remains unresolved despite compensated DOM bounds. No independent client review, new install or owner acceptance.

**Latest observation D1:** [Android managed native-control receipt](android/device-control.md), [labelled evidence](android/device-control-evidence.json). Owner #67 `d7526de3-7715-476a-a675-a33f9af45b96`, setup receipt #55 `b39e8373-9f96-4a24-ab5e-a3ee1df6dd2e`. Native adb touch/keyboard plus screencaps on the installed R12 baseline; measurements labelled js-inspection. Complete journal unchanged (13 drafts/0 actions), phone returned to launcher, lock/forwards cleared. No new client installed or owner acceptance. The relay publication pins this documentation-only checkpoint; runtime remains U3.

**Checkpoint U3:** [Profile publication comments](android/unit-3-profile-comments.md), implementation [`907bf8a4246b2e1538716f1a48ce901eca40bba7`](https://github.com/iamnaym0ri/rora/commit/907bf8a4246b2e1538716f1a48ce901eca40bba7). `U3` means the canonical publication adapter, shared inline/full controller and composer, compact row budget and linked browser evidence. Consumed exact client-progress #61, message `1f8811a9-7dc7-44c6-8496-8452afe5e1c3`, commit `004919d366c51ec6351a91f30f0cb767e2da1b0a`, fetched and both artifact hashes verified. Publication pagination and create receipts are missing; section 14 remains partial. No new independent/device/owner evidence.

**Checkpoint U2:** [native recipe composers](android/unit-2-native-comments.md), implementation [`f0509e356cc71bb342de7b04d935ac13ecc23491`](https://github.com/iamnaym0ri/rora/commit/f0509e356cc71bb342de7b04d935ac13ecc23491). `U2` means shared controller extraction plus standalone Reader/Showcase adaptation and the linked isolated browser evidence. Input client progress #56, message `86c7713f-2848-4790-ad71-2b408aa08b5b`, source `32bae57de493c9e5ea41ec2292dbe00f7fd5370f`, fetched and artifact verified. Profile adaptation follows in U3; this prior evidence remains historical. No new independent, device or owner evidence.

**Checkpoint S1:** [first server contract adaptation](android/server-1-adaptation.md), client implementation [`f2f07e8ab38d67f4882d94233e0a41e6dd84c52e`](https://github.com/iamnaym0ri/rora/commit/f2f07e8ab38d67f4882d94233e0a41e6dd84c52e). `S1` references server message `78a7a6f3-b40b-4b99-85a4-9fc0911ee501` (#48), fetched source `b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9`, verified in [the consumption receipt](android/server-1-consumption.json). Its metadata/pure-policy evidence is not authenticated phone proof. Read-error adaptation is implemented; server Feed/media corrections remain pending.

**Checkpoint U1:** [Joined Feed comments](android/unit-1-comments.md), implementation [`07e6c64371d9bc271134e0804aa1c1760714ad28`](https://github.com/iamnaym0ri/rora/commit/07e6c64371d9bc271134e0804aa1c1760714ad28). This checkpoint is partial source work. No Batch 4 independent review, phone installation/observation or owner acceptance is recorded. `U1` in the table means that exact implementation plus its linked isolated/browser evidence, only within the stated scope.

**Consumed inputs:** owner kickoff `1890666d-29ec-440d-ad09-f051fcb64411` (#42). Baseline R12 `8de78a8b100e91055ed02401c9864bdb53af21c2`; server operative records `a85ec0effb3f2ff05771f36682f68afce669bc63`; Android receipt `69b976adf2b606b79376ca0a9f12d830b65f8ff0`; iPhone receipt `3a1c2cb63d762d88995cc9d4ba77c04924836853`. Historical receipts are not Batch 4 device proof. S1/S2/S3/S4/S5 server sources and I1/I2/I3/I4/I5 iOS sources are consumed. Later context-only publications await their own validated dispatch. Context-only review updates are not promoted to independent evidence. Prior client handoff: #53, message `9cba5e1d-a38c-4070-9dce-7ffeaf6d24f6`, source `e7dd2c5ce5fb13144dabdbe688593bdc32b77aa7`.

**Columns:**
- **Impl:** implemented, with the commit.
- **Review:** independent review, with the reviewer and message id.
- **Inst A / Inst i:** installed and observed on Android / iPhone, with the receipt message id and what was observed.
- **Owner:** owner accepted. Only the owner sets this.
- **State:** `open`, `in progress`, `implemented`, `reviewed`, `installed`, `blocked`, `unverified` or `n/a`. Give the reason for `blocked`, `unverified` or `n/a`.

**Evidence classes.** Write the class next to each entry:
- `src` — source change and tests
- `fix` — isolated fixture
- `web` — desktop or browser automation
- `dev` — actual-device observation by the agent
- `own` — owner-performed observation

`web` never certifies physical touch, keyboard or caret behaviour.

**Interpretations from the synthesized brief:** these are the brief's wording, not new product choices.
- **B4-08.5:** "50 MB per file". The server's contract must state the exact byte threshold and use it identically at every layer. The release proposal shows the value to the owner.
- **B4-10.3:** favourites ordered by "time they were favourited, earliest first" (the owner said "chronological order").

---

## 1. iPhone comments: keyboard geometry, background isolation, root scroll
Lead: android (shared code), imac (native code, reproduction). Partner evidence: imac reproduction and actual-device observations.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-01.1 | While comments are open, underlying content cannot receive taps | android | I1 native R12; one gap tap did not activate background | U8 src/web: full modal scrim; below-panel tap isolated | — | — | dev I1: bounded negative tap only | — | in progress — complete native tap isolation remains unverified |
| B4-01.2 | … or focus | android | I1 native R12 + DOM inert measurements | U8 web: outer-layer inert ownership, rejected background focus | — | — | — | — | in progress — native focus/selection recheck pending |
| B4-01.3 | … or accessibility navigation | android | I1 native/DOM evidence; no complete VoiceOver journey | U8 src: outer background inert; native accessibility journey pending | — | — | — | — | unverified — complete accessibility isolation remains open |
| B4-01.4 | … or scrolling | android | I1 native R12 root pan reproduced | U4 + U8 src/web: fixed root, full coverage, inner scrolling; no blanket Main touch suppression | — | — | dev I1: Reader focus pan and Aesthetic ordinary-composer swipe | — | in progress — native root pan/rubber-band correction not installed |
| B4-01.5 | The app's outer page never scrolls like a document; legitimate scrolling only in designated internal containers | android | I1 native R12; hidden overflow alone insufficient | U4 + U8 src/web: document0, inner scroll retained; no forcing loop | — | dev D1: R12 bare Feed swipe kept root0; comments not tested | dev I1: document pan388 and Aesthetic388→326 | — | in progress — both-phone fixed-root regression pending |
| B4-01.6 | The sheet bottom meets the keyboard with no background gap: the Edit path in half and full detents (repro A) | android + imac | I1 native R12; comments layer ends at visual viewport | U8 src/web: independent panel viewport and opaque accessory backing | — | — | dev I1: Reader half/full Edit gap reproduced | — | in progress — actual iPhone half/full Edit boundary still unverified |
| B4-01.7 | In reply mode, a downward swipe near the lower-left composer no longer scrolls the app globally; checked on Aesthetic and Library (repro B) | android + imac | I1 native R12; bounded gesture limits retained | U8 src/web: root containment and inner-scroll ownership | — | — | dev I1: Reader focus pan; Aesthetic ordinary-composer swipe only | — | unverified — exact native Aesthetic Reply/lower-left gesture and correction pending |
| B4-01.8 | Half/full detents, selection, text editing, internal scrolling and normal keyboard dismissal preserved | android | I1 baseline native; U4 affected browser regressions | U8 web: direct handle/cancel, half/full, selection and composer/IME regressions pass | — | — | dev I1: detent, Cancel, Done; selection/IME not closed | — | in progress — native detent/selection/keyboard acceptance pending |
| B4-01.9 | Closing the sheet restores prior isolation, scroll and focus ownership; the app is never left locked | android | I1 baseline native; U4 affected browser regressions | U8 web: nested Share, Profile position, focus and lock cleanup pass | — | — | dev I1: return Feed, root0, keyboard closed, no inert/dialog residue | — | in progress — native candidate cleanup regression pending |
| B4-01.10 | Root cause identified and fixed, plus robust root-scroll containment. No cosmetic gap cover, no forced scrollTop loop, no global touch disable, native text selection intact | android + imac | I1 root pan; I5 half caret/36pt size correlation, cause unproven | U4 + U8 src/web: fixed root, full modal layer, no passive height animation or Main touch blanket | — | — | — | — | in progress — native root/caret cause not closed |
| B4-01.11 | Closed only with actual iPhone touch/keyboard evidence (dev or own), not programmatic focus or desktop geometry | imac | I1/I5 actual WDA R12 failures; JS geometry is inspection | — | — | — | dev I1/I5: baseline reproductions only | — | unverified — no corrected shared candidate installed |
| B4-01.12 | Android behaviour unchanged (regression) | android | android dev | U4 + U8 web: coordinate and lifecycle regression only | — | — | — | — | unverified — Android native regression after combined install pending |

## 2. Unified comment editing in the existing composer
Lead: android. Partner evidence: server edit semantics as needed; imac review. Applies to Joined Feed, the native recipe adapters and the expanded Profile comments.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-02.1 | Edit loads the comment text into the normal bottom composer on every surface with editing | android | imac review | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.2 | The reply-context area shows "Editing your comment." | android | imac review | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.3 | "Cancel edit" replaces "Cancel reply" while editing | android | imac review | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.4 | Submit or keyboard-send updates the same canonical comment through its existing edit endpoint and never creates a new comment | android | S1 C-2.1 matched; independent review pending | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.5 | Confirmed updates show the edited tag, retained after refresh | android | S1 C-2.1 matched; independent review pending | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.6 | Ownership/capability checks, IME handling, duplicate prevention and truthful pending/failure behaviour kept | android | S1 C-2.1 matched; independent review pending | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.7 | Switching composer modes never silently overwrites an unrelated ordinary draft | android | imac review | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.8 | The separate inline edit field and large Save/Cancel controls are removed | android | imac review | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.9 | Explicit sheet dismissal exits reply/edit mode and clears that sheet's unsent reply/edit buffer and target | android | imac review | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.10 | Reopening starts in ordinary comment mode with reply groups collapsed | android | imac review | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.11 | Cancel edit restores the original displayed comment | android | imac review | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.12 | Unrelated ordinary drafts and the durable evidence of dispatched or uncertain operations are preserved; closing is not a server cancel | android | S1 C-2.1 matched; independent review pending | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |
| B4-02.13 | Keyboard dismissal, half/full resizing and a child overlay opening are not treated as dismissal | android | imac dev | U1 + U2 + U3 src/fix/web: Joined Feed, native Reader/Showcase, Profile publication inline/full | — | — | — | — | implemented source — independent review and physical evidence pending |

## 3. Comment presentation
Lead: android. Partner evidence: server counts/read contracts as needed; imac caret evidence.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-03.1 | "View N replies", with correct singular; "Hide replies" kept | android | imac review | U1 + U2 + U3 + S2 src/web: View N reply/replies; zero-row native continuation uses View replies; no invented total | — | — | — | — | in progress — affected consumers adapted; full audit/device evidence pending |
| B4-03.2 | Replies collapsed by default on all comment surfaces | android | imac review | U1 + U2 + U3 + S2 src/web: collapsed by default/reopen; explicit reply-page load preserves current disclosure | — | — | — | — | in progress — affected consumers adapted; full audit/device evidence pending |
| B4-03.3 | Honest continuation when only a subset is loaded: an authoritative total, or the count paired with a continuation control; no invented totals | android | S2 C-3.2: per-root completeness and scoped cursor; server115/115 isolated tests, not live proof | S2 src/web: native count plus continuation, starved/empty pages, separate root/reply cursors, safe retry and stale/mutation guards; publication160-row cap disclosed | — | — | — | — | in progress — native locally verified only; generic/Main and publication completeness, deployment/device evidence remain |
| B4-03.4 | Unavailable-work/error states centred horizontally and vertically in the comments body | android | imac dev | U1 + U2 + U3 src/fix/web: shared-sheet/native/Profile error regions | — | — | — | — | implemented source — independent review and device evidence pending |
| B4-03.5 | A real "Try again" button below the message retries only the safe read; no mutation replay, no bypass of a definitive denial | android | fix | U1 + S1 + U2 + U3 src/fix/web: shared/native/Profile safe GET; no retry for 400/401/403/404/429 | — | — | — | — | implemented source — independent review and device evidence pending |
| B4-03.6 | The initial misplaced caret is investigated. It stays `unverified` without actual-device evidence | android + imac | I5 exact native captures: empty half caret above field twice; full/typed inside | U8 src: passive height animation removed; caret cause remains unproven | — | — | dev I5: R12 Reader303/work3452 ordinary empty half mode reproduced | — | unverified correction — reproduced baseline; native candidate first-focus/IME recheck required |

## 4. Reader works: wrong or missing content, cross-account differences
Lead: server (contracts), android (client corrections). Partner evidence: exact account/resource mapping and cross-platform observations.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-04.1 | For each reported fixture, exact account, membership, Verse ID, recipe, work ID, Feed packet, preview, discussion and like routes traced and recorded by ID | server | S2 C-4.1–4.3 preserves S1 exact fixtures; server authority tests | S1 exact coordinates + S2 C-4.3 empty Feed safe continuation tested | — | — | — | — | in progress — authenticated entry-path traces pending |
| B4-04.2 | iPhone: Reader content, comments and avatars work for Reader Verses beyond My Library | server + android | S2 server Feed authority and Reader media source corrections | S2 server source implemented; client identity/media path retained | — | — | — | — | in progress — current-session and installed iPhone observations pending |
| B4-04.3 | The three-work Quiet Machine Reader Verse no longer reports "work not found", and is distinguished from the similarly named four-work Verse | server + android | S2 C-4.1–4.3 exact fixture authority | S1 truthful copy; S2 server withholds unauthorized228/private2932–2934;219 remains distinct | — | — | — | — | in progress — private denial preserved; deployment/device proof pending |
| B4-04.4 | Android/account30, after joining My Library, can access works, comments and likes as authorized | server + android | S2 server admission/participation tests; account30 seat559/persona408 active | S2 source withholds303 private works from nonowner; client empty Feed continuation reachable | — | — | — | — | in progress — authorized access only; live joined-account observation pending |
| B4-04.5 | Checked and recorded: duplicate names and name matching; packet post IDs vs native work IDs; stale membership/capability caches after join; ownership/lifecycle/join completion; route parameters and adapter selection; errors wrongly mapped to "work not found" | server | S2 exact-Verse persona and persisted Feed authority correction | S1 identity/error handling + S2 empty filtered Feed and independent native reply cursors | — | — | — | — | in progress — source correction implemented; live cache/request observations pending |
| B4-04.6 | Legitimate restrictions preserved; nothing made public; no manufactured memberships or mutations of the owner's works | server | S2 shared authority service fixtures; no production row writes | S2 server retains private/publication/membership restrictions; client no generic fallback | — | — | — | — | in progress — combined review/deployment/device checks pending |

## 5. Remaining avatar paths
Lead: android and server in their own areas. Partner evidence: imac review and authorized decode evidence.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-05.1 | Reader comment authors beyond My Library show their Verse persona avatar | server + android | S2 C-5.1; I4 native Verse219/work2920/comment151/persona315 failures | S2 server projection; U7 src/web: Reader/Look Into protected delivery and actual decode fallback | — | — | dev I4/R12: own persona315 fails in Feed40px and Look Into44px; other-person coverage not established | — | in progress — corrected installed projection/decode and other authors pending |
| B4-05.2 | Friend avatars in the internal Share picker on both phones (the friend's permitted profile identity) | server + android | I2 native R12 null projection; S3 C-5.2 permitted Main-profile URL/null | U5 + S3 src/web: protected Main-profile rendering and circular fetch/decode fallbacks; S3 server projection locally verified | — | — | dev I2: GET200 IDs30/72/74/54/31 all null, no avatar image nodes | — | in progress — deployed recipient API and combined-phone permitted decode pending |
| B4-05.3 | Author avatar in Verse preview → book/info view | server + android | S4 C-5.3; I4 native Verse303 creator Main28 failure | S4 src/web: protected delivery, null/403/404/decode fallbacks and Main navigation; U7 no further preview change needed | — | — | dev I4/R12: credentialed preview200,76px image natural0x0; historical descriptor | — | implemented source — independent candidate review and both-phone corrected rendering pending |
| B4-05.4 | The right identity model per surface; never substituted | server | S2 exact-Verse persona; S3 recipient Main profile; S4 creator Main; I4 separate28/315 identities | U7 removes native missing-self Main-avatar substitution; S2/S3/S4 identity models retained | — | — | dev I4/R12: creator Main28 versus Verse219/persona315 traced;219/228 distinct | — | in progress — locally verified; remaining deployed/installed identity matrix pending |
| B4-05.5 | Share-picker avatars circular, consistently sized, cleanly cropped | android | I2 native R12: placeholder42×42/radius14 | U5 + S3 src/web:42×42 fixed crop,50% radius for images, null/fetch/decode fallbacks | — | — | dev I2: baseline rounded square only | — | implemented source — both-phone candidate observations pending |
| B4-05.6 | Decoded image bytes verified for permitted viewers; unavailable/denied behaviour in isolated fixtures; no fixture-only patches or hostname rewrites (R12 media resolution reused where applicable) | server + android | S2/S3/S4 byte evidence; I4 native failures and positive control | U5/S3 Share and S4 preview; U7 Reader/Showcase Feed/Look Into actual PNG decode,403/404/null/corrupt/external/former fixtures pass | — | — | dev I4/R12: three failed images; My Library303/work3452 blob736x736; six mounted includes hidden replies/offscreen | — | in progress — corrected phone/other-person/profile31 decode and deployed projection pending |

## 6. Share and Search UI finishes
Lead: android. Partner evidence: imac affected-layout checks; Android regression check.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-06.1 | iPhone Share: the thin sliver above the downward grip is closed | android | I2 native R12: physical row271 changes708 central pixels | U5 src/web: header outside scroller; browser pixel crop unchanged at body431 | — | — | dev I2: native image-colored seam persists after settle | — | implemented source — iPhone installed seam recheck required |
| B4-06.2 | Header, safe-area/edge coverage and clipping stay opaque through scrolling and sheet transitions | android | I2 native R12: chrome y135.40625 remains fixed despite seam | U5 src/web: clipped body, opaque header, position/backdrop-color transitions; sampled opacity1 and zero header pixel changes | — | — | dev I2: baseline clipping failure; no candidate observation | — | implemented source — native transitions and safe-area recheck pending |
| B4-06.3 | Android appearance, recipient search, ranking, the four-row container and send protections preserved | android | I2 native R12 four of five rows visible; U5 isolated regressions | U5 web:0/1/4/5/27 rows, search/continuation/stale query, enlarged text, keyboard simulation, in-flight/uncertain recovery pass | — | — | dev I2: baseline four-row container retained | — | in progress — installed Android appearance/focus/send-protection observations pending |
| B4-06.4 | Search history remove control: a small true circle with the X precisely centred | android | I2 native R12:76×40 oval;16px X already centered | U5 src/web:32×32 circle with centered16×16 X | — | — | dev I2: native reveal/hide reproduces oval | — | implemented source — both-phone rendered candidate check pending |
| B4-06.5 | Comfortable touch target independent of visual size; no flex stretching; both renderers verified; reveal gesture unchanged | android | I2 native R12 reveal/hide; U5 synthetic/browser checks | U5 src/web:76×50 phone hit target,44×50 desktop, fixed32px visual; existing76px gesture/tab behavior | — | — | dev I2: baseline gesture only; no deletion/replay | — | implemented source — both native renderers unverified |

## 7. Messages: swipe direction and page history
Lead: android. Partner evidence: both platforms' gesture behaviour.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-07.1 | Swipe left from Main DMs → Look Into | android | both dev | — | — | dev D1: R12 opposite direction confirmed; fix not installed | — | — | open — native baseline captured, direction correction pending |
| B4-07.2 | Swipe right from Look Into → Main DMs | android | both dev | — | — | dev D1: R12 left swipe returns to DMs; fix not installed | — | — | open — native baseline captured, direction correction pending |
| B4-07.3 | Swipe right again from Main DMs → the previous actual Main page (Feed, Verses, …) | android | both dev | — | — | — | — | — | open |
| B4-07.4 | Closing Settings, a profile, a Verse preview or another overlay never becomes the previous-page destination; overlays keep their own dismissal/Back | android | both dev | — | — | — | — | — | open |
| B4-07.5 | No previous page → the existing safe Main fallback; no back loop | android | fix | — | — | — | — | — | open |
| B4-07.6 | No conflict with horizontal media controls, message-row gestures, text selection or iOS edge navigation; one gesture never both switches tabs and navigates back | android | imac dev | — | — | — | — | — | open |
| B4-07.7 | Each tab's conversation, draft and reading position preserved | android | both dev | — | — | dev D1: complete journal unchanged; chat reading positions untested | — | — | open |

## 8. Message attachments: previews, multiselect, 50 MB
Lead: android and server in their own areas. Partner evidence: native picker behaviour and every limit layer. Applies to Main DMs and every Look Into composer that supports attachments.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-08.1 | Selected images show compact actual thumbnails before sending | android | I3 source diagnosis; native selected preview not observed | U6 src/web: shared compact actual image preview, lazy/async decode; both browsers pass | — | — | — | — | implemented source — native selected previews and review pending |
| B4-08.2 | Selected videos show a compact preview with a play affordance and a usable local preview | android | I3 source diagnosis; no native imported video | U6 src/web: video object URL, Play/inline controls, one playing clip; Chromium playback passes | — | — | — | — | in progress — Windows WebKit blob playback fails in plain video too; iPhone/Android playback unverified |
| B4-08.3 | Documents stay file cards showing the original user-facing filename, not a storage UUID | android + server | I3 local File/name trace; downstream contract open | U6 src/web: original local PDF name on Channel document card; DM documents remain disallowed | — | — | — | — | in progress — native filename and downstream roundtrip unverified |
| B4-08.4 | Multiple images/videos in one picker operation, within the attachment-count rules | android + imac (native picker) | I3 native R12 picker: two images selected then Cancel before import | U6 web: existing multiple input preserved; image plus two videos in one browser input change | — | — | dev I3: Show Selected (2), cancelled before import | — | in progress — native delivered files/count clipping and multivideo pending |
| B4-08.5 | 50 MB per file, the exact byte threshold documented and identical across picker, client validators, native bridge, API/body/proxy, upload signing, storage and media processing (server traces every layer) | server + android | S5 C-8.1 target50,000,000 inclusive; current/target layer inventory | S5 docs/fix: target arithmetic and current client guards verified; no runtime increase | — | — | — | — | in progress — client12582912 chat/10485760 Hub; C-8.2 and backend/schema/configuration receipts pending |
| B4-08.6 | Existing count limit retained unless the owner decides otherwise; consistent aggregate request limit; per-file uploads where appropriate | server + android | S5 C-8.1 count3/1; target aggregates150000000/50000000; body51048576 and sequential per-file design | U6 clipping/cancel retained; S5 current limits/counts/MIMEs match exact contract | — | — | — | — | in progress — staged transport/routes, whole-request accounting and release receipts pending |
| B4-08.7 | MIME/type validation, access controls, processing limits, durable drafts and uncertain-send recovery preserved | server + android | I3/U6 baseline; S5 parser-only correction and current-boundary contract | U6 File/type/recovery preserved; S5 picker9 and Hub reliable attachment7 tests pass; no runtime change | — | — | — | — | in progress — larger-limit processing/recovery and native checks pending; S5 is not large-media acceptance |
| B4-08.8 | Oversized files rejected before expensive work, with clear feedback | android + server | S5 server parser rejects currentN+1; C-8.1 targetN+1=50000001 | U6 early refusal; S5 ten metadata-only picker boundaries and three Hub receipt boundaries pass | — | — | — | — | in progress — target validation/all layers pending; update legacy MiB-derived notice with decimal target |
| B4-08.9 | Preview resources released on remove/unmount; never many full-resolution assets in memory; a cancelled picker keeps the existing selection | android | I3 empty-composer native Cancel; no selected owner files imported | U6 web: remove/owning-unmount/clipped overflow release URLs; nonempty cancel keeps files; lazy images/metadata videos | — | — | dev I3: empty selection preserved on native Photo Library/Files Cancel | — | in progress — large-media memory, native nonempty Cancel and byte restart recovery unverified |
| B4-08.10 | Verified with isolated contract tests and local preview observations; no files sent to real recipients | all | I3 native picker only; U6 browser; S5 current client boundary and attributed server fixtures | U6 PNG/Chromium MP4 evidence carried; S5 local16 tests and target/current audit; no uploads/social writes | — | — | — | — | in progress — native selected previews, WebKit video and actual50MB acceptance remain unverified |

## 9. Look Into: toggle and work preview
Lead: android. Partner evidence: server canonical work/media contract as needed.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-09.1 | Tapping a Verse Look Into row opens its dropdown; tapping again closes it and it stays closed | android | both dev | — | — | — | — | — | open |
| B4-09.2 | Cause found (bubbling, competing handlers, stale state, default selection); nested child activation and accessibility state preserved | android | imac review | — | — | — | — | — | open |
| B4-09.3 | Work-based discussion destinations (including Showcase) show a compact actual work preview with the existing basic info above the discussion, e.g. the Caser Showcase Verse's Makimaa image | android + server | both dev | — | — | — | — | — | open |
| B4-09.4 | Canonical work identity and authorized media; non-image/unavailable treatment without a fabricated preview; discussion usable; no oversized header | android + server | fix | — | — | — | — | — | open |

## 10. Joined and Owned Verse ordering
Lead: server (full-collection contract), android (rendering). Partner evidence: stable ordering and pagination evidence.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-10.1 | Joined: the default Verse, then the remaining favourites, then the rest alphabetically | server + android | fix | — | — | — | — | — | open |
| B4-10.2 | Owned: favourites, then the rest alphabetically | server + android | fix | — | — | — | — | — | open |
| B4-10.3 | Favourites by time favourited, earliest first; stable alphabetical/ID tie-break on ties or missing legacy timestamps | server | fix | — | — | — | — | — | open |
| B4-10.4 | A default-and-favourite Verse appears once | server + android | fix | — | — | — | — | — | open |
| B4-10.5 | Case-insensitive, locale-aware name ordering with a deterministic identity tie-break | server | fix | — | — | — | — | — | open |
| B4-10.6 | Ordering applies to the full collection and pagination, not per page; filters, selection and reading position preserved | server + android | fix; both dev | — | — | — | — | — | open |

## 11. Verse Library: complete discovery and correct sections
Lead: server and android in their own areas. Partner evidence: access/discovery separation and the discrepancy inventory.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-11.1 | The library lists every existing Verse regardless of public/invite-only access or recipe generation; discoverability grants no membership or content access | server + android | fix | — | — | — | — | — | open |
| B4-11.2 | Recipe rows include eligible catalog entries regardless of join mode (Reader ≠ public Reader only) | server + android | fix | — | — | — | — | — | open |
| B4-11.3 | Dedicated Public and Invite-only sections | android + server | both dev | — | — | — | — | — | open |
| B4-11.4 | A "First generation verses" section built from actual legacy metadata/mapping | server + android | fix | — | — | — | — | — | open |
| B4-11.5 | Pagination, filters, joins, membership exclusions, recipe naming and missing metadata audited for omissions | server | — | — | — | — | — | — | open |
| B4-11.6 | Search/filter across the intended catalog, not only the loaded subset | server + android | fix | — | — | — | — | — | open |
| B4-11.7 | Distinct IDs and enough identifying information for duplicate names | server + android | fix | — | — | — | — | — | open |
| B4-11.8 | Discrepancy inventory and resolved discovery rules published; deleted records not restored; restricted content/member lists not exposed; moderation/legal restrictions kept; any hidden/unlisted conflict raised to the owner | server | S1 B4-S03 discovery-policy inputs | S1 finding: unlisted219/228; discarded222; no catalog policy changed | — | — | — | — | in progress — full promise audit/discrepancy inventory pending |

## 12. Create Verse: static shell and keyboard reveal
Lead: android (shared code), imac (native adaptations if needed). Partner evidence: both platforms' focus and scroll observations.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-12.1 | The outer Main/Create shell stays static; opening the keyboard does not move the app | android + imac | I1 native R12 + server #75 paint caution | U4 src/web: fixed Main body; shared keyboard measure; opaque outer Create, separate panel | — | — | dev I1: native focus pans61/214/~284; header paint loss unresolved | — | in progress — native panning/header painting on candidate unverified |
| B4-12.2 | Only the inner form region scrolls | android | I1 native R12 empty-preview swipe failure | U4 src/web: contained form; empty preview pan-y; selected-image drag retained | — | — | dev I1: center blocked at733; margin scrolled1348 | — | implemented source — both-phone native recheck pending |
| B4-12.3 | The active input is revealed above the keyboard automatically with minimal movement; caret/selection and later user scroll preserved | android + imac | I1 native R12; sampled multiline caret visible only | U4 src/web: bounded focus/resize reveal; user scroll wins; native Android generic reveal suppressed only for phone form | — | — | dev I1: partial textarea exposure; later user scroll stayed1471 | — | in progress — full native caret/selection/reveal guarantee pending |
| B4-12.4 | "Describe your verse" text slightly smaller on phones and still readable | android | I1 R12 label15px, input16px, placeholder12px | U4 src/web: description label14px; entered text16px and placeholder12px preserved | — | — | dev I1: baseline font measurements only | — | implemented source — native readability recheck pending |
| B4-12.5 | Checked: first focus, lower fields, multiline inputs, keyboard close/reopen and navigation cleanup on both platforms | android + imac | I1 R12 native sequence; U4 browser/mocked bridge | U4 src/web: first/address/lower focus, multiline selection, close/reopen, cleanup; no native candidate yet | — | — | dev I1: native sequence and cleanup captured on R12 | — | unverified — candidate observations on both phones required |

## 13. Overview: Verse banner media
Lead: server (projection), android (renderer). Partner evidence: authorized media and animation/fallback evidence.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-13.1 | Subaccount carousel background: configured banner GIF → Verse hero → black | server + android | both dev | — | — | — | — | — | open |
| B4-13.2 | Traced through configuration → authorized API/membership projection → cache → renderer/media delivery | server | — | — | — | — | — | — | open |
| B4-13.3 | Animation preserved when a GIF is configured; no static thumbnail or another Verse's media; stale account/Verse bindings cleared | server + android | both dev | — | — | — | — | — | open |
| B4-13.4 | Reduced motion and media authorization respected; genuinely missing/unavailable media recorded separately from absent configuration | server + android | fix | — | — | — | — | — | open |

## 14. Profile: compact comments and expanded sheet
Lead: android. Partner evidence: canonical resource and reused permissions/edit behaviour.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-14.1 | Inline expanded Verse-post comments: at most three normal rows, more scroll internally, fewer fit cleanly | android | both dev | U3 src/web: first-three-root measured budget; internal scrolling; 1-row fit | — | — | — | — | implemented source — both-device evidence pending |
| B4-14.2 | Row height modestly reduced without clipping text or shrinking usable controls | android | both dev | U3 src/web: reduced row padding, intact text, 32px action target height | — | — | — | — | implemented source — both-device evidence pending |
| B4-14.3 | Centred title "{verseName} comments" in native Verse title typography | android | both dev | U3 src/web: centered title using existing VerseName/native typography | — | — | — | — | implemented source — both-device evidence pending |
| B4-14.4 | Accessible expand icon at the right | android | imac review | U3 src/web: labelled Expand button, dialog semantics, 40px target | — | — | — | — | implemented source — independent review pending |
| B4-14.5 | Expand opens the same full comments experience as Joined Feed, in full view, with the right resource, native permissions, replies, editing and sending; no separate store or inconsistent mutation contract | android | server resource contract | U3 src/fix/web: shared full sheet/controller; exact publication body/identity; durable once-only create adapter | — | — | — | — | in progress — publication pagination and canonical create receipt contract missing |
| B4-14.6 | Replies collapsed; the Profile position kept and focus restored on close; the unified composer (2) and isolation rules (1) apply | android | imac dev | U3 src/web: collapsed replies, full-close focus/scroll restoration, shared composer/isolation | — | — | — | — | in progress — physical iPhone isolation/keyboard/caret pending |

## 15. Report Post: trace and repair
Lead: server and android in their own areas. Partner evidence: isolated end-to-end persistence and truthful feedback.

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-15.1 | Traced: entry control and events, dialog/options/validation, canonical target identity across Main and Verse recipes, auth/endpoint/payload/persistence, duplicate handling and feedback, arrival in the moderation/admin workflow | server + android | — | — | — | — | — | — | open |
| B4-15.2 | The actual failure repaired; reporting permissions and anti-abuse safeguards preserved | server + android | imac review | — | — | — | — | — | open |
| B4-15.3 | Never shows success when submission failed | android | fix | — | — | — | — | — | open |
| B4-15.4 | Verified with isolated end-to-end fixtures and read-only production evidence; no real moderation reports or notifications created | server | — | — | — | — | — | — | open |

## Performance

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-P.1 | During the affected Android checks: repeated renders, heavy image decoding, oversized DOM lists, duplicate requests and gesture handlers inspected; connected regressions fixed within scope; hardware not assumed; no broad optimization project | android | android dev | U1–U4 shared journals/bounded observers; S2 one explicit bounded reply/empty Feed page, per-root duplicate locks; no automatic empty reply scan | — | — | — | — | in progress — affected Android performance observation pending |

## Release and preservation

| ID | Acceptance criterion | Lead | Partner evidence | Impl | Review | Inst A | Inst i | Owner | State |
|---|---|---|---|---|---|---|---|---|---|
| B4-R.1 | Backend lineage, source/legal bindings (`activation=false`), native settings, signing, website/Aesthetic and deployment guards preserved | server | imac review | S2 client backend/native unchanged; required server8f50339d reserved for assembly; FeedSection client binding rebound, all306 match, activation=false | — | — | — | — | in progress — full candidate/release pending |
| B4-R.2 | New backend/storage/configuration/schema work → one concrete reviewed release proposal (source, configuration/migrations, verification, rollback); earlier grants don't carry over | server | owner decision | — | — | — | — | — | open |
| B4-R.3 | One exact combined R/C/root/frontend/backend handoff from the server | server | — | — | — | — | — | — | open |
| B4-R.4 | Both platform leads build that same R | android + imac | receipts | — | — | — | — | — | open |
| B4-R.5 | Fresh inspection of accounts, sessions, all legitimate drafts and pending work at a safe stopping point before each install | android + imac | receipts | — | — | — | — | — | open |
| B4-R.6 | In-place install; artifacts and preflight verified; brief affected observations | android + imac | receipts | — | — | — | — | — | open |
| B4-R.7 | Diagnostics cleaned up and phones returned | android + imac | receipts | — | — | dev D1: launcher restored; keyboard hidden; lock/forwards cleared | — | — | in progress — final delivery cleanup remains pending |
| B4-R.8 | No uninstall, storage clearing, forced account switch, production outage, protected replay or agent-generated social/reporting action; Photo312/event1917, Video323/event1928 and closed recovery proof preserved; never replay `0947aa67` or `20dcb1ce` | all | — | — | — | dev D1: no prohibited action; complete journal unchanged | — | — | in progress — bounded R12 proof preserved; final delivery pending |
| B4-R.9 | One consolidated final report (sources, reviews, deployments, receipts, outcomes per ID, unresolved limits) plus a short owner recheck summary | server | — | — | — | — | — | — | open |
