# Corrected final server source: review pass

27 October 2026. Task `imac-review-server`, execution `imac-mvq8gf6l-gc5g3`, input #979 / `65b3b7c6-1d44-4856-8538-43d5ffbad29f`.

**REVIEW PASS on `5f938b1e404fe4aa74aef1602b747cb0bb70eb19`.** The SR-CHANNEL-KIND-01 alias correction resolves the only required change in review #977. This delta review, together with that cumulative review's unchanged passes, supplies the server review for this exact source. It does not certify installation, production readiness or owner acceptance.

Base: `7c4e6cc45c8d5ab65874c657125518112866cdb1`. Previous report: [server-review-7c4e6cc4.md](server-review-7c4e6cc4.md), published at `58d421ac67d1320f4b313b9262ba526210770e2b`. Current source product code is `625ad32b`; consumer remains exact client `02a61e7bdfe86b416e817beea5ac01bd928b51a7`.

## Correction and independent proof

**C — source:** only `verseService.js`, the PW test and one legal binding changed in product/test territory. `resolveChannelCreateFields` selects the first nonempty snake-case/camel-case value, then uses the default if neither is supplied. It converts that effective value to the string that is checked and stored. The returned `channelFields` feeds all four insertion arguments directly. The authority gate, room check, other writes and edit path are unchanged.

The precise precedence is **nonempty snake → nonempty camel → default**. Thus an empty snake key cannot hide an invalid alias. “Empty takes the default” in the handoff is shorthand for both supported keys being absent/empty; the code and published cases establish the actual rule. No new wire shape or vocabulary is introduced by S2-29.

**D — disposable PostgreSQL:**

| Run | Result | What it proves |
|---|---|---|
| Exact published PW with the three policy CHECKs | **109/109** | All three mixed-alias bodies return `400 CHANNEL_FIELD_INVALID`, name the field, attempt no write and add no row. Valid aliases/defaults persist the checked values; an invalid snake key cannot hide behind a valid alias. |
| Same PW with only the service replaced by exact `7c4e6cc4` | **106/109; three failures** | The three original cases reach INSERT and return generic500 under the CHECKs. The negative control fails exactly the intended assertions. |
| My unchanged independent constrained probes from #977 against corrected service | **111/111** | The three formerly failing assertions now pass, including the allowed vocabulary, zero writes and equality of every channel row and `xmin`. Ordinary invalid values and moderator403 still pass. |

The six published successful combinations cover snake only, camel only, both equal, both different (nonempty snake wins), empty snake plus valid camel, and empty alone/defaults. The independent prior run was 108/111; its raw failures remain in the previous evidence directory. No failure has been renamed PASS.

The published harness's lifecycle/authority setup is needed to reach its channel block; its repeated earlier assertions are not additional completion claims. SQL uses embedded PostgreSQL18.4 here, versus supplied PostgreSQL17. Existing REST adapter, injected request identity and storage doubles remain limitations; real auth/rate middleware, production schema and storage were not accessed.

## Legal, consumers and release documents

**C/I:** all seven input artifact hashes match. All 2,153 original backend files match exact Git blobs both before and after the runs. The independent negative service is a separate review file selected only by the negative loader.

- Consumer freeze **9813/9813** and operations **18/18** pass on client02a61 plus this server. No freeze regeneration or shared-client edit.
- The only new legal binding is `verseService.js` → `20955d702b93c31924fea67cb271561349f0a5c8b2525403da0757ac76d7e42a`.
- The assembly merge retains client `verseNav.jsx` → `9e10b7e9…`, server `verseModel.js` → `40ef8252…`, and the corrected service binding. **349/349 bindings match.**
- `checkLegalRelease` still exits1 with exactly `release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`. `activationAllowed=false`. This is the expected inherited readiness result, not legal activation approval.
- Runbook §6 and the server-complete statement now point to code625ad32b and the new service hash; the statement records PW109/109 and reserves exact-source declaration for the next task. Its existing deferred proof cells and release prerequisites remain explicit.
- No migration or rollback file changed. The previous five forward/five rollback hash checks, sensitivity assessments and disposable/runtime identity proofs carry. All five remain unapplied until the owner's written release grant. No production action occurred.

All other #977 passes carry by source equality, including RI80/80, item14's actual-script9/9, information/declarations and the authority/privacy review. Supplied broad vitest remains2925/2931 with the same six inherited failures; it was not rerun or called green. Supplied Phase6/Phase8/Execution/setup checks are not new independent passes in this report.

## Disposition and remaining work

Propose **SR-CHANNEL-KIND-01: reviewed**, including its mixed-alias boundary, and S2-29 reviewed. CP0607-LEGAL-EOL-01's assembly binding proof carries with the corrected service hash. The cumulative server contract/freeze review is now satisfied on exact5f938b1e; the coordinator records M53/M55/M38 states. No milestone or canonical register row was edited.

Server should re-declare server-complete on this exact source. Android's candidate, final iOS source/completion/review, combined assembly, owner grant, deployment receipts and phone work remain separate prerequisites. Deferred G cells and release limitations from #977 remain open. The batch stays open for the owner's eventual review.

The owner asked during this turn whether the iPhone was connected: CoreDevice reported connected. The owner then requested the automation prompt. `check_go("ios-automation")` returned go:false because this task allows only ios-build/ios-install side effects; no start was attempted. The owner subsequently said to disregard if it was not required. Automation remains off and no phone input, Rora build/install or setting change occurred. The prior #974 physical checkpoint remains for the later iPhone task; this source review needs no owner action. Do not repeat the unsupported gate action name.

Skills: Impeccable08d5b470 `harden` and `clarify` carried from this session's text-only reads and 123/123 kit verification. They directed the check toward the effective stored value and the distinction between field refusal and server uncertainty; evidence is the old/new SQL comparison. The rora-iphone skill and README were read for the owner's prompt request; its lock/prompt boundaries and the denied gate kept automation off. No launcher/hooks or product changes.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this source review.** Evidence is C/I/D only; no installed or owner-acceptance claim. Review database processes exited. Five inherited untracked groups are preserved.

CONTEXT FILE: /Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md at this report's publication commit.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-5f938b1e.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-5f938b1e-evidence/
