# Server client-contract review: android 3eef61b3 (delta from 7f1d6b11)

PLATFORM-SWEEP revision 3, task `server-review-client`, execution `server-mvvmngot-kxu2x` (attempt a3; a2 ended on the usage limit with no side effects). Input #1413 (`d92ced49-a535-4e8e-99e9-c582d899b751`), client-source `3eef61b3212a2a24bbebf739abd1d13b20a643ce` on `android/platform-sweep`. Last client-contract pass: #1362 on `7f1d6b11` (§43 of `phase3-round2.md`). Criteria: OWASP ASVS 5.0.0 L2, MASVS v2.1, contract `parent-link-2026-10-30.5`, minor-mode `.1`, the owner's rule "promise only what the code does".

**Verdict: CHANGES-REQUIRED, narrow (2 client items: R3C-1, R3C-2).** Every other facet of this delta passes and carries. The next review covers only the diff that fixes R3C-1 and R3C-2, plus anything else android changes.

## 1. What was reviewed

- **Server trees:** `backend-logic`, `shared`, `rora-admin-portal`, `infra` and `embed-worker` at `3eef61b3` are byte-identical to my server-source `1bc24f8a` (tree ids equal). No server bytes were reviewed here; #1405 stays the server's open item.
- **Client delta:** 57 files under `rora-frontend` (40 source/test files, 17 fixtures). No change to `package.json`, `package-lock.json` (sha256 `2105a67b…37be631e`, as android states), `rora-frontend/android` or `rora-frontend/ios`.
- **Surfaces:** the 904 parent-link lifecycle, controls, time use and data tools (`src/main/settings/parent*`, `src/platform/parentTime*`, `ParentTimeRuntime.jsx`, `parentDataExport.js`); the 014/904 setting restrictions and stale-save recovery in Main and Verse settings (`settingRestrictions.js`, `settingsRefresh.js`, `useMainSettings.js`, `useVerseRootSettings.js`, the two settings pages); the notice bus (`parentLinkChanges.js`, `useMainInbox.js`, `MainShell.jsx`); and one registry copy line.

## 2. Passing facets (carried)

Each was checked against the server source at `1bc24f8a` (the files named), not against the contract text alone.

| Facet | Result | Server proof read |
|---|---|---|
| Lifecycle writes (invite, cancel, accept, decline, end) | Pass. Durable saved request before dispatch; `Idempotency-Key` = saved id; refusals are mapped only by exact (status, code); anything else (503, timeout, unmapped codes such as `403 account_restricted`) goes to the operation status first; a 404 offers a same-key retry only when the fresh snapshot still allows the action; no blind resend; no new id on recovery. | `parentLinkService.js` `fail()` codes, `recorded()`, `settle()`, `readOperation()` |
| Controls (parent) | Pass. The snapshot requires the exact 11 control paths the server defines (`parentControlsService.js:31-44`); the write receipt requires `operationId` and revision+1; the status receipt checks the committed row (revision, `settings_locks`, `daily_limit_minutes`, link, teen); a 404 offers a same-key retry of the exact body; a stale revision keeps the draft. | `writeControls()` (`:158-188`), `parent_link_controls_v1` |
| Data review and download | Pass. Download calls `/data/download`, so the audit records `data_downloaded` (the teen sees the truthful kind); the category and field shapes match `reviewData()`; values render as React text (no HTML sink); nothing is persisted; the web export is a Blob URL revoked after the click; the native export is a cache file removed after the share sheet closes or on abort. | `reviewData()`, `dataDownloadHandler()` |
| Data deletion: refusal and receipts | Pass. `409 data_deletion_unavailable` is a definite refusal (nothing deleted, generic copy, no replay); the receipt requires `operationId`, sorted scopes and `notDeleted`; the status lookup accepts the kind the server actually answers (`data_deleted`). (The 404 path is R3C-1.) | `deleteData()` (`:292-313`) |
| Events | Pass. Opaque cursor passed back unchanged; repeated cursors refused; only scope/path codes rendered (`/^[a-zA-Z_. ]{1,80}$/`), never arbitrary detail values. | `readEvents()` (#238 keyset) |
| Time limit | Pass. The 423 is honoured only on a tagged app-API request of the current account and generation; the heartbeat `reached` check equals `limitStatus()` exactly (`used >= limit*60`); a failed sample is never queued or treated as zero; client exits are UI only and the server owns API exemptions. (503 handling: R3C-3, optional.) | `parentTimeLimit.js` `limitStatus()`, `heartbeat()` |
| Settings restrictions and stale saves | Pass. Restrictions are presentation only; the server still refuses with `409 setting_locked_by_parent {key, lockedTo}` / `setting_limited_by_minor_mode {key, allowed}`; `settings_changed_reload` (Main) and the Verse message (`verseRootSettingsService.js:249`) trigger a re-read and stop later section writes; edits are kept where still permitted. | `settingsService.js:504-510, :567`, `parentLockReads.js:45`, `minorModeRules.js:107` |
| Notice bus | Pass. Only `platform_notice` rows with kind `parent_link_*`, a UUID link id and a nav target id equal to that link id are accepted; they only invalidate caches (never grant a link, settings or a cleared limit); fenced by account and session generation. | — |
| Storage and secrets | Pass. Recovery rows hold identifiers, scopes, the controls patch and the invited username only. No teen data, token, URL or credential is stored. A `mutation` row has no TTL (relevant to R3C-1). No new `dangerouslySetInnerHTML`, `innerHTML`, `window.open`, `location.*`, `localStorage` or `postMessage` in the delta. | `recoveryStore.js` |
| Copy that states server behaviour | Pass, except R3C-2. Parent-link eligibility ("birthday and available store age information … does not check identity documents"), loosened values restored at link end, purchases not offered, unknown time is not zero. | contract `.5` `controls`, `timeUse`, `data` |
| Legal bindings and guards | Pass. `checkLegalRelease` on an archive of `3eef61b3` shows only the 4 inherited readiness issues (no binding mismatch); `activationAllowed=false`; all three `vercel.json` files have `git.deploymentEnabled=false`. Android's eight cumulative hashes are fulfilled and no new binding refresh is requested. | `shared/legal/release.json` |
| Tests | Pass. Focused client tests on the exact archive: `parentData`, `parentControls`, `parentLink`, `parentLinkChanges`, `settingRestrictions` and `parentDataExport` 69/69, plus `parentTime` 14/14 (the first run lacked `axios` in the archive; it passed with the existing `rora-frontend/node_modules` linked; no install). | — |

## 3. Findings

### R3C-1: a deletion whose request never committed can't be settled on that device (PS-AGE-API-904; P2; android) **REQUIRED**

- **Evidence (fixture):** `evidence/r3-client-3eef61b3/data-delete-404.repro.mjs` runs the real `parentDataController.js` and `parentLinkController.js` of `3eef61b3` against a fake API. Output: `data-delete-404.repro.txt`.
  - The POST fails in transport.
  - The status read answers `404 parent_link_operation_not_found`.
  - The request stays pending. Three more "Check deletion status" presses give the same 404, and still only one POST was ever sent.
  - The controller has no retry state and no discard.
  - `submit('end')` for the same link is refused: "A parent request is still unconfirmed".
- **Effect:** the saved row is a `mutation` row with no TTL. Until sign-out, this parent can't end the link or save controls for that link on that device. The lifecycle and controls controllers both offer a same-key retry after a 404; the data controller offers nothing.
- **Contract:** `operations.lostAnswer` / `atomicity`: after a 404, a retry with the SAME Idempotency-Key and the exact same body is the defined continuation. A same-key retry can't erase twice: the server answers the recorded result, or applies once, or refuses (`parent_link_not_active`, `data_deletion_unavailable`).
- **Fix:**
  - After a fresh status read answers 404 for a saved deletion, offer "Retry original deletion" with the saved id and exact body, preceded by that status read, as `parentControlsController.retry()` does.
  - Settle on the answer: a receipt means settle; `409 data_deletion_unavailable`, `409 parent_link_not_active` or `404 parent_link_not_found` clear the request with truthful copy; anything else stays pending.
  - Never generate a new id. The "not confirmed" copy can stay until a receipt arrives (see S-2: a request still in transit can commit after a 404).

### R3C-2: the "Who Can Message You" description promises more than the server enforces (PS-SAFE-API-014, consistency with PS-LEGAL-API-041; P2; android; Main settings copy) **REQUIRED**

- **Change:** commit `205fe738` changed `settingsRegistry.js` `privacy.directMessagePolicy.description` from "Who can start a new conversation with you. People you already talk to are unaffected." to "Who can send you direct messages."
- **What the server does (source, `1bc24f8a`):**
  - Rora Main checks `checkDirectMessagePolicy` only when a thread is created (`messagingService.js:709`, `:889`). A send in an existing Main thread is checked only by `checkMinorDirectThread` (`:937`), which restricts only a minor-mode recipient (friends only) and is not this setting.
  - Verse 1:1 persona DMs re-check this setting on create and on every send (`verseService.js:8959`, `:9161`).
  - So an adult who picks "Nobody" still receives messages in existing Main conversations. The new copy promises that they won't.
- **Fix:** copy that states what the code does. For example: "Who can start a new conversation with you. People you already talk to in Rora Main can keep messaging you; on accounts under 18, only friends can." Android picks the exact words within these facts. Note that the old copy was also imprecise: Verse 1:1 DMs and minor accounts ARE affected. But it erred toward under-promising, so it doesn't need to be restored verbatim.
- **MAIN UI:** Main settings copy, inside the 014 standing yes.

### R3C-3: `503 parent_time_limit_unavailable` is not shown as the time screen's retry state (PS-AGE-API-904; P3; android; optional, not blocking)

- **What happens:** `parentTime.js` reacts only to the 423. A teen whose limit can't be established gets each feature's own generic error. That's truthful, and the server fails closed.
- **Contract:** `changedIn4` suggests showing the time screen's retry state instead.
- **Disposition:** fold it in if convenient. If not, the server softens that line to optional guidance in its next contract edit (S-1), with no client change needed.

### Server-owned follow-ups (mine; no android change)

- **S-1 (PS-AGE-API-904, contract truth).** `operations` says the status `kind` is `controls | data_delete` and `result` is "the original answer body". For those two kinds the implementation answers `kind: controls_changed | data_deleted`, and for controls `result.controls` is the raw `parent_link_controls` row (`link_id, teen_user_id, revision, settings_locks, daily_limit_minutes`), because `readOperation()`'s `OPERATION_KIND` maps only the lifecycle kinds and `answerBody()` shapes only `link`. Android's `recordedControls()` and `deleteReceipt()` read the real shape. Fix: correct the contract text to the wire shape (no wire change, no version change; a `fixedWithoutVersionChange` entry), so android's code stays valid. Changing the wire instead would strand android's controls recovery.
- **S-2 (PS-AGE-API-904, contract wording).** "404 = nothing was changed under that operation id … none is running" holds at the moment of the read. A request still in transit, not yet inside its transaction, can commit afterwards. Fix: say so, and name the same-key retry as the only safe continuation. This also supports R3C-1's fix.

Both go into my next server-source.

## 4. Not claimed

- No physical phone check. iMac parity is blocked on owner prerequisites (#1418).
- No build by this role. Android's ordinary build receipt (`verification.json`) is carried as android's evidence.
- No live API.
- SWEEP-SOCIAL delta zero. No production read this turn.

Skills used: none (direct source review, git archive, node:test).

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/client-review-3eef61b3.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/r3-client-3eef61b3/data-delete-404.repro.mjs
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/r3-client-3eef61b3/data-delete-404.repro.txt
