---
doc_key: command_panel_phase_6_report
---

# Command Panel V2 — Phase 6 report: controls

`doc_key='command_panel_phase_6_report'`
Date: 2026-08-20
Grounding commit: `5b4b3a97` (worktree, Phases 0–5d uncommitted)
Controlling brief: `docs/parking3.md` (Phase 6)
Grounding: `doc_key='interpretation_layer_report'`, `doc_key='analytics_coordinates_report'`, `doc_key='moderation_plane_hardening_report'`, `doc_key='moderation_service_report'`, `doc_key='service_binding_contract_report'`, `doc_key='command_panel_phase_4_report'`, `doc_key='command_panel_phase_1_report'`, `doc_key='command_panel_phase_0_report'`, `doc_key='command_panel_deep_recon'`

**Status: AT THE GATE, with the ungated work COMPLETE.**

§4's gate is respected. **No restriction from §7 was built.** Slow mode was not built, disable was not built, visibility was not made changeable. §2 and §3 are reported in full below, ranked, with a ship/defer/drop recommendation each.

The work the brief left ungated is finished and proven: custom roles (§5), tiered panel access (§6), and the service-attach decision (§8).

**The measured result.** **Zero role-state changes in the freeze.** 0 rows added, 0 removed, and every one of the fourteen role inputs sees exactly what it saw before this phase. Two fields moved on twelve rows, both increases in honesty (§H3). A new suite, `commandPanelPhase6.contract.mjs`, passes **37/37**, and the parity suite still passes **61,440 paired assertions**.

**The finding that changed the design, stated once at the top:** the brief's §5.2 assumes `set_role` should write a custom role id into `verse_memberships.role`. **It must not, and Phase 1 already wrote down why.** `assert_channel_hub_attachment_write_authority` is a *database* function that collapses that column to `owner | mod | member` and `RAISE`s on anything else; its JavaScript twin denies chat on an unrecognised value *before* the read/write policy is consulted. An id in that column would not fail to grant — it would silently take away the holder's ability to **read** Channel Hub chat, to send attachments, and would demote them to `RESTRICTED` in the profile projection. **None of those losses is expressible as a capability**, so no bundle could describe, warn about, or repair them. The custom role therefore rides on `verse_memberships.metadata`, the same jsonb column and the same mechanism Phase 0's mute already uses, and the grade column keeps a word the floor knows. Full argument in §C2.

**Authorization taken:** none. No migrations, no deploys, no commits, no pushes, no state-changing git commands. Four read-only database probes were run under `SET default_transaction_read_only = on` and are reproduced below. The live smoke was run in `read` mode only; **no production row was written**.

---

## A — Recon

### A1 — The capability model as it actually is

Twenty capabilities (Phase 1's eighteen plus 5a's two), read from `verseAuthority.js` rather than from any document.

| Capability | Owner-exclusive | Needs active membership | Needs an OWNER membership row | Granted by standing | Enforcing authority |
|---|---|---|---|---|---|
| `verse.members.view` | | | | **✅** | member serialization — canonical owner or active membership |
| `verse.members.moderate` | | | | | `moderateChannelHubMember` mute/unmute/kick |
| `verse.members.ban` | **✅** | | | | `CHANNEL_HUB_MOD_OWNER_ONLY_ACTIONS` |
| `verse.members.assign_role` | **✅** | | | | `set_role`, gated on `owner_user_id` |
| `verse.moderation.report` | | | | **✅** | `createReport` |
| `verse.moderation.review` | | | | | `moderationRoutes.isOwnerOrMod` |
| `verse.moderation.resolve` | | | | | `patchReport` |
| `verse.resources.view` | | ✅ | | **✅** | `normalizeContext.isMember` |
| `verse.resources.manage` | | ✅ | | | `RESOURCE_MANAGER_ROLES` + active |
| `verse.analytics.view` | | | | | `/analytics/*` |
| `verse.diagnostics.view` | | | | | `auditService` |
| `verse.rooms.manage` | **✅** | | | | `_requireVerseOwner` |
| `verse.access.manage` | **✅** | | | | invite / access-request handlers |
| `verse.settings.manage` | **✅** | | | | Config Core mutation registry |
| `verse.design.manage` | **✅** | ✅ | **✅** | | `designStudioService.resolveEligibility` |
| `verse.recipe.configure` | | ✅ | | | the five recipe policies |
| `verse.content.publish` | **✅** | | | | `mutate_reader_work_v1` / `mutate_showcase_work_v1` |
| `verse.chat.write` | | ✅ | | | `resolveChannelHubChatAuthority` + the DB attachment authority |
| `verse.services.view` | | | | | `serviceOutletRoutes` GET |
| `verse.services.manage` | **✅** | | | | `serviceOutletRoutes` binding writes |

**Seven owner-exclusive**, exactly as Phase 1 left them. **Three granted by standing rather than grade** — `members.view`, `moderation.report`, `resources.view`. That trio is the whole reason §5.4's "a deleted role's holder keeps their standing" is implementable: those three survive a role's deletion because they were never the role's to give.

**One correction to the brief's §2.1**, which asks for "eighteen capabilities plus 5a's two, their `requiresActiveMembership` / `requiresOwnerMembership` conditions". There is a **third** structural condition the brief does not name and that decided this phase: `grantedByStanding`. Phase 1's §I8 called it out as "the shape most likely to recur"; it recurred here, in §C4.

### A2 — `normalizeCustomRoles` and `governance.roles[]`

**Exact shape.** `{ id, label, capabilities[] }` inside `verses.governance.roles[]`, an existing `jsonb` column.

**Validation, as it really is.** `normalizeCustomRoles` is total, never throws, and returns `{ roles, rejected }` separately. Id must match `/^[a-z][a-z0-9_]{0,31}$/`, lower-cased and trimmed; reserved ids are every canonical role, every alias and every withdrawn spelling (13 in total); the limit is 8 roles and a 40-character label; an owner-exclusive capability is rejected; an empty bundle is rejected. Reason codes: `invalid_id`, `reserved_id`, `unknown_capability`, `owner_exclusive_capability`, `empty_bundle`, `duplicate_id`, `over_limit`.

**What already reads governance.** `moderationRoutes.resolveAccess`, `operationalTelemetryRoutes`, `serviceOutletRoutes` and `moderateChannelHubMember` all already pass `verse.governance?.roles` into `resolveVerseActor`. The client's `commandRegistry.buildPanelContext`, `verseNav` and `commandPanelBlock` do too. Resolution was live before this phase; only the write path was closed.

**FINDING — the brief and Phase 1 both say `governance.roles[]` is "already normalised by `verseArch/verseGovernance.js`". It was not.** `normalizeVerseGovernance` spread `...source` and validated only `moderation.roraAssist`. `roles` passed through **completely unexamined**. And `normalizeIncomingGovernancePatch` — the owner-gated patch route's validator — returned `governance: rawGovernance`, the caller's object verbatim.

**So the door was not closed; it was open and unguarded.** Any Verse owner could have `PATCH`ed arbitrary jsonb into `governance.roles` at the grounding commit. Nothing could be *granted* by it — resolution has always failed closed on a malformed bundle — but the owner would never have been told, which is precisely the rejection-at-definition rule Phase 1 wrote and this phase had to actually build. Both ends are now validated (§C1).

**Measured:** 0 of 64 Verses carry a `governance.roles` key. Custom roles are genuinely greenfield.

### A3 — `set_role` and the membership write path

**What it accepted:** `member` and `mod`, literally, and nothing else.
**Who may call it:** `moderateChannelHubMember` requires `verse.members.moderate` to reach the switch and `verse.members.assign_role` (owner-exclusive) for the `set_role` arm specifically.
**What it audits:** `verse_audit_events` `channel_hub_member.moderated`, with `previous_role` / `next_role` / `previous_status` / `next_status` and the actor's note.
**What the database will accept:** `mutate_self_verse_membership_v1` validates the role against `^[a-z][a-z0-9_]{0,31}$` — **byte-identical to `CUSTOM_ROLE_ID_PATTERN`**, verified live — and the status against `('active','inactive','left','banned')`. `metadata` may be any jsonb object. **There is no CHECK constraint on `verse_memberships.role` at all**; the regex lives in the two RPCs.

**Precisely what had to change to admit a custom role id:** the two-value allowlist becomes a call to `resolveRoleAssignment`, which returns the floor-safe *grade* to write to `role` and the *custom role id* to write to `metadata.custom_role`. That is the whole change. **No migration.** §C3.

### A4 — Every existing restriction and its enforcement state

| Restriction | Stored where | Reader? | Write paths | State |
|---|---|---|---|---|
| **Mute** (`metadata.muted_until`) | membership metadata | **Yes** — `resolveChannelHubChatAuthority` write branch | one authority, **three** callers | **ENFORCED** (Phase 0). Lazy expiry, fails open on unparseable metadata, owner exempt. |
| **Slow mode** (`slow_mode_seconds`) | `verse_chat_channels` column | **No** | **none — no field in create, no entry in the PATCH map, no schema, no UI** | **NOT A CONTROL.** Column can only hold its default; live census confirms **all 125 channels are `0`**. |
| **Ban** (`status='banned'`) | membership status | **Yes**, three ways | `moderateChannelHubMember` | **ENFORCED**, including re-entry: `ensure_self_verse_identity_v1` raises `self verse membership is banned`. |
| **Kick** (`status='left'`) | membership status | **Yes** | same | **ENFORCED** — every gate requires `status='active'`. |
| **Channel read/write policy** | `verse_chat_channels` | **Yes** — `channelPolicyAllows` **and** the DB function | `patchVerseChannelHandler` (owner) | **ENFORCED**, in two places that agree. |
| **Verse visibility** (`invite_only`) | `verses.visibility` | **Yes** — the entry gate | Config Core `builder_config.privacy` → relational twin | **ENFORCED at entry.** See A6. |
| **Command Panel off** (`runtime.commandPanel.enabled`) | compiled manifest | **Yes** — launcher and panel both | **none — a hardcoded `enabled: true` literal in `compiler.cjs:1432`** | **A READER WITH NO WRITER** — the exact mirror of slow mode. §I3. |

**Correction to Phase 0's §F1.** It states `action: "write"` appears "at exactly one call site in the entire backend". At this commit there are **three real write callers** of the authority — `verseService.sendChatMessage`, `channelHub/send/reliableSendService` and `channelHub/attachments/attachmentService` — plus **two `channelPolicyAllows` display probes** that call the policy helper *directly*: `wallSummaryService.buildPostingState` and `dockService.buildPostingState`.

The three real writers all pass through the authority, so **mute enforcement is intact and covers all of them** — which is the strongest available argument that enforcing *in the authority* rather than *at a call site* was the right decision. But the count in the record is wrong and the two probes matter (§I1).

### A5 — What "disable" would mean

No such concept exists. Four candidate meanings, each traced to the authority it would have to reach:

| Candidate | Reaches | Verdict |
|---|---|---|
| **Verse unreachable** | `verses.status` — the entry handler 404s anything not `active` | **This is ARCHIVE, and it already exists.** `verseLifecycleService.archiveVerse`, owner-only, reversible, audited, guarded against predefined and pinned-legacy Verses. 1 Verse is archived live. |
| **Verse read-only** | every write path in every recipe | **A different project.** A dozen-plus write paths across three live and four retired recipes, several of which are **database functions** a JS flag cannot reach (`mutate_reader_work_v1`, `mutate_showcase_work_v1`, `create_reader_comment_v1`, `create_showcase_comment_v1`, the attachment authority). |
| **Members frozen (no new joins)** | `verses.visibility` | **This is `invite_only`, and it already exists.** Enforced at the entry gate. |
| **The operator surface off** | `runtime.commandPanel.enabled` | Reader exists, writer does not (A4). |

**So "disable" is not one control and mostly is not new.** It resolves into: one thing that already exists under another name (archive), one thing that already exists under another name (invite-only), one thing that is a different project (read-only), and one thing that is a missing write path for an existing reader.

**How disable differs from archive.** It does not. Archive *is* "the Verse is unreachable and everything is preserved and it is reversible" — the exact product an owner asking to "disable" a Verse is describing. It is **not** a fourth lifecycle state; it is the third one, reachable today only from Main's Verse Settings page and **not from the Command Panel at all**.

### A6 — Verse visibility today

**Stored:** `verses.visibility`, `text`, default `'invite_only'`, **no CHECK constraint**. Mirrored from `builder_config.privacy` by Config Core's relational twin (`apply_verse_config_mutation`'s `p_relational_visibility`), atomically with the canonical write.

**Read by:** the Verse-entry gate (`invite_only` → 403 `VERSE_INVITE_ONLY`), the preview CTA (`invite_only` → `invite_required`, else `join`), `resourcePackService` (`=== "public"`), `roraSupportCatalog` (`=== "public"`).

**Changing it is already possible**, through `PATCH /verses/:id/admin/config` with `builder_config.privacy`, owner-gated, classified `GUARDED` (or `STAGED` when widening to `public`).

**Live census (64 Verses):**

| visibility | active | archived | discarded |
|---|---|---|---|
| `invite_only` | 39 | 1 | 10 |
| `unlisted` | 6 | | 2 |
| `public` | 6 (4 predefined) | | |

**FINDING — `unlisted` is a live value that no access reader distinguishes from `public`.** Six live Verses carry it. Every access gate branches only on `invite_only`; `resourcePackService` and `roraSupportCatalog` branch on `=== "public"`. So an `unlisted` Verse is **fully enterable by anyone** — identical to `public` at the door — while being treated as not-public for resource packs and support. There is no listing filter anywhere that honours it. Six owners have chosen a posture the product half-implements. §I2.

**FINDING — the safety model is advisory.** `mutationSafety.js` computes `requiresConfirm`, `requiresMemberWarn`, `requiresStaged` for every classified change. `classifyAdminConfigPatch` is imported at exactly one place, and only `shouldBlockPatch` is acted on. `requiresStaged` — the flag that exists to say "widening to public is staged" — **is computed, returned in the response, and enforced by nothing**. That is the same shape as slow mode one layer up: a declaration with a reader that does not act. Recorded, not repaired: it is a Config Core property, not a Command Panel one.

### A7 — 5d's attach question

`POST /verses/:id/services/:key/{attach,pause,resume,detach}` and `.../taps/:class/reset` all exist behind `verse.services.manage` (owner-exclusive), each rate-limited and schema-validated, each mapping every named `OUTLET_REFUSAL` to a status. The Insights section makes no write by contract, and 5d listed available services read-only.

**What a control needed:** a transport (there was none — `serviceBindings.js` had only `readVerseServices`), a confirmation entry for the destructive halves, and words for what a service would be allowed to read. **The block was already built to render the result.** Decision and build in §F.

---

## B — THE GATE

Per §4. Nothing below was built.

### B1 — Every candidate restriction, with its enforcement cost, ranked

The columns are §3's questions. "Cost per write" is the marginal work on the hot path.

---

**① COOLDOWN / SLOW MODE — `defer`, and the reason is not enforcement**

| Question | Answer |
|---|---|
| Where does the check live? | `resolveChannelHubChatAuthority`'s write branch — the same line the mute already occupies. |
| How many write paths? | **One authority, three callers.** All three already resolve it. This is a repair, not a project. |
| What is the clock? | A duration on the channel needs a reference point: the sender's last message in that channel. `verse_chat_messages` already has `idx_verse_chat_messages_channel (channel_id, created_at DESC)` **and** `vcm_sender_time_idx (sender_subaccount_id, created_at)`. |
| What does expiry mean? | It lifts itself, continuously. There is nothing to sweep. |
| What happens when the check fails? | Must fail **open**, same as the mute: a failed read of "when did you last post" must not silence a channel. |
| Visible to the subject? | **Not today** — the composer's posting state comes from `channelPolicyAllows` alone (§I1), so the member would learn only on rejection. |
| Owner exempt? | Yes, by the same rule that exempts them from the mute. |
| **Cost per write** | **One extra indexed read per send.** The authority does not currently load any message row. |

**Recommendation: DEFER — because the enforcement is the cheap half and the control does not exist.** Phase 0 removed the serialization and said "Phase 6 may build the control and the enforcement together". Building it means a schema field, PATCH wiring, an owner UI in the channel edit sheet, an amendment to the Channel Hub acceptance matrix (which declares slow mode `HONESTLY_UNAVAILABLE`), *and* the composer's posting state has to learn about it or the restriction is invisible to the person it restricts. That is a control, not a repair, and it wants its own phase alongside the composer fix in §I1.

**Live evidence it is not urgent: all 125 channels carry `slow_mode_seconds = 0`, and the whole platform has 42 chat messages.** There is no spam problem to solve yet.

---

**② VERSE VISIBILITY (public ↔ unlisted ↔ invite-only) — `ship`, as a panel surface over an existing enforced control**

| Question | Answer |
|---|---|
| Where does the check live? | The Verse-entry gate, `verseService.js:7319`. One place. |
| How many write paths? | One: Config Core `builder_config.privacy`, with the relational twin. |
| What is the clock? | None — a posture, not a timer. |
| What does expiry mean? | Nothing expires. An owner lifts it. |
| When the check fails? | The gate already fails **closed** (500 on a membership read error). Correct: a broken read must not open an invite-only Verse. |
| Visible to the subject? | Yes and already correct — `403 VERSE_INVITE_ONLY`, and the preview CTA reads `invite_required`. |
| Owner exempt? | The owner reaches their own Verse through the same gate; they hold an active membership in all 56 owned Verses (Phase 1 §A4, re-measured: still 0 drift). |
| **Cost per write** | **Zero.** No hot path is touched. The cost is a recompile per change, which Config Core already performs. |

**Recommendation: SHIP.** It is the only candidate where the restriction is already enforced, already writable, already audited, and simply has no panel surface. The work is a control that PATCHes one field through Phase 0's confirmation boundary. **Two conditions:**
- **`unlisted` must be fixed or dropped first** (§I2). Offering an owner a posture the product does not implement would be this phase's own defect in new clothes.
- The **`STAGED` requirement should become real, or the taxonomy should stop claiming it** (§A6). Widening to `public` is declared as needing staging by the platform's own model; a panel control that widens instantly would contradict it.

---

**③ DISABLE (as "Verse unreachable") — `ship`, as a panel surface over `archiveVerse`**

| Question | Answer |
|---|---|
| Where does the check live? | `verseService.js:7325` — `status !== 'active'` → 404. One place, before subaccount creation. |
| How many write paths? | One: `verseLifecycleService.archiveVerse` / `restoreVerse`. |
| What is the clock? | None. |
| What does expiry mean? | The owner lifts it, via `restoreVerse`. Nothing self-lifts, which is right for a whole-Verse state. |
| When the check fails? | Fails **closed** — an unreadable Verse row is a 404. |
| Visible to the subject? | **This is the sharpest question in the list.** Members are not told; the Verse simply stops resolving. |
| Owner exempt? | **No, and deliberately** — an archived Verse 404s for its owner too. Restore is reached from Main's Verse Settings. |
| **Cost per write** | **Zero on any hot path.** One column. |

**Recommendation: SHIP as a panel row, and NOT as a new control.** The honest form is a row that reaches the existing lifecycle authority. Two things it must carry:
- **The confirmation copy must state that the owner also loses access from inside**, because the panel is inside, and pressing it ejects the person who pressed it. That is not obvious.
- **Members experience it as the Verse vanishing.** 5b §F's rule applies exactly: *reversible in the database is not reversible in the member's experience*. If the product wants members told, that is a notification and a different phase. The copy should say so rather than imply they will be.

---

**④ DISABLE (as "Verse read-only") — `drop`**

| Question | Answer |
|---|---|
| Where does the check live? | Nowhere. It would have to live in twelve-plus places. |
| How many write paths? | Chat (1 authority), resources (1 service), reader works (**DB RPC**), showcase works (**DB RPC**), reader comments (**DB RPC**), showcase comments (**DB RPC**), collection atlas, discovery loop, moderation reports, prompts, cadence, hearth, ambient, presence traces. |
| **Cost** | **Four of them are `SECURITY DEFINER` database functions.** A JavaScript flag cannot reach them, so an honest read-only mode needs a migration — which §1.6 forbids without its own justification — or it is read-only everywhere except the four places that matter most. |

**Recommendation: DROP.** A control nobody can enforce should not exist, and a half-enforced read-only mode is worse than none: an owner would be told the Verse is frozen while works and comments kept being written. Say no now rather than shipping storage.

---

**⑤ DISABLE (as "members frozen") — `drop`, as a duplicate**

It is `invite_only`. Recommendation ② already covers it. Two names for one control is how seventeen role vocabularies happened.

---

**⑥ THE OPERATOR SURFACE OFF (`runtime.commandPanel.enabled`) — `defer`**

A reader with no writer (§A4, §I3). The reader is correct and honoured in both places. Giving it a writer means a `builder_config` key, a control-taxonomy entry and a compiler change. **Recommendation: defer, and record it in the ledger** — because it is currently invisible: unlike slow mode it *works*, so no test fails and no contract lies. It is simply unreachable.

---

**⑦ ROLE-SCOPED CHAT RESTRICTION — built, and named here because it IS enforcement**

**Not a §7 restriction, but honesty requires it be listed at the gate.** A custom role's bundle either means something or it does not. A bundle that omits `verse.chat.write` and is enforced nowhere is *precisely* §0.3's forbidden pattern — the panel would dim the composer and the API would accept the post.

| Question | Answer |
|---|---|
| Where does the check live? | `resolveChannelHubChatAuthority`'s write branch, immediately after the mute. |
| How many write paths? | **One authority, three callers.** Identical to the mute. |
| What is the clock? | None — it is a standing property of a role, not a timer. |
| What does expiry mean? | It lifts when the owner changes the role or its bundle. Nothing self-lifts, and the copy says so. |
| When the check fails? | The actor resolution is pure and total; an unreadable `governance` yields `null` roles, the holder falls back to their row's grade (`member`) and **keeps chat**. Fails **open**, same posture as the mute, same reason. |
| Visible to the subject? | Yes, and distinctly: `CHAT_ROLE_CANNOT_POST`, *"Your role in this Verse doesn't include posting in chat."* — not "access denied". |
| Owner exempt? | Yes; a canonical owner is never resolved into a custom role at all. |
| **Cost per write** | **ZERO extra reads.** The authority already loads both the verse row (carrying `governance`) and the membership row. |

**Recommendation: SHIPPED, and reversible in one commit if the owner disagrees.** It is one `if` in one function. Removing it would leave custom roles able to *add* but never to *withhold*, which is a coherent alternative product — and it would make the brief's own exit-test clause ("exactly the capabilities its bundle names") false. That trade is the owner's to make; the reasoning is here so it can be made.

---

### B2 — The ranking

| # | Control | Enforcement cost | Control cost | Recommendation |
|---|---|---|---|---|
| 1 | Role-scoped chat | **zero reads, one call site** | none — the role IS the control | **shipped** (§B1⑦) |
| 2 | Verse visibility | **already enforced** | a panel control over an existing route | **ship** — after `unlisted` is resolved |
| 3 | Disable = archive | **already enforced** | a panel row over an existing authority | **ship** — with copy that says the owner loses access too |
| 4 | Cooldown / slow mode | one indexed read per send | schema + PATCH + UI + matrix amendment + composer honesty | **defer** |
| 5 | Panel off | already enforced | a builder_config key + taxonomy entry + compiler change | **defer** |
| 6 | Disable = members frozen | already enforced | — | **drop** (duplicate of 2) |
| 7 | Disable = read-only | **would need a migration** | 12+ write paths, 4 of them DB functions | **drop** |

### B3 — Does any restriction need state that does not exist?

**No — with one qualification, and no DDL is proposed.**

- Custom roles: `verses.governance` (exists) + `verse_memberships.metadata` (exists, and **measured empty across all 97 rows**). No migration.
- Slow mode: the column exists; both required indexes exist.
- Visibility, archive: both columns exist.
- Read-only: **would** need state that does not exist, and worse, would need it *inside four database functions*. That is the qualification, and it is why the recommendation is drop rather than defer.

---

## C — Custom roles

### C1 — The authoring surface

An owner opens **Members → Roles**. Up to eight roles, each an id, a display name, and a checklist of grantable capabilities **rendered from the platform's own descriptors** carried as data on `GET /verses/:id/roles` — never a second hardcoded list. Owner-exclusive capabilities are not offered at all: Phase 1 rejects them at definition, so offering one would be an affordance that always fails.

**A rejection is reported, individually, and nothing partial is stored.** `PUT /verses/:id/roles` refuses the whole list if any role is rejected and returns every rejection with its typed code; the surface has owner-facing copy for all eight, asserted by the suite. An owner told "3 of your 4 roles saved" without being told which is worse off than one told to fix it.

**Two write paths, both validated identically.** The new route, and the pre-existing `PATCH /verses/:id/admin/config`, whose `normalizeIncomingGovernancePatch` now runs the same `normalizeCustomRoles` and forwards `rejectedRoles` on a 400. **Neither can now write a bundle the other would refuse.**

**Why a dedicated route.** `admin/config` recompiles the whole projection, bumps `payload_version`, re-derives the compiled payload and re-runs the recipe drift check. Defining a role touches none of that — `verses.governance` is a separate column, is not `builder_config`, and is explicitly *not* guarded by the `verses_builder_config_freeze` trigger (verified: the trigger fires only when `NEW.builder_config IS DISTINCT FROM OLD.builder_config`). A role edit should not invalidate every client's cached manifest.

**And a read floor.** `normalizeVerseGovernance` now runs `normalizeCustomRoles` on every read, so a value that somehow reached the column cannot be believed by a reader even if no write path produced it. A rejected entry is *dropped* there rather than returned, because a reader has nobody to report it to.

### C2 — The write path, and the brief's premise that repository truth refuses

The brief: *"`set_role` accepts `member` and `mod` only. Determine the minimum change to admit a custom role id, and note Phase 1's finding that the database's own role regex rejects a hyphen."*

The regex is not the constraint that binds. **This is:**

```
assert_channel_hub_attachment_write_authority  (public, SECURITY DEFINER)
  IF v_owner_user_id = p_actor_user_id THEN v_role := 'owner';
  ELSIF lower(...) IN ('mod','moderator')  THEN v_role := 'mod';
  ELSIF lower(...) = 'member'              THEN v_role := 'member';
  ELSE RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_attachment_authority_denied';
```

and its JavaScript twin:

```js
export function normalizeChannelHubRole({ membershipRole, isOwner }) { … return null; }
// and, in the resolver, BEFORE any policy is consulted:
const role = normalizeChannelHubRole({ … });
if (!role) accessDenied();
```

Writing `librarian` into `verse_memberships.role` therefore costs the holder:

1. **Channel Hub chat READ** — `accessDenied()` fires before the read policy is reached. Not the write. The read.
2. **Channel Hub attachments** — the DB function raises.
3. **Their profile relationship** — `resolveViewerRelationship` returns `RESTRICTED` for an unrecognised role, withholding moderated profile fields.
4. **Their rail role projection** — `contextService` passes the raw string through.

**None of those is a capability**, so no bundle can name them, warn about them, or give them back. An owner defining "Librarian — manages the library" would silently eject that member from every conversation in the Verse. That is a restriction nobody authored, enforced by a floor no migration-free phase can move — which is exactly the argument Phase 1 used to withdraw `admin`, `cohost` and `co_host`, applied to the value this phase would otherwise have created.

**The design that follows.** `verse_memberships.role` keeps a **grade** the floor recognises. The custom role is the **grant**, stored at `verse_memberships.metadata.custom_role`:

```
role     = "member"                      ← the floor's vocabulary, unchanged
metadata = { "custom_role": "librarian" } ← the grant
```

Precedent, mechanism and storage are all Phase 0's mute (`metadata.muted_until`), on a row every authority in the stack already loads. Verified live: `mutate_self_verse_membership_v1` accepts any jsonb object as `metadata`, and `verse_memberships.metadata` is `jsonb NOT NULL DEFAULT '{}'` with **zero keys in use across all 97 rows**.

**The base grade is always `member`, and that has one measurable cost**, stated rather than hidden: a custom role can never reach a channel whose `write_policy = 'mod'`, because that distinction is enforced at the database against the grade column. **Two live channels are `mod`-policy.** Every other capability a custom role can carry is JavaScript-enforced and therefore fully expressible.

**The pre-Phase-6 coordinate still resolves.** An id in the role column is still read as a custom role, so nothing Phase 1 proved changes. No write path produces it, and Phase 6's does not.

### C3 — The minimum change, and what it cost in practice

`set_role`'s two-value `if` became `resolveRoleAssignment({ roleId, customRoles })`, which is total, uses `normalizeCustomRoles`'s own reason codes, and returns the grade *and* the custom id. A custom id is refused unless that Verse has actually defined it — so a role rejected at definition can never be assigned.

**What Phase 1's constraints cost, honestly:**

| Constraint | Cost in practice |
|---|---|
| No owner-exclusive capability | **Real, and correct.** The seven cannot be delegated at all: `ban`, `assign_role`, `rooms.manage`, `access.manage`, `settings.manage`, `design.manage`, `content.publish`. So "a moderator who can ban but not change settings" is **not expressible**, because ban is gated on `owner_user_id` in the service. An owner wanting a delegable ban needs a backend change first, not a role. |
| Id must satisfy the DB regex | Cheap. `Librarian` normalises to `librarian`; `co-host` is refused, as it must be. |
| 8 roles, 40-char label | Not felt at this scale. |
| Reserved ids | Cheap, and it stops `admin` being resurrected with new meaning. |
| Base grade `member` | **One real cost:** no `mod`-policy channel access (above). |

**Plus one cost the constraints did not anticipate and this phase paid:** a bundle's *omissions* only mean something if a reader enforces them. That reader is §B1⑦, and it is the reason the phase touched the chat authority at all.

### C4 — Every consumer that had to learn about custom roles

A capability model is only worth what its consumers honour. Audited call site by call site:

| Consumer | Before | Now |
|---|---|---|
| `moderationRoutes`, `operationalTelemetryRoutes`, `serviceOutletRoutes`, `moderateChannelHubMember` | already passed `governance.roles` | unchanged ✅ |
| **`verseResourcePermissions.normalizeContext`** | **no custom roles** — a custom role resolved to `guest` grade and lost `resources.manage` | threaded, from a verse row `loadContext` already held |
| **The five recipe policies** (`canManagePrompts`, `canManageCadence`, `canManageHearth`, `canSetMood`, `canModerateTrace`) | **no custom roles** — same defect for `recipe.configure` | optional second argument; **23 call sites** across six services now pass `instance.customRoles`, from a verse row every `loadInstance` already held |
| **`resolveChannelHubChatAuthority`** | no capability check at all | resolves the actor and enforces `chat.write` (§B1⑦) |
| Client fallback actors (members, resources, action sheets) | omitted `customRoles` | threaded, so the fallback is not narrower than the context path |
| `designStudioService` | no custom roles | **correctly unchanged** — `design.manage` is owner-exclusive |

**Every one of those was a latent enabled-then-403.** The panel would have offered a librarian "Add resource" and the server would have answered 403 — Phase 1's D1, rebuilt one layer up, which is the defect Phase 1's §F2 explicitly warned this phase against.

### C5 — Assignment, and what an owner sees

Members → select a member → **Change role**, which now lists `Member`, `Mod` and every role this Verse has defined, sourced from the roles route so it can only offer what `set_role` will accept. It confirms through `DESTRUCTIVE_ACTION.MEMBER_SET_ROLE` at Phase 0's boundary.

The member card shows the **grade** chip and, separately, a **custom-role** chip — because they are different facts and collapsing them would hide the one the owner chose. `GET /verses/:id/roles` returns each role's **holder count**, three-state: `null` means "we could not count", never `0`.

The audit was extended: `channel_hub_member.moderated` now records `previous_custom_role` / `next_custom_role`. **Without it the audit would have read `member → member` for a real role change**, because the grade column does not move.

**Roster privacy.** `listVerseMembershipsForRail` now selects `metadata` — for exactly one field, picked out by name. The row's metadata also holds `mute_note`, `ban_note` and `removal_note`, which are owner-facing and must never travel on a roster every active member can read. The projection emits `custom_role` and nothing else.

---

## D — Tiered access

### D1 — What governs the launcher, measured

`SelfVerseCommandLauncher` rendered on exactly two conditions: `blockMode === "self_verse"` and `manifest.runtime.commandPanel.enabled !== false`. **No role condition of any kind.**

### D2 — Why "a normal user won't even see any command panel button" cannot be built as written

The brief's §12 asks that "a member holding no operational capability sees no panel rather than an empty one", and the owner's framing asks for the button to be gone. **Both are unsafe, and the reason is structural:**

1. **A self-verse seals the browser Back button.** `verseNav.jsx` parks a history guard and re-parks it on every `popstate`. An unstamped Back can only converge back toward the Verse home.
2. **`EXIT_VERSE` is panel CHROME, not a command row.** It is a fixed button in the panel header, rendered unconditionally — it does not appear in the freeze's 194 rows because it is not a command.
3. Therefore **the Command Panel is the only exit from a self-verse**, and a member without the launcher is a member with no way out.
4. And hiding it would not even close the surface: **⌘/Ctrl+K opens the same panel** from `Verse.jsx:368`.

The launcher's own source already said so before this phase: *"visible to every active self-verse user so the Command Panel can host universal chrome such as Exit Verse; command rows remain role-gated."*

### D3 — What was built instead

The tier is **derived**, never decided: `resolvePanelTier(actor)` reads only capabilities the actor already holds, so the framing cannot disagree with the gating.

An **operational capability** is derived as *any capability the built-in `member` bundle does not carry* — 16 of 20. That makes "operator" mean exactly "holds more than a member does", with no second list to drift.

| Tier | Who | Launcher | Panel |
|---|---|---|---|
| `operator` | owner, mod, or a custom role carrying anything operational | **"Command"**, ⌘K, `aria-label="Open Verse Command Panel"` | `data-tier="operator"`, `aria-label="Verse command panel"` |
| `member` | insider holding nothing beyond a member's four | **"Verse menu"**, ⌘K, `aria-label="Open Verse menu"` | `data-tier="member"`, `aria-label="Verse menu"` |
| `visitor` | outsider | **"Verse menu"** | `data-tier="visitor"` |

**Access delta: exactly zero.** The freeze proves it — no row changed state for any role input (§H3). What changed is what the control is *called*.

### D4 — What a member with no operational capability actually gets

Not an empty panel, measured from the freeze rather than asserted. Every recipe gives a member a real surface:

| Recipe | enabled | dimmed-with-reason | not emitted |
|---|---|---|---|
| channel_hub | 16 | 21 | 2 |
| open_hours | 16 | 17 | 1 |
| discovery_loop | 15 | 10 | 1 |
| hearth | 13 | 17 | 1 |
| collection_atlas | 10 | 9 | 1 |
| reader | 10 | 12 | 2 |
| showcase_wall | 10 | 8 | 2 |

Their enabled rows are navigation, `verse:info`, `command:help`, share, the member directory, reporting, the resource library and search, their recipe's own reading surfaces — plus the Exit Verse chrome. **That is a Verse menu, and calling it a Command Panel was the only thing wrong with it.** A `[tier]` assertion requires ≥5 enabled rows in all seven recipes and fails if any recipe ever gives a member nothing.

### D5 — What a custom role sees

Its tier follows its **bundle**, not its name. A `librarian` (resources.manage) is an operator. A `greeter` (chat + members.view — nothing a member lacks) is member-tier. Asserted both ways.

---

## E — Restrictions built

**None from §7.** The gate is respected. The one enforcement this phase added is a consequence of §5 and is documented at the gate as §B1⑦ so the owner can reverse it; its full per-control record is there rather than duplicated here.

For completeness, against §7's checklist:

| | |
|---|---|
| **Enforcement at the canonical write path** | `resolveChannelHubChatAuthority`, write branch. Proven by a test that **attempts the write and is refused** — not one that asserts a value was stored. |
| **Confirmation** | Not applicable at the write; the *definition* and *assignment* cross the boundary (`ROLE_DELETE`, `MEMBER_SET_ROLE`). An unregistered action is still refused — asserted. |
| **Typed result** | The refusal is a `ChannelHubChatAuthorityError` with code `CHAT_ROLE_CANNOT_POST`, HTTP 403, and a user-facing message. |
| **Audit** | `verse_audit_events` (`channel_hub_member.moderated`, extended with the custom role) for the assignment — moderation and trust. `verse_owner_audit_events` (`owner.governance.changed`, with `removed_role_ids`) for the definition — owner and control plane. **Deliberately disjoint**: putting a *person* into a role is moderation; defining what a role *is* is the control plane. |
| **Reversibility** | Reversible in the database, in one owner action. **Not reversible in the member's experience** — 5b §F: they were unable to post, and undoing the role does not undo that. |
| **Visibility to the subject** | The refusal names the role as the cause. **Incomplete: the composer still renders `enabled` (§I1)**, so the member currently learns on rejection rather than before typing. Named, not hidden. |

---

## F — Service attach: the decision

**They become CONTROLS INSIDE the Insights section, not command ROWS.**

**The reasoning is Phase 0's own, applied unchanged.** §C1 declined to mark `members:moderate` and `moderation:queue` as destructive rows: *"They OPEN a surface where destruction happens. Marking the row would confirm reviewing the queue. The destructive act inside is confirmed at the same boundary — which is the better place, because that is where the operator knows the target."* A "Detach service" row would have to ask before the owner has said **which** service. 5d was right that the cost is the command and its confirmation rather than a surface; it is right for the same reason that the confirmation belongs where the target is named.

**What shipped:**

- `changeVerseServiceBinding({ transport, verseId, serviceKey, action })` — validates `action` against a fixed list so no caller can build an arbitrary path segment, returns the backend's binding, and maps every refusal status to a typed reason, **carrying the outlet's own named reason through** so the surface can say "that binding is already detached" rather than "failed".
- **Pause** and **Detach** confirm through `DESTRUCTIVE_ACTION.SERVICE_PAUSE` / `SERVICE_DETACH`, with copy that states the consequence — detach says *everything it produced here is removed*, because `apply_verse_service_binding_lifecycle` does exactly that.
- **Attach** and **Resume** do **not** confirm. They grant; Phase 0's boundary exists for operations that remove, restrict or reset, and diluting a prompt whose whole value is that it precedes a loss would weaken the ones that matter. **What a grant needs is information at the point of decision**, so the available list now says, in words carried from the platform's own data-class descriptors, exactly what a service would be allowed to read — and whether any of it *carries who did it, not just how much*.
- A declined confirmation reports `No change made to <service>.` — a real outcome, never silence.
- **Nothing names a service.** Asserted by a `[isolation]` check that greps both new files against every key in the live registry.

**One thing this cannot yet prove:** `verse_service_bindings` has **0 rows** and the whole Command Panel V2 backend is untracked and undeployed (5d §H14). These controls are exercised against the real transport and the real confirmation boundary, and have never driven a real binding.

---

## G — Access changes, individually

**This is the section to read hardest.** A widening is the easiest thing to hide inside a phase called "controls".

### G1 — Built-in roles: the list is EMPTY

| Role input | Rows gained | Rows lost |
|---|---|---|
| `owner`, `mod`, `moderator`, `member`, `admin`, `cohost`, `co_host`, `co-host`, `host`, `steward`, `guest`, `visitor`, `unknown_string`, `missing` | **0** | **0** |

Asserted against the regenerated freeze: **0 rows added, 0 removed, and not one `roleStates` transition for any of the fourteen inputs.** Every live member of every live Verse sees exactly what they saw. The `[no regression]` assertions additionally drive the real chat authority for `member`, `mod`, `moderator` and `owner` and require every one to still post.

### G2 — Custom roles: a new grade that could not exist before

| Change | Direction | Reach today |
|---|---|---|
| A holder's grade resolves to their bundle | **both** — widens vs a plain member where the bundle adds, narrows where it omits | **0 live members** — no Verse has defined a role |
| `verse.chat.write` is enforced against the bundle | **narrowing** | 0 live members; for a built-in role the answer is byte-identical |
| `resources.manage` / `recipe.configure` honoured for a custom role | **widening**, and it is a *repair* — without it the panel offers what the server refuses | 0 live members |
| A custom role can never reach a `mod`-policy channel | **narrowing** | 0 live members; 2 live channels |

### G3 — Not access, but visible: the launcher label

Every member-tier and visitor-tier actor now reads **"Verse menu"** where they read **"Command"**. **Zero rows change state; zero capabilities change.** Listed here because the owner should not discover a copy change by looking at their Verse.

### G4 — Not access, but newly guarded

`governance.roles` could previously be written with any value by any Verse owner through `PATCH /verses/:id/admin/config`, unexamined. It is now validated at both write paths and at every read. **A narrowing of what can be stored; no narrowing of what any actor may do.**

---

## H — Verification

### H1 — Suites

| Suite | Result |
|---|---|
| **`tests/commandPanelPhase6.contract.mjs`** | **37/37 — new** |
| `tests/verseAuthorityParity.mjs` | **7/7, 61,440 paired assertions over 1,280 actors** |
| `tests/verseAuthorityContract.mjs` | 51/51 |
| `tests/verseAuthorityMatrix.mjs` | 6/6, 216 comparisons / 72 cases |
| `tests/commandPanelExecution.contract.mjs` | 149/149 |
| `tests/commandPanelFreeze.contract.mjs` | **8,676/8,676** — green after a deliberate regeneration |
| `tests/commandPanelOperationsIsolation.mjs` | 10 files clean |
| `tests/commandPanelOperationsContract.mjs` | 11/11 |
| `tests/channelHubSecurityAuthorityContract.mjs` | 14/14 |
| `channelHubMemberModeration.test.mjs` + `channelHubAuthorityHandlers.test.mjs` (vitest) | **39/39** |
| `tests/verseResourcesContract.mjs` | pass |
| `tests/verseResourceModerationContract.mjs` | pass |
| `tests/hybridClubResourceAdaptersContract.mjs` | pass |
| `tests/readerCommandsContract.mjs` | 86/86 |
| `tests/collectionAtlasCommandsContract.mjs` | 58/58 |
| `tests/discoveryLoopCommandsContract.mjs` | 89/89 |
| `tests/privilegeContract.mjs` | pass |
| `tests/translationCoreIsolation.mjs` | pass |
| `tests/designStudioLogicalFoundationIsolation.mjs` | 12/12 |
| `tests/serviceBindingContract.mjs`, `contentModerationServiceContract.mjs`, `moderationPlaneHardeningContract.mjs`, `analyticsCoordinatesContract.mjs`, `interpretationLayerContract.mjs`, `commandPanelPhase4.contract.mjs` | pass (baseline re-run) |
| `rora-frontend/tests/visual/command-execution-phase0.spec.ts` | **12/12** — Phase 0's browser evidence, unchanged |
| `npm run prebuild` (Phase 2 gate) | 11/11 + freeze 8,676/8,676 |
| `npx vite build` | succeeds |
| `tests/resourcePacksContract.mjs` | **timed out at 300 s** — network-bound, not a failure. Reported as a skip. |

`npx eslint` over every changed frontend file: **0 errors, 1 pre-existing warning.** The repository's 8 baseline lint errors are all in files this phase did not touch (`collectionAtlasBlock`, `AestheticProfileExpandedBlock`, `ownerSetupBlock`) — H30, unchanged.

### H2 — The live read-only smoke

`node scripts/smokeVerseCustomRoles.mjs read` — six checks, all passing, **no write attempted**:

```
✓ governance column is readable — 64 Verses, 0 carrying governance.roles
✓ the database's role regex is byte-identical to CUSTOM_ROLE_ID_PATTERN
    db=^[a-z][a-z0-9_]{0,31}$   js=^[a-z][a-z0-9_]{0,31}$
✓ mutate_self_verse_membership_v1 accepts an arbitrary jsonb metadata
✓ mutate_self_verse_membership_v1 constrains status to the four known values
✓ the database chat authority still collapses roles to owner|mod|moderator|member
✓ a real stored governance value normalises with a roles array — verse 3 → roles=[]
```

The script's `full` mode is written and **deliberately not run**: it defines a role on a real Verse, assigns it to a real membership, requires the chat refusal, and restores both rows with a before/after comparison on all four witnesses. It refuses to run without explicit `--verse` and `--member`, and refuses to target the Verse owner. **Running it is an owner decision, because it writes to production.**

### H3 — Freeze diffs, justified

Regenerated **once**, deliberately, after the work was complete; baseline captured beforehand and diffed row by row.

**Rows added: 0. Rows removed: 0. `roleStates` transitions: 0.**

| Property | Rows | Justification |
|---|---|---|
| `confirmationToday` | 12 | The member-section destination gained `ROLE_DELETE`. A **widening** of confirmation coverage, which is the direction the freeze exists to permit — and a control losing confirmation would still fail it. |
| `destinationHttp` | 12 | The same destination now issues `GET /verses/:x/roles`. An accurate record of a new read. |

`intent-surface.json` **unchanged** (no intent added or removed). `matrix-summary.json` **unchanged** (3,024 generated / 1,008 mountable). `dynamic-templates.json` unchanged. **No harness change was necessary** — Phase 0's K-6 caution was checked and did not apply: both diffs are values the existing classifiers derived correctly.

**The freeze did NOT measure the service-attach work.** 5d §H5 recorded that the freeze cannot see the Insights section because no command row targets it. That blind spot is unchanged and it is why §F's controls appear in no diff above. **A green freeze is not evidence about a surface no command reaches.**

### H4 — The exit test

> *Every shipped restriction is enforced at the canonical write path, proven by a test that attempts the restricted write and is refused; a custom role's holder gets exactly the capabilities its bundle names, client and server agreeing; and a member holding no operational capability sees no panel rather than an empty one.*

**Clause 1 — attempted and refused.** The suite drives the **real** `createChannelHubChatAuthority`:

```
[EXIT GATE] a custom role that omits verse.chat.write ATTEMPTS the write and is REFUSED
    code    = CHAT_ROLE_CANNOT_POST
    status  = 403
    message = "Your role in this Verse doesn't include posting in chat."

[EXIT GATE] the same member can still READ — a role restriction silences, it does not eject
    read / presence / read_marker  → allowed

[EXIT GATE] a custom role that DOES carry verse.chat.write may post → allowed
[no regression] member / mod / moderator / owner  → all still post
```

The same pattern for the other two enforcement points: a custom role carrying `resources.manage` is **honoured by the real `normalizeContext`**, one without it is **refused by the same evaluator**, and a role carrying `recipe.configure` is honoured by **all five real recipe policies** while one without it is refused by all five.

**Clause 2 — exactly the bundle, client and server agreeing.** `[model]` asserts the held set equals the bundle ∪ the standing-granted trio, and that the omissions are real. `[parity]` sweeps 160 custom-role actors × 20 capabilities — **3,200 comparisons plus a field-by-field actor comparison** — resolving each on **both** copies and requiring identity, on top of the existing 61,440.

**Clause 3 — contradicted, with evidence, and answered.** "Sees no panel" cannot be built: it would trap the member (§D2). What was built is the tier — the panel is never empty (§D4, measured), and a member is offered a Verse menu rather than a command terminal. The launcher's structural guarantee is asserted directly: the suite reads the source and requires that its **only** early return remain the pre-existing manifest opt-out, so a future edit that hides the launcher by tier fails a test with the reason attached.

### H5 — What remains unproven

Named rather than implied.

- **No live write.** The `full` smoke has never run. No `governance.roles` value and no `metadata.custom_role` has ever been written to production. **This is the largest gap**, and it is deliberate: writing to a real member's row is an owner decision.
- **No HTTP route was driven.** `GET`/`PUT /verses/:id/roles` are asserted by construction and by import, not by a request. The authority hop for the roles route is testimony, exactly as Phase 0 and Phase 1 left the rest of the hop.
- **No browser run of the roles UI.** Phase 0's harness (12/12) covers the execution contract; the roles editor, the tiered launcher and the service controls have never been rendered in a browser. The tier is asserted from the model and from source, and is measurable from the DOM via `data-tier`.
- **The service lifecycle controls have never driven a real binding.** `verse_service_bindings` is empty and the backend is undeployed.
- **`resourcePacksContract` timed out** at 300 s (network-bound). Not run to completion.
- **Nothing in Phases 0–6 reaches a user.** `origin/main` is still `5b4b3a97`; `verseArch/authority/`, `verseArch/governance/`, `verseArch/serviceOutlet/`, `verseArch/interpretationService/`, `verseArch/operationalTelemetry/` and `verseArch/moderationService/` are all untracked.

---

## I — Findings

### I1 — The composer does not know about any restriction, and this is the one live defect the phase found

`resolveChannelHubChatAuthority` enforces the mute. **`wallSummaryService.buildPostingState` and `dockService.buildPostingState` do not consult it** — both call `channelPolicyAllows` directly with the channel's policy and the actor's role, and return `enabled | read_only` for the composer.

**So a muted member's composer renders `enabled` today.** They type a message, press send, and get a 403. The restriction is enforced — Phase 0 got that right — but it is **invisible to the subject until they hit it**, which is §3's *"a restricted member who does not know they are restricted will conclude the product is broken."*

The same applies to §B1⑦'s role restriction, and it would apply to slow mode. The fix is one shape for all three: `buildPostingState` should ask the authority rather than the policy helper. **Not done here** — it is a Channel Hub runtime change and touches two recipe services rather than the panel, and it deserves to be a named repair rather than a rider on a role phase. **It is the single highest-value follow-up in this report.**

### I2 — `unlisted` is a stored posture the product half-implements

Six live Verses carry `visibility = 'unlisted'`. Every access gate branches only on `invite_only`, so **an unlisted Verse is as open at the door as a public one**; `resourcePackService` and `roraSupportCatalog` branch on `=== "public"`, so it is *not* public to them; and **no listing filter honours it anywhere**. It is accepted by the creator flow, the translation layer, three gate plans and the compiler validator.

**This blocks recommendation ②.** Shipping a visibility control that offers `unlisted` would be offering an owner a posture the system does not implement — this phase's own forbidden pattern, in a control the phase was about to recommend.

### I3 — `runtime.commandPanel.enabled` is a reader with no writer

`compiler.cjs:1432` emits `enabled: true` as a **hardcoded literal**. No `builder_config` key, no control-taxonomy entry, no schema, no route. Both readers — the launcher and the panel's disabled state, which even has bespoke copy — are correct and honoured.

It is the exact mirror of slow mode, and **more dangerous because it works**: nothing fails, no contract lies, no test goes red. It is simply unreachable. The panel's disabled branch is dead code that no Verse can enter. Worth a ledger id.

### I4 — `upsertMembership` is dead code that would lift a ban

`verseModel.upsertMembership(verseId, userId, role)` upserts `{ status: "active" }` on conflict `(verse_id, user_id)`. **It has no caller.** If it ever gained one on the join path it would silently reactivate a banned membership — and the real join path is careful about exactly this: `ensure_self_verse_identity_v1` explicitly raises `self verse membership is banned`. A latent trap sitting next to a correct implementation.

### I5 — The Config Core safety model is advisory

`mutationSafety.classifyAdminConfigPatch` computes `requiresConfirm`, `requiresMemberWarn` and `requiresStaged` on every owner config patch. Only `shouldBlockPatch` (LOCKED / LOCKED_DISPLAY) is acted on. **`requiresStaged` — the flag whose entire purpose is "widening to public is staged" — is computed, returned, and enforced by nothing.** Recorded, not repaired: it is Config Core's, not the panel's, and repairing it inside Phase 6 would be building a control inside the wrong phase, which is exactly what Phase 0 declined to do for slow mode.

### I6 — `channelPolicyAllows` fails closed on an unknown policy, and `patchVerseChannel` validates nothing

`patchVerseChannel` writes `write_policy` / `read_policy` / `posting_mode` as `String(value)` with **no allowlist**. `channelPolicyAllows` returns `false` for anything it does not recognise. So an owner who PATCHes `write_policy: "everyone"` — a plausible guess — makes the channel **owner-only**, silently, with no error. Fail-closed is the right posture; the missing validation is not. A small repair for whichever phase owns channel settings.

### I7 — What Phase 7 and Phase 8 need

- **Phase 7 (health).** `[tier]` and `data-tier` are the coordinate to hang a per-tier health surface on. The service `boundaryHealth` already renders; the lifecycle controls beside it are new.
- **Phase 8 (terminal).** The terminal becomes a third caller of the intent switch — Phase 0's K-9 `surfaced` problem. **Add to it:** the roles route and the service lifecycle transport are *not* intents, so a terminal that only speaks intents will not reach them. Either they gain intents or the terminal grows a second vocabulary; decide deliberately.
- **Anyone adding a capability.** It must be added to the descriptor table *and* audited against every consumer in §C4. Adding one to a bundle without a consumer that reads it recreates §0.3's defect at the model layer.
- **Anyone touching `verse_memberships.role`.** The DB chat authority is the floor. Any new value in that column costs chat read, attachments and the profile relationship, and none of those losses is expressible as a capability.

### I8 — What this brief failed to anticipate: a grade is also an IDENTITY

The brief models a role as a *permission* — a bundle of capabilities, swappable for another bundle. Phase 1 found that one string cannot carry both **standing** and **grade**. Phase 6 found a **third** thing the same string carries: **identity in a vocabulary that predates the model and cannot be extended without a migration.**

`verse_memberships.role` is simultaneously:
1. the **grade** the capability model resolves,
2. the **identity** `assert_channel_hub_attachment_write_authority` and `normalizeChannelHubRole` pattern-match against, in a closed three-word vocabulary,
3. the **relationship** `resolveViewerRelationship` projects for profile moderation.

Only (1) is the model's. Writing a new value costs (2) and (3), and the cost is *invisible to the capability model* — no bundle can name what was lost, and no test written in the model's own vocabulary would catch it. The design that follows is the one this phase took: **let the closed vocabulary keep the column, and put the open vocabulary somewhere the closed one does not read.** That shape will recur wherever a JavaScript model meets a `SECURITY DEFINER` function that pattern-matches on a string, and it should be designed for rather than discovered again.

**And the corollary the brief got right for the wrong reason.** §1.1 says repository truth beats the brief. Here it did, and the disagreement was not a mistake in the brief — it was a fact three layers down that the brief's authors could not see: a database function's `ELSE RAISE EXCEPTION`. Phase 1's §I1 said it plainly: *"A recon that reads only JavaScript will keep missing it."* It nearly did again.

---

## Files changed

**Backend** — `verseArch/authority/verseAuthority.js` (shared body, mirrored) · `verseArch/verseGovernance.js` · `verseArch/verseService.js` · `verseArch/verseModel.js` · `verseArch/verseController.js` · `verseArch/services/channelHubChatAuthority.js` · `verseArch/resources/verseResourcePermissions.js` · `verseArch/resources/verseResourceService.js` · the five recipe policies and six recipe services · `verseArch/serviceOutlet/serviceOutletService.js` · **new** `verseArch/governance/verseRolesRoutes.js` · **new** `tests/commandPanelPhase6.contract.mjs` · **new** `scripts/smokeVerseCustomRoles.mjs` · `tests/commandPanelFreeze/frozen/command-inventory.json` (regenerated) · `package.json`

**Frontend** — `src/commands/verseAuthority.js` (mirrored) · `src/commands/commandConfirmation.js` · `src/commands/serviceBindings.js` · `src/blocks/features/commandPanelBlock.jsx` · `commandPanelMembersSection.jsx` · `commandPanelServices.jsx` · `commandPanelInsightsSection.jsx` · `commandPanelResourcesSection.jsx` · `actionSheetBlock.jsx` · `selfVerseCommandLauncher.jsx`

---

*No migrations, deploys, commits, pushes, or state-changing git commands. Four read-only database probes were issued under `SET default_transaction_read_only = on`; their temporary scripts were removed. The live smoke was run in `read` mode only and wrote nothing. `dist/` is gitignored and was rebuilt only to verify the build. The pre-existing dirty worktree was preserved.*
