# Cleanup checkpoint: renewed XCTest prerequisite

**Publish ios-audit progress, not ios-findings.** The cleanup fence is cleared,
but native input still requires the on-device XCTest passcode step. Neither the
additional DM 337 unsend nor the tagged Showcase draft discard was attempted.
The coordinator's newer owner-step directive requests a normal progress handoff;
it does not require another admin retry command.

Task `imac-audit-continue`, execution `imac-mvsy3dwi-r85qs`, attempts a3 and a4.
Starting/fetched head `d17bf8a23656ae7d710a9245898db133cca3b227` on
`ios/platform-sweep`; sweep base `1023f9a1f3dbc62a0d32963a267a15183f731a7f`.
Validated input #1111 remains `184ad5f773b825c0ded8a509d139bec61e13de48`;
all five input artifact hashes match. The fuller audit checkpoint #1125 at
`c05b4fc2aaa312bd038288c846290cfadcf8aa61` and the cross-check #1127 are preserved.

## What happened

Attempt a3 read the current account/recovery state and verified all 152 installed
assets. `check_go(ios-build)` allowed the existing signed WDA runner with fresh
`state_verified`; this was `test-without-building`, not a Rora build or install.
The runner did not become ready. A native DVT screenshot showed “Enter iPhone
Passcode for XCTest — Enable UI Automation.” No tap, typing or cleanup followed.
Automation was stopped, then preservation was read again. The attempt was
interrupted before committing or publishing its handoff.

Attempt a4 recovered those files, confirmed no prior a3 handoff, and fetched the
unchanged branch. Its first native screenshot showed ordinary Rora Feed, with
the runner and forwards stopped. A new preservation read and 152-asset check
matched a3's final snapshot. After a new allowed gate, starting the existing
runner showed the same XCTest prompt again. No native input was sent. The
owned startup process was terminated; the runner/8100/9100 forwards are stopped
and the device lock is free. No shared daemon was restarted.

The stopping rule comes from
[rora-iphone/SKILL.md](/Users/josh/.codex/skills/rora-iphone/SKILL.md):
“If the phone is locked or shows an OS passcode/trust prompt, stop and request
that one owner prerequisite.” The native screenshots show this exact state.
The passcode is never requested in chat or entered by the agent.

## Evidence and preservation

- **I, native capture:** `evidence/cleanup-a3/xctest-passcode.png` and
  `evidence/cleanup-a4/xctest-passcode.png`. These show the OS prerequisite;
  they are not successful touch evidence.
- **I/C, installed read-only inspection:** before/after preservation JSON and
  installed-assets.json in both folders. Account 28, the entry asset, all five
  recovery rows, journal hash, durable copy, push hashes and counts are exact
  across both attempts and the preceding a2 final snapshot.
- Counts remain **2 drafts / 3 pre-existing failed actions / 0 mutations**.
  Journal/durable hash:
  `891c6e6ae4a0dedb50db0041d6287f7704d6511e696718090e2d057589aa115f`.
  All **152/152 assets** match client
  `ccee4b3f49c8df3767257d44e2a45bd81913d373`, ordinary ZIP
  `527312c1dc6c12033105447bff10a59efa8f9d326b2a382cd175ae2f4f172c8a`.
- **C, offline assertions:** both preservation comparisons, input hashes,
  Python syntax, register shape/counts and deployment/legal guards pass.
  [verification.json](evidence/cleanup-a4/verification.json) is the combined
  receipt. Existing fixture results carry; no unrelated suite was rerun.
- **O:** the cleanup fence clearance and newer progress-handoff rule are the
  dispatch's standing directives. No **P2** two-phone proof was added.

The Inspector still reads `/main/feed` behind the OS prompt. That does not prove
Rora is the visible foreground screen at the stop. No final native Feed return
is claimed, and the agent did not dismiss the OS prompt.

## Ledger and next step

Ledger delta is **zero** in a3/a4. Report closures remain supported by the
server receipt. Own 337 was last proven present in a2; it was not reopened in
either later attempt. The tagged `draft:showcase:1:215:new` remains exact. Any
staged bytes for upload `ca58256e-0edb-4d0f-9c3c-009accc9efe6` remain **UNKNOWN**.
PS-FUNC-IOS-717 (P1) and 718 (P2) remain open; no new product defect is inferred
from the automation prerequisite.

Owner: complete the XCTest Enable UI Automation step **on the iPhone**, return
Rora to idle Feed, and tell the coordinator it is done. Coordinator: hold the
next phone turn until then. No admin retry command is requested.

After that step, the still-unused cleanup allowance is:

1. Fresh preservation and gate; reopen thread 2. If own 337 is present, one more
   unsend attempt, then reopen proof. If it remains, stop retrying and disclose
   it as Phase 3 residue under 718.
2. Discard only the tagged Showcase draft through the UI. Never re-upload,
   re-select, erase storage, or change the original recovery rows. Staged-byte
   uncertainty remains disclosed under 717.
3. Fresh preservation and ledger reconciliation; publish ios-findings with any
   explicitly allowed residue. Do not restart the broad audit.

Register unchanged: 18 records, 3 P0 / 8 P1 / 7 P2; 11 open, 6 fixed-unverified,
1 duplicate. Open P0 is 703; 709/710 have source fixes awaiting the final release.
715 remains not-a-defect, store registration/validation at seal. PS-1.13 stays
in_progress. Crosscheck-server #1127 remains a separate changes-required verdict.

No product edit, social action, Rora install, account/network/settings change,
production SQL, deploy or environment change. Five inherited untracked entries
are preserved; a3's uncommitted evidence was recovered. Three deployment guards
and `activationAllowed=false` remain. **MAIN UI TOUCHED: none.**
Skills used: rora-iphone and its README. Fresh-session entry: context.md at this
publication commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/cleanup-automation-checkpoint.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/cleanup-a4/verification.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/social-ledger.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
