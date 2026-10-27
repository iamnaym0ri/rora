# Round-contract review: android increment 1, client `4c74528c` (26 Oct 2026)

Task `server-review-round` (exec `server-mvoje3un-g4j91`), input android #819. This review checks **contract truth only**, as a delta: every label, state, count and result the round shows must mean what the API can prove. It is not a visual review.

- **Delta:** `86a9781b..4c74528cf5d9b8c6e1ac0395f2f84d4ea7a89986`, client files only.
- **Contracts:** `fb33769f` (S2-8), and `ee289ddc` (S2-9) where it changed them.

**Verdict: changes-required.**
- One product finding (P1): the installed control surface reports "Not saved" after an *uncertain* answer.
- One prototype label (P1): Health coverage inverted.
- Two prototype labels (P2), two small items (P3).

Everything else in the delta matches the contracts.

## Scope checked

| Area | Files | Verdict |
|---|---|---|
| **Composition** | `backend-logic` equals `fb33769f` (tree `8dfa2616`). `shared/` differs only in android's own client binding (`rora-frontend/src/verseNav.jsx`); it binds the file's bytes (`016da4f5…`) and equals `86a9781b`'s value. It merges by path at assembly | pass (C) |
| **Fixtures** | `rora-frontend/tests/fixtures/verse-cp-s2-8/*.json`: byte-identical to the server's four (`health.summary.outage` `d860d953…`, `health.summary.stale` `f9b0cf97…`, `resources.list.pending-unavailable` `30f3e154…`, `roles.removal-unavailable` `88de8dcf…`), with provenance `fb33769f`, `deployed:false`. `verse-cp-v1/reports.list.owner.json` equals the server's current file | pass (C) |
| **`commandOutcome.js`** | Nine presentation states over the six telemetry states. 2xx `partially_applied` → partial, always with a message. 202 / `pending:true` → pending_review. 409 stale codes → stale. 401/403 → refused_permission. 400/404/409/413/415/422 → refused_invalid. 429 or coded 503 → unavailable. Other 5xx or no answer → uncertain. `ROLE_REMOVAL_UNAVAILABLE` copy as contracted, and its `reason` `holder_clear_requires_upgrade` suppresses Try again | pass, except RC-INC1-05 |
| **Control surface** | Dirty tracking, `requireDirty`, the confirmed-save reset, `role="status"` receipt, Try again on `unavailable` | **RC-INC1-01** |
| **Health verdict** | `lastCheckInAt`; `lastCheckInBefore` → "Last check-in was before …"; `monitoring.reason` `read_failed` / `unattested`; `checks.newestAt` with "Out of date" when `checks.state` is `stale`. Every field exists in `summarizeHealth` (`operationalHealthDiagnostics.js` 908–960) with these meanings | pass |
| **Resources** | `pendingMineState`: `unavailable` → "couldn't be loaded" + Try again, the shelf still shown; `partial` → "Review status unavailable" per item without `_moderation`, never an invented "Awaiting review". Managed items still filtered (`!item.managedBy`). `nextCursor` unchanged | pass |
| **Prototype** (`tests/fixtures/verse-cp02-prototype.jsx`) | Labelled as an isolated design fixture (`window.__CP02_FIXTURE__`, "synthetic contract examples"; `/__cp02/*` is "not a proposed HTTP API"). Checked for label truth because it goes to the owner's design review and becomes the CP-04/CP-06 pages | **RC-INC1-02, -03, -04, -06** |

## Findings

### RC-INC1-01: P1, product (`commandPanelControlSurface.jsx`). An uncertain answer is shown as "Not saved"

Register: **LG-ALL-TERM-02**, **UX-ALL-RCPT-01**, UX-ALL-STATE-01. C6-S2-RS: uncertain means "the answer was lost, so the outcome is unknown".

- **Source (C):**
  - Line 822: `unsaved={Boolean(error) && values[field.key] !== savedValues.current[field.key]}`.
  - The catch branch (line 694) sets `error` for **every** thrown answer, including uncertain ones (no answer, or a 5xx without a code).
  - The field then renders "Not saved. Current value: <the previous value>." (line 303).
- **Android's own capture shows it (I):** `cp-increment1-round-evidence/reader-unknown.png` (sha256 `7975e6ed…`). After the fixture's lost answer, the role-name field reads **"Not saved. Current value: Helper."** directly above "We couldn't confirm this change. Keep your input and check its status before trying again."
  - The change may have committed, so that claim is false. It tells the person to re-enter what may already be saved, which is the double-submit the uncertain state exists to prevent.
- **Expected:**
  - Show "Not saved" only when the server said so: `refused_invalid`, `refused_permission`, `stale` or `unavailable`.
  - For `uncertain`, show nothing per field, or "Not confirmed yet", and keep the existing "check its status" message.
  - The uncertain-state Save lock already in this round is correct; keep it.
- **Applies to the ordinary APK installed on the A16** (product source `3fdf8f52`), so it is not only a prototype finding.

### RC-INC1-02: P1, prototype label (Health technical page). "287 of 287 checks set up" inverts the count

Register: **LG-ALL-DIAG-02**. C6-S2-HEALTH.

- **Source (C):** prototype line 151 shows `Coverage: "287 of 287 checks set up"`.
- **What the API proves:** `health.coverage.expected` / `missed` count **check-in slots** in the selected window (5-minute heartbeat ticks). The serializer's own comment: *"287 of 287 check-ins missed" is "we can't tell"* (`operationalHealthDiagnostics.js` 878). Live S3: production wrote no heartbeat since 3 Sep (E1).
- **Why it matters:** "checks set up" reads as healthy configuration. That is exactly the misreading CP-06's gate forbids ("a stale 287/287 cannot read as healthy").
- **Expected:**
  - "287 of 287 check-ins missed in the last 24 hours", from `coverage.missed` / `coverage.expected`, beside `lastCheckInAt`.
  - Or no coverage row.
  - Never "set up".

### RC-INC1-03: P2, prototype label (role page, moderator tier). The denial cites the wrong rule

Register: **UX-ALL-members-05**, LG-ALL-members-07. C6-S2-GOV-ASSIGN / -RANK.

- **Source (C):**
  - With tier `moderator`, the role page says "Only the owner can change another moderator's access" (line 143).
  - The person shown is `members[2]`, a plain member (`role:"member"`, no custom role).
- **The rule:** role assignment (`set_role`) is **owner-only for every target**. The refusal reason is `owner_only` ("Only the Verse owner can make this change.").
- **What the copy promises:** O7's `rank_peer_or_higher` covers mute/kick of a peer. Citing it here implies a moderator could change a member's role, which the server never allows.
- **Expected:** "Only the owner can change roles."

### RC-INC1-04: P2, prototype label (Reports list and Review report). Targets without a title read as gone

Register: **LG-C-mod-02**, LG-R-mod-06, LG-S-mod-07. C6-S2-GOV-REPORTS.

- **Source (C):** the rows use `target_summary.title || .name || 'Reported item'` (line 144); the report page uses `… || 'Content no longer available'` (line 145).
- **With the prototype's own fixture** (`reports.list.owner`), three of seven rows fall through:
  - report 1 (`kind:"member"`, `displayName`);
  - report 2 (`kind:"message"`, excerpt, channel);
  - report 3 (a held message, `excerpt:null`, `held:true`).
- Their page then says **"Content no longer available"**, which is false: all three targets exist.
- **Expected:** map by `target_summary.kind`:
  - member → `displayName`;
  - message → excerpt and channel, or "Message waiting for review" when `held`;
  - post / resource → `title`;
  - channel / verse → `name`.
  - "No longer available" only for `gone:true`; a `null` summary → "Details couldn't be loaded".

### RC-INC1-05: P3, product (`commandOutcome.js` 62, control surface 939). A 429 offers an immediate Try again "in a moment"

Register: UX-ALL-RCPT-01 (and LG-ALL-members-11 when invites land).

- **The problem:** every 429 says "Not saved. Wait a moment before trying again." and shows a Try again button. Invite creation's limits are 5 links per person and 10 per Verse **per hour** (`INVITE_RATE_LIMIT_ACTOR` / `INVITE_RATE_LIMIT`), so Try again keeps failing for up to an hour.
- **Expected:**
  - "Not saved. Try again later.";
  - honour `Retry-After` when sent;
  - no immediate Try again for a 429.

### RC-INC1-06: P3, prototype advisories (CP-04 pages)

- **Report reasons** render raw ids (`harassment`, `spam`); `other` is mapped. Use worded reasons (LG-C-mod-02).
- **Custom role names** come from a client map (`helper` → "Community helper"). In product, use the Verse's own role `label` from `GET /roles` (UX-ALL-members-05). The map is acceptable in a labelled fixture only.
- **The open count:** the Overview "N open" counts every fixture row. In product, count open reports only (`status` filter, or the owner's `moderation_summary`).

## Carried and new contract inputs (ee289ddc, S2-9) for increment 2

Nothing in this delta conflicts with S2-9. For the CP-04 pages, after DESIGN GATE PASSED:
- **Deciding a report needs `verse.moderation.resolve`.** The role editor's "Review reports" switch (description "Read the report queue and its safe target context") is now exactly true: review is read-only. Add a separate decide switch. Read labels from `GET /roles` `grantableCapabilities[].label`, and hide `recipeApplicable:false`.
- **Replays:** `replayed:true` on report decisions and declines.
- **Invites:** `id` / `token_tail` on create; "Link created", not "sent".
- **History:** `subaccount_id`, `complete`, `503 AUDIT_READ_FAILED`.
- **Fixtures:** 27, in `shared/contracts/verseCommandPanel/v1/fixtures/`.

## Evidence and limits

- **C:** the source of every changed client file at `4c74528c`; byte comparisons of the four fixtures; serializer fields for Health; the composition trees.
- **I:** android's own browser capture `reader-unknown.png` (RC-INC1-01). No client code was run here, and no client file was edited.
- **Not checked:** visual design, touch, keyboard (the iMac's), Android native (unchanged), and android's test runs (carried as reported: focused 58/58, freeze 9603/9603, execution 145/149 with the 4 inherited failures).
- **Proposed register states:**
  - LG-ALL-TERM-02 and UX-ALL-RCPT-01 stay **reported**, not source-fixed, until RC-INC1-01 is fixed;
  - LG-ALL-DIAG-02 stays in progress (RC-INC1-02);
  - LG-ALL-res-01/04/08 and LG-C-recipe-03: no contract objection to android's scoped source-fixed.

**Skills used** (Impeccable `08d5b470`, text only): *clarify* › "Loading, empty, and success states" and "Errors and permissions"; *harden* › "Error Handling". Decision: a state may only claim what the server proved. "Not saved" belongs to refusals, not to a lost answer, and a count must say what it counts. Validated against C6-S2-RS / -HEALTH / -GOV and android's own capture.

`MAIN UI TOUCHED: none` (review only). `VERSE DIRECTION: none this turn.`
