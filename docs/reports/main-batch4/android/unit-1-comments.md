# MAIN-B4 U1 — Joined Feed comment composer checkpoint

This checkpoint implements the Joined Feed portion of sections 2 and 3 for generic/Aesthetic, Reader and Showcase comments. It is a **partial client implementation**, not a complete client candidate, independent review, installation or owner acceptance. Expanded Profile comments (14) and the standalone native recipe composers remain the next comment unit.

Implementation commit: [`07e6c64371d9bc271134e0804aa1c1760714ad28`](https://github.com/iamnaym0ri/rora/commit/07e6c64371d9bc271134e0804aa1c1760714ad28). The following checkpoint commit adds source pins, the live ledger and the Android index; it has the same runtime source.

## Baseline and authority

Kickoff: owner message `1890666d-29ec-440d-ad09-f051fcb64411` (#42), task `android-start`, execution `android-mvan4mdh-hksfr`. The managed clone was clean on `android/main-batch4`; only this clone was edited. `git fetch origin` succeeded before editing. R12 `8de78a8b100e91055ed02401c9864bdb53af21c2` and its reviewed C ancestry match the accepted baseline:

- Root tree `617da20b62e52fe179324703d13dc4a852dd1aad`.
- Frontend tree `21ff1fa264ff690d8ca5dbef0718e01e0a9a778f`.
- Backend tree `42a5b36b0708e8428afd36fa468943a7db7401fe`.

Read the operative `server-candidate.json`, `server-candidate-control.json`, `coordinator-device-handoff.json` and R12 handoff at `a85ec0effb3f2ff05771f36682f68afce669bc63`; Android ledger/receipt at `69b976adf2b606b79376ca0a9f12d830b65f8ff0`; iPhone receipt at `3a1c2cb63d762d88995cc9d4ba77c04924836853`. Both platform receipts describe R12 in place. The server control predates the iPhone receipt; its reconciliation belongs to server. Historical account/draft counts are not fresh installation evidence.

The read-only relay checkout remains at `6df2162`; the required preparation commit `3ec3a784751ceb72739cfed574edf12a6d53dfbd` is present. The ledger was seeded from that exact Git object. The injection template, baseline, workflow and README have no diff between those two preparation commits. No relay checkout was modified. No Batch 4 peer source has yet been consumed; only the validated kickoff starts this unit.

## Implemented in the shared sheet

- `MainCommentsSheet.jsx` owns edit mode and uses its existing bottom textarea, reply-context area, “Editing your comment.” and “Cancel edit.” Canonical text stays visible until the existing PATCH endpoint confirms the same ID/text and authoritative edited metadata. Send/Enter in edit mode cannot fall through to create. The existing 2000-character edit limit, management capability checks, IME guard, single-flight guard and recovery journal remain in place.
- Ordinary drafts keep their existing durable slot. Reply text now lives with its target in the existing reply entry. R12's combined text/target pair is separated on opening without adding a journal slot or changing another draft. Edits remain a working buffer until dispatched; uncertain edit/delete intent retains the existing durable mutation representation.
- Explicit dismissal clears reply/edit working state and disclosure state. Keyboard blur, resizing and a child overlay do not reset it. Closing does not stop, alter or clear an already-dispatched creation action or uncertain mutation. Reopening starts in ordinary mode; unresolved changes have a separate status/read control. Selecting Edit again can inspect the original uncertain text, with resubmission blocked until canonical reconciliation.
- Reader and Showcase row renderers accept sheet-owned edit initiation while preserving their standalone consumers for the next unit. Their persona, typography and endpoint adapters are unchanged. The shared sheet no longer mounts row-local edit textareas.
- Shared reply wording is “View 1 reply” / “View N replies.” Unknown totals are explicitly limited to replies in the current view; existing root-page continuation remains available. Disclosures reset on actual close/reopen and retain their state through detent changes.
- Empty-body read errors are centred in the available body. Recoverable failures get a 44px “Try again” button below the message, retrying the failed read/cursor. Definitive 401/403/404 responses do not expose that retry button. Mutation failures remain separate from read failures; read retry cannot submit a mutation.
- Connected performance/preservation check: composer typing adds no new polling or read effects. Reply storage reuses its existing slot; empty sheet dismissals do not add reply entries. This avoids extra journal-slot pressure. Broad Android sluggishness remains open for affected-device checks.

## Verification and evidence

The fixture uses the real components through a dedicated local Vite server on `127.0.0.1:4194`, an empty environment directory, an isolated axios adapter and a browser rule blocking every other origin. No production API, phone, real recipient or social mutation was used.

- Focused ESLint: four changed JSX files pass.
- `node --test src/main/feed/feedBatch.test.mjs src/main/feed/commentDelivery.test.mjs`: 10/10 pass, including exact native identity, receipt matching, IME and stopped-operation preservation.
- Chromium CLI: [composer journey](comments-composer.chromium.txt), [response/error boundaries](comments-boundaries.chromium.txt), [R12 migration and child overlay](comments-legacy.chromium.txt).
- Desktop WebKit: [final journeys](comments-final.webkit.json). This is browser evidence, not installed WKWebView or physical touch/keyboard proof.
- [Integrity receipt](unit-1-integrity.json): baseline ancestry/trees, changed-source SHA256s, all 306 legal bindings matched, `activationAllowed=false`, backend and native trees unchanged. No binding updates were necessary for this unit's paths. The general legal **activation** readiness command still reports unresolved release prerequisites/selections/evidence; that is distinct from passing source integrity and was not changed.

Journeys cover all three sheet renderers, one textarea, canonical PATCH instead of POST, edited tag after read, IME suppression, ordinary-draft preservation, cancel and explicit dismissal, collapsed replies on reopen, detent preservation, uncertain edits across browser reload, no automatic replay, canonical read reconciliation, duplicate prevention, newer text during an in-flight edit, truthful 403 refusal, exact dispatched reply payload/ID preservation across close, late acknowledgment, safe 503 read retry and denial handling. The settled empty-state error group has 0px horizontal offset and 6px vertical offset from the body centre (the body's 12px top padding); retry height is 44px on both engines.

Audit mismatches retained honestly: the first synthetic Enter came inside the intentional 40ms post-IME guard; the fixture now retires composition before ordinary Enter. One error-geometry attempt reused a resource with existing readable rows, so it correctly rendered an inline error; the empty-state check now uses a fresh resource. The legacy fixture initially used an incorrect Share selector and then a non-specific journal lookup in the persistent Chromium context; both were corrected without product changes. [Pre-final WebKit result](comments-pre-final.webkit.json) retains the selector failure. Windows Playwright CLI WebKit startup stalled; only this task's named startup processes were stopped, and the installed matching WebKit library ran the same probes. No shared daemon/session was restarted.

## Still open

- Finish the comment cluster: standalone Reader/Showcase composers, other supported editing consumers, and Profile's compact/expanded shared-sheet entry (section 14). The current renderer compatibility branch deliberately keeps those standalone consumers working until their composer adaptation is complete.
- B4-03.3: R12 has no authoritative per-parent total/continuation contract; native responses can cap replies across roots. Current-view wording and root continuation do not close that missing capability. Request a concrete contract when this becomes the remaining dependency; continue independent work first.
- B4-01 and B4-03.6: physical iPhone keyboard geometry, root scroll, background isolation and initial native caret remain unverified. Moving editing into the composer and using `preventScroll` is not proof of a physical fix. Await the iMac's validated reproduction/native source.
- Sections 4–13 and 15, full performance investigation, independent reviews, combined assembly, production dependency gate, both installations and owner acceptance remain open. No production, environment, migration, signing, native or protected-recovery change occurred.

The [live ledger](../ledger.md) separates implementation, independent review, Android/iPhone observations and owner acceptance. The [index](../index.md) records the next checkpoint.

Cleanup: the named Chromium browser closed; the task-owned Vite server and stalled WebKit CLI startup processes stopped. No matching task process remains. CLI diagnostics moved into the ignored `rora-frontend/output/playwright/main-batch4-comments/cli-artifacts` directory inside this managed clone. No phone was opened, built or installed. No other checkout or interactive session was modified.
